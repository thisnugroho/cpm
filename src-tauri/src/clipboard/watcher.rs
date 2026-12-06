//! Polls the pasteboard change count and stores new text in the history.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use super::detect::prepare_text;
use super::pasteboard::{Pasteboard, SKIP_TYPES};
use crate::db::{self, Db, clips};
use crate::error::AppError;

#[derive(Debug, Clone)]
pub struct Config {
    pub interval: Duration,
    /// History items kept (PRD FR-06). Pinboard items do not count.
    pub history_limit: u32,
    /// Larger text is not stored (PRD FR-05).
    pub max_text_bytes: usize,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            interval: Duration::from_millis(400),
            history_limit: 500,
            max_text_bytes: 1024 * 1024,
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

    /// Write text on behalf of CPM. The resulting change count is marked as seen
    /// under the same lock the watcher uses, so CPM never records its own write.
    pub fn write_own(&self, pb: &dyn Pasteboard, text: &str) -> Result<(), AppError> {
        let mut last = self.last_seen.lock().unwrap_or_else(|e| e.into_inner());
        *last = Some(pb.write_text(text)?);
        Ok(())
    }

    pub fn tick(
        &self,
        pb: &dyn Pasteboard,
        db: &Db,
        cfg: &Config,
        now: i64,
    ) -> Result<Tick, AppError> {
        let mut last = self.last_seen.lock().unwrap_or_else(|e| e.into_inner());
        let count = pb.change_count();
        if *last == Some(count) {
            return Ok(Tick::Unchanged);
        }
        // Mark as seen even when paused or skipped: a copy made during a pause must not
        // be recorded later when monitoring resumes.
        *last = Some(count);

        if !self.is_enabled() {
            return Ok(Tick::Paused);
        }
        if pb.has_any_type(SKIP_TYPES) {
            return Ok(Tick::Skipped);
        }
        let Some(clip) = pb
            .read_text()
            .and_then(|t| prepare_text(&t, cfg.max_text_bytes))
        else {
            return Ok(Tick::Skipped);
        };

        let mut conn = db.conn();
        let tx = conn.transaction()?;
        let (_, inserted) = clips::upsert_history(&tx, &clip, now)?;
        if inserted {
            clips::trim_history(&tx, cfg.history_limit)?;
        }
        tx.commit()?;
        log::debug!(
            "clip stored: kind={:?} chars={} new={inserted}",
            clip.kind,
            clip.char_count
        );
        Ok(Tick::Stored { inserted })
    }
}

