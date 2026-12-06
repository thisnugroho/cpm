//! Polls the pasteboard change count and stores new text and images in the history.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use super::detect::prepare_text;
use super::image::{self as clip_image, prepare_image};
use super::pasteboard::{Content, Pasteboard, Pick, SKIP_TYPES, pick};
use crate::db::clips::NewClip;
use crate::db::{self, Db, clips};
use crate::error::AppError;
use crate::images::ImageStore;

#[derive(Debug, Clone)]
pub struct Config {
    pub interval: Duration,
    /// History items kept (PRD FR-06). Pinboard items do not count.
    pub history_limit: u32,
    /// Larger text is not stored (PRD FR-05).
    pub max_text_bytes: usize,
    /// Larger image data, as the source app put it on the pasteboard, is not stored.
    pub max_image_bytes: usize,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            interval: Duration::from_millis(400),
            history_limit: 500,
            max_text_bytes: 1024 * 1024,
            max_image_bytes: 50 * 1024 * 1024,
        }
    }
}

/// Shared between the watcher thread and commands.
pub struct Monitor {
    enabled: AtomicBool,
    /// Last change count handled. `None` until the first tick, so whatever is on the
    /// clipboard at launch gets recorded once.
    last_seen: Mutex<Option<i64>>,
}

impl Default for Monitor {
    fn default() -> Self {
        Self {
            enabled: AtomicBool::new(true),
            last_seen: Mutex::new(None),
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum Tick {
    Unchanged,
    Paused,
    Skipped,
    Stored { inserted: bool },
}

impl Monitor {
    pub fn set_enabled(&self, enabled: bool) {
        self.enabled.store(enabled, Ordering::Relaxed);
    }

    pub fn is_enabled(&self) -> bool {
        self.enabled.load(Ordering::Relaxed)
    }

    /// Write to the clipboard on behalf of CPM. The resulting change count is marked as seen
    /// under the same lock the watcher uses, so CPM never records its own write.
    pub fn write_own(&self, pb: &dyn Pasteboard, content: Content<'_>) -> Result<(), AppError> {
        let mut last = self.last_seen.lock().unwrap_or_else(|e| e.into_inner());
        *last = Some(match content {
            Content::Text(text) => pb.write_text(text)?,
            Content::Png(png) => pb.write_png(png)?,
        });
        Ok(())
    }

    pub fn tick(
        &self,
        pb: &dyn Pasteboard,
        db: &Db,
        images: &ImageStore,
        cfg: &Config,
        now: i64,
    ) -> Result<Tick, AppError> {
        {
            let mut last = self.last_seen.lock().unwrap_or_else(|e| e.into_inner());
            let count = pb.change_count();
            if *last == Some(count) {
                return Ok(Tick::Unchanged);
            }
            // Mark as seen even when paused or skipped: a copy made during a pause must not
            // be recorded later when monitoring resumes. The lock is released before reading,
            // because converting a large image takes a while and `write_own` must not wait.
            *last = Some(count);
        }

        if !self.is_enabled() {
            return Ok(Tick::Paused);
        }
        let types = pb.types();
        if types.iter().any(|t| SKIP_TYPES.contains(&t.as_str())) {
            return Ok(Tick::Skipped);
        }
        let image = match pick(&types) {
            Pick::Image(ty) => read_image(pb, ty, images, cfg),
            Pick::Text => None,
        };
        // An image that cannot be read falls back to whatever text came with it.
        let Some(clip) = image.or_else(|| {
            pb.read_text()
                .and_then(|t| prepare_text(&t, cfg.max_text_bytes))
        }) else {
            return Ok(Tick::Skipped);
        };

        let mut conn = db.conn();
        let tx = conn.transaction()?;
        let (_, inserted) = clips::upsert_history(&tx, &clip, now)?;
        let trimmed = if inserted {
            clips::trim_history(&tx, cfg.history_limit)?
        } else {
            0
        };
        tx.commit()?;
        if trimmed > 0 {
            images.remove_unreferenced(&conn)?;
        }
        log::debug!(
            "clip stored: kind={:?} chars={:?} new={inserted}",
            clip.kind,
            clip.char_count
        );
        Ok(Tick::Stored { inserted })
    }
}

fn read_image(pb: &dyn Pasteboard, ty: &str, images: &ImageStore, cfg: &Config) -> Option<NewClip> {
    let prepared = prepare_image(&pb.read_data(ty)?, cfg.max_image_bytes)?;
    match clip_image::store(images, &prepared) {
        Ok(clip) => Some(clip),
        Err(e) => {
            log::warn!("save image clip: {e}");
            None
        }
    }
}

/// Start the watcher thread. `on_change` runs after every stored clip.
pub fn spawn(
    pb: Arc<dyn Pasteboard>,
    monitor: Arc<Monitor>,
    db: Arc<Db>,
    images: ImageStore,
    cfg: Config,
    on_change: impl Fn() + Send + 'static,
) -> std::io::Result<thread::JoinHandle<()>> {
    thread::Builder::new()
        .name("clipboard-watcher".into())
        .spawn(move || {
            loop {
                match monitor.tick(pb.as_ref(), &db, &images, &cfg, db::now_ms()) {
                    Ok(Tick::Stored { .. }) => on_change(),
                    Ok(_) => {}
                    // Error messages never contain clipboard content (see AppError).
                    Err(e) => log::warn!("clipboard watcher: {e}"),
                }
                thread::sleep(cfg.interval);
            }
        })
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::clipboard::image::tests::sample;
    use crate::clipboard::pasteboard::{TYPE_PNG, TYPE_TEXT, TYPE_TIFF};
    use crate::db::clips::ListQuery;
    use crate::images::tests::TempStore;
    use crate::models::ClipKind;

    #[derive(Default)]
    struct State {
        count: i64,
        text: Option<String>,
        types: Vec<String>,
        data: Option<(String, Vec<u8>)>,
    }

    /// In-memory pasteboard for tests.
    #[derive(Default)]
    pub struct FakePasteboard {
        state: Mutex<State>,
    }

    impl FakePasteboard {
        /// Simulate another app copying `text` with the given pasteboard types.
        pub fn copy(&self, text: &str, types: &[&str]) {
            let mut s = self.state.lock().unwrap();
            s.count += 1;
            s.text = Some(text.to_owned());
            s.types = types.iter().map(|t| t.to_string()).collect();
            s.data = None;
        }

        /// Simulate another app copying image data of type `ty`, optionally with text.
        pub fn copy_image(&self, ty: &str, data: Vec<u8>, text: Option<&str>) {
            let mut s = self.state.lock().unwrap();
            s.count += 1;
            s.text = text.map(str::to_owned);
            s.types = std::iter::once(ty)
                .chain(text.map(|_| TYPE_TEXT))
                .map(str::to_owned)
                .collect();
            s.data = Some((ty.to_owned(), data));
        }

        pub fn text(&self) -> Option<String> {
            self.state.lock().unwrap().text.clone()
        }

        pub fn png(&self) -> Option<Vec<u8>> {
            let s = self.state.lock().unwrap();
            s.data
                .as_ref()
                .filter(|(ty, _)| ty == TYPE_PNG)
                .map(|(_, d)| d.clone())
        }
    }

    impl Pasteboard for FakePasteboard {
        fn change_count(&self) -> i64 {
            self.state.lock().unwrap().count
        }
        fn types(&self) -> Vec<String> {
            self.state.lock().unwrap().types.clone()
        }
        fn read_text(&self) -> Option<String> {
            self.text()
        }
        fn read_data(&self, ty: &str) -> Option<Vec<u8>> {
            let s = self.state.lock().unwrap();
            s.data
                .as_ref()
                .filter(|(t, _)| t == ty)
                .map(|(_, d)| d.clone())
        }
        fn write_text(&self, text: &str) -> Result<i64, AppError> {
            let mut s = self.state.lock().unwrap();
            s.count += 1;
            s.text = Some(text.to_owned());
            s.types = vec![TYPE_TEXT.to_owned()];
            s.data = None;
            Ok(s.count)
        }
        fn write_png(&self, png: &[u8]) -> Result<i64, AppError> {
            let mut s = self.state.lock().unwrap();
            s.count += 1;
            s.text = None;
            s.types = vec![TYPE_PNG.to_owned()];
            s.data = Some((TYPE_PNG.to_owned(), png.to_vec()));
            Ok(s.count)
        }
    }

    fn setup() -> (FakePasteboard, Monitor, Db, Config, TempStore) {
        (
            FakePasteboard::default(),
            Monitor::default(),
            Db::open_in_memory().unwrap(),
            Config::default(),
            TempStore::new(),
        )
    }

    fn contents(db: &Db) -> Vec<String> {
        clips::list(&db.conn(), &ListQuery::default())
            .unwrap()
            .into_iter()
            .filter_map(|c| c.content)
            .collect()
    }

    #[test]
    fn stores_new_text_once() {
        let (pb, m, db, cfg, t) = setup();
        pb.copy("halo", &[]);
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 1).unwrap(),
            Tick::Stored { inserted: true }
        );
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 2).unwrap(),
            Tick::Unchanged
        );
        assert_eq!(contents(&db), vec!["halo"]);
    }

    #[test]
    fn duplicate_moves_to_front() {
        let (pb, m, db, cfg, t) = setup();
        pb.copy("a", &[]);
        m.tick(&pb, &db, &t.store, &cfg, 1).unwrap();
        pb.copy("b", &[]);
        m.tick(&pb, &db, &t.store, &cfg, 2).unwrap();
        pb.copy("a", &[]);
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 3).unwrap(),
            Tick::Stored { inserted: false }
        );
        assert_eq!(contents(&db), vec!["a", "b"]);
    }

    #[test]
    fn skips_concealed_transient_and_autogenerated() {
        let (pb, m, db, cfg, t) = setup();
        for ty in SKIP_TYPES {
            pb.copy("rahasia", &["public.utf8-plain-text", ty]);
            assert_eq!(
                m.tick(&pb, &db, &t.store, &cfg, 1).unwrap(),
                Tick::Skipped,
                "{ty}"
            );
        }
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn skips_blank_oversized_and_non_text() {
        let (pb, m, db, mut cfg, t) = setup();
        cfg.max_text_bytes = 10;
        pb.copy("   ", &[]);
        assert_eq!(m.tick(&pb, &db, &t.store, &cfg, 1).unwrap(), Tick::Skipped);
        pb.copy("lebih dari sepuluh byte", &[]);
        assert_eq!(m.tick(&pb, &db, &t.store, &cfg, 2).unwrap(), Tick::Skipped);
        pb.copy_image("com.example.private", vec![1, 2, 3], None); // nothing CPM can read
        assert_eq!(m.tick(&pb, &db, &t.store, &cfg, 3).unwrap(), Tick::Skipped);
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn ignores_own_writes() {
        let (pb, m, db, cfg, t) = setup();
        m.write_own(&pb, Content::Text("dari CPM")).unwrap();
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 1).unwrap(),
            Tick::Unchanged
        );
        assert_eq!(pb.text().as_deref(), Some("dari CPM"));
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn copies_during_pause_are_never_recorded() {
        let (pb, m, db, cfg, t) = setup();
        m.set_enabled(false);
        pb.copy("saat jeda", &[]);
        assert_eq!(m.tick(&pb, &db, &t.store, &cfg, 1).unwrap(), Tick::Paused);
        m.set_enabled(true);
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 2).unwrap(),
            Tick::Unchanged
        );
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn trims_to_history_limit() {
        let (pb, m, db, mut cfg, t) = setup();
        cfg.history_limit = 3;
        for i in 0..5 {
            pb.copy(&format!("item {i}"), &[]);
            m.tick(&pb, &db, &t.store, &cfg, i).unwrap();
        }
        assert_eq!(contents(&db), vec!["item 4", "item 3", "item 2"]);
    }

    #[test]
    fn classifies_links() {
        let (pb, m, db, cfg, t) = setup();
        pb.copy("https://contoh.id/x", &[]);
        m.tick(&pb, &db, &t.store, &cfg, 1).unwrap();
        let c = clips::list(&db.conn(), &ListQuery::default()).unwrap();
        assert_eq!(c[0].kind, crate::models::ClipKind::Link);
    }

    fn history(db: &Db) -> Vec<crate::models::Clip> {
        clips::list(&db.conn(), &ListQuery::default()).unwrap()
    }

    #[test]
    fn stores_images_once_with_a_thumbnail() {
        let (pb, m, db, cfg, t) = setup();
        let png = sample(800, 400, image::ImageFormat::Png);
        pb.copy_image(TYPE_PNG, png.clone(), None);
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 1).unwrap(),
            Tick::Stored { inserted: true }
        );
        let clip = &history(&db)[0];
        assert_eq!(clip.kind, ClipKind::Image);
        assert_eq!(
            (clip.image_width, clip.image_height),
            (Some(800), Some(400))
        );
        let name = clip.image_path.clone().unwrap();
        assert_eq!(t.store.read(&name).unwrap(), png);
        assert_eq!(t.files().len(), 2);

        // The same image again only moves to the front.
        pb.copy_image(TYPE_PNG, png, None);
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 2).unwrap(),
            Tick::Stored { inserted: false }
        );
        assert_eq!(history(&db).len(), 1);
    }

    #[test]
    fn unreadable_image_falls_back_to_text() {
        let (pb, m, db, cfg, t) = setup();
        pb.copy_image(TYPE_TIFF, b"rusak".to_vec(), Some("keterangan"));
        m.tick(&pb, &db, &t.store, &cfg, 1).unwrap();
        assert_eq!(contents(&db), vec!["keterangan"]);
        assert!(t.files().is_empty());
    }

    #[test]
    fn own_image_writes_are_ignored() {
        let (pb, m, db, cfg, t) = setup();
        let png = sample(4, 4, image::ImageFormat::Png);
        m.write_own(&pb, Content::Png(&png)).unwrap();
        assert_eq!(
            m.tick(&pb, &db, &t.store, &cfg, 1).unwrap(),
            Tick::Unchanged
        );
        assert_eq!(pb.png(), Some(png));
    }

    #[test]
    fn trimmed_images_lose_their_files() {
        let (pb, m, db, mut cfg, t) = setup();
        cfg.history_limit = 1;
        pb.copy_image(TYPE_PNG, sample(4, 4, image::ImageFormat::Png), None);
        m.tick(&pb, &db, &t.store, &cfg, 1).unwrap();
        pb.copy("teks", &[]);
        m.tick(&pb, &db, &t.store, &cfg, 2).unwrap();
        assert_eq!(contents(&db), vec!["teks"]);
        assert!(t.files().is_empty());
    }
}