/// Start the watcher thread. `on_change` runs after every stored clip.
pub fn spawn(
    pb: Arc<dyn Pasteboard>,
    monitor: Arc<Monitor>,
    db: Arc<Db>,
    cfg: Config,
    on_change: impl Fn() + Send + 'static,
) -> std::io::Result<thread::JoinHandle<()>> {
    thread::Builder::new()
        .name("clipboard-watcher".into())
        .spawn(move || {
            loop {
                match monitor.tick(pb.as_ref(), &db, &cfg, db::now_ms()) {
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
    use crate::db::clips::ListQuery;

    /// In-memory pasteboard for tests.
    #[derive(Default)]
    pub struct FakePasteboard {
        state: Mutex<(i64, Option<String>, Vec<String>)>,
    }

    impl FakePasteboard {
        /// Simulate another app copying `text` with the given pasteboard types.
        pub fn copy(&self, text: &str, types: &[&str]) {
            let mut s = self.state.lock().unwrap();
            s.0 += 1;
            s.1 = Some(text.to_owned());
            s.2 = types.iter().map(|t| t.to_string()).collect();
        }

        pub fn text(&self) -> Option<String> {
            self.state.lock().unwrap().1.clone()
        }
    }

    impl Pasteboard for FakePasteboard {
        fn change_count(&self) -> i64 {
            self.state.lock().unwrap().0
        }
        fn has_any_type(&self, types: &[&str]) -> bool {
            let s = self.state.lock().unwrap();
            s.2.iter().any(|t| types.contains(&t.as_str()))
        }
        fn read_text(&self) -> Option<String> {
            self.text()
        }
        fn write_text(&self, text: &str) -> Result<i64, AppError> {
            let mut s = self.state.lock().unwrap();
            s.0 += 1;
            s.1 = Some(text.to_owned());
            s.2.clear();
            Ok(s.0)
        }
    }

    fn setup() -> (FakePasteboard, Monitor, Db, Config) {
        (
            FakePasteboard::default(),
            Monitor::default(),
            Db::open_in_memory().unwrap(),
            Config::default(),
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
        let (pb, m, db, cfg) = setup();
        pb.copy("halo", &[]);
        assert_eq!(
            m.tick(&pb, &db, &cfg, 1).unwrap(),
            Tick::Stored { inserted: true }
        );
        assert_eq!(m.tick(&pb, &db, &cfg, 2).unwrap(), Tick::Unchanged);
        assert_eq!(contents(&db), vec!["halo"]);
    }

    #[test]
    fn duplicate_moves_to_front() {
        let (pb, m, db, cfg) = setup();
        pb.copy("a", &[]);
        m.tick(&pb, &db, &cfg, 1).unwrap();
        pb.copy("b", &[]);
        m.tick(&pb, &db, &cfg, 2).unwrap();
        pb.copy("a", &[]);
        assert_eq!(
            m.tick(&pb, &db, &cfg, 3).unwrap(),
            Tick::Stored { inserted: false }
        );
        assert_eq!(contents(&db), vec!["a", "b"]);
    }

    #[test]
    fn skips_concealed_transient_and_autogenerated() {
        let (pb, m, db, cfg) = setup();
        for ty in SKIP_TYPES {
            pb.copy("rahasia", &["public.utf8-plain-text", ty]);
            assert_eq!(m.tick(&pb, &db, &cfg, 1).unwrap(), Tick::Skipped, "{ty}");
        }
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn skips_blank_oversized_and_non_text() {
        let (pb, m, db, mut cfg) = setup();
        cfg.max_text_bytes = 10;
        pb.copy("   ", &[]);
        assert_eq!(m.tick(&pb, &db, &cfg, 1).unwrap(), Tick::Skipped);
        pb.copy("lebih dari sepuluh byte", &[]);
        assert_eq!(m.tick(&pb, &db, &cfg, 2).unwrap(), Tick::Skipped);
        pb.state.lock().unwrap().0 += 1; // non-text change (e.g. an image)
        pb.state.lock().unwrap().1 = None;
        assert_eq!(m.tick(&pb, &db, &cfg, 3).unwrap(), Tick::Skipped);
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn ignores_own_writes() {
        let (pb, m, db, cfg) = setup();
        m.write_own(&pb, "dari CPM").unwrap();
        assert_eq!(m.tick(&pb, &db, &cfg, 1).unwrap(), Tick::Unchanged);
        assert_eq!(pb.text().as_deref(), Some("dari CPM"));
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn copies_during_pause_are_never_recorded() {
        let (pb, m, db, cfg) = setup();
        m.set_enabled(false);
        pb.copy("saat jeda", &[]);
        assert_eq!(m.tick(&pb, &db, &cfg, 1).unwrap(), Tick::Paused);
        m.set_enabled(true);
        assert_eq!(m.tick(&pb, &db, &cfg, 2).unwrap(), Tick::Unchanged);
        assert!(contents(&db).is_empty());
    }

    #[test]
    fn trims_to_history_limit() {
        let (pb, m, db, mut cfg) = setup();
        cfg.history_limit = 3;
        for i in 0..5 {
            pb.copy(&format!("item {i}"), &[]);
            m.tick(&pb, &db, &cfg, i).unwrap();
        }
        assert_eq!(contents(&db), vec!["item 4", "item 3", "item 2"]);
    }

    #[test]
    fn classifies_links() {
        let (pb, m, db, cfg) = setup();
        pb.copy("https://contoh.id/x", &[]);
        m.tick(&pb, &db, &cfg, 1).unwrap();
        let c = clips::list(&db.conn(), &ListQuery::default()).unwrap();
        assert_eq!(c[0].kind, crate::models::ClipKind::Link);
    }
}
