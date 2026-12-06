//! Image files of image clips, in `app_data_dir()/images/`. Files are named by content hash,
//! so a history item and its pinboard copies share one file. A file is removed once no clip
//! refers to it (`remove_unreferenced`).

use std::collections::HashSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use rusqlite::Connection;

use crate::error::AppError;

const FULL_SUFFIX: &str = ".png";
const THUMB_SUFFIX: &str = ".thumb.png";

#[derive(Debug, Clone)]
pub struct ImageStore {
    dir: PathBuf,
}

/// The hash part of a stored file name, if the name is one CPM writes. Rejects anything that
/// could leave the folder, so names from a URL are safe to resolve.
fn hash_of(name: &str) -> Option<&str> {
    let hash = name
        .strip_suffix(THUMB_SUFFIX)
        .or_else(|| name.strip_suffix(FULL_SUFFIX))?;
    (hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit())).then_some(hash)
}

impl ImageStore {
    pub fn new(dir: PathBuf) -> io::Result<Self> {
        fs::create_dir_all(&dir)?;
        Ok(Self { dir })
    }

    /// Store both files if they are not there yet. Returns the full image's file name, which is
    /// what `clips.image_path` holds.
    pub fn save(&self, hash: &str, png: &[u8], thumb: &[u8]) -> io::Result<String> {
        let name = format!("{hash}{FULL_SUFFIX}");
        write_once(&self.dir.join(&name), png)?;
        write_once(&self.dir.join(format!("{hash}{THUMB_SUFFIX}")), thumb)?;
        Ok(name)
    }

    /// Path of a stored file (full image or thumbnail), or `None` for any other name.
    pub fn resolve(&self, name: &str) -> Option<PathBuf> {
        hash_of(name).map(|_| self.dir.join(name))
    }

    pub fn read(&self, name: &str) -> io::Result<Vec<u8>> {
        let path = self
            .resolve(name)
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "not an image name"))?;
        fs::read(path)
    }

    /// Delete files that no clip refers to any more. Call after rows were deleted.
    pub fn remove_unreferenced(&self, conn: &Connection) -> Result<usize, AppError> {
        let mut stmt = conn
            .prepare_cached("SELECT DISTINCT image_path FROM clips WHERE image_path IS NOT NULL")?;
        let used: HashSet<String> = stmt
            .query_map([], |r| r.get::<_, String>(0))?
            .filter_map(Result::ok)
            .filter_map(|p| hash_of(&p).map(str::to_owned))
            .collect();

        let entries = match fs::read_dir(&self.dir) {
            Ok(entries) => entries,
            Err(e) => {
                log::warn!("image folder: {e}");
                return Ok(0);
            }
        };
        let mut removed = 0;
        for entry in entries.flatten() {
            let name = entry.file_name();
            let Some(name) = name.to_str() else { continue };
            let stale = match hash_of(name) {
                Some(hash) => !used.contains(hash),
                // Leftover from an interrupted write.
                None => name.ends_with(".tmp"),
            };
            if stale {
                match fs::remove_file(entry.path()) {
                    Ok(()) => removed += 1,
                    Err(e) => log::warn!("remove image file: {e}"),
                }
            }
        }
        Ok(removed)
    }
}

/// Write through a temporary file and rename, so a reader never sees half a file.
fn write_once(path: &Path, bytes: &[u8]) -> io::Result<()> {
    if path.exists() {
        return Ok(());
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes)?;
    fs::rename(&tmp, path)
}

#[cfg(test)]
pub mod tests {
    use std::sync::atomic::{AtomicU64, Ordering};

    use super::*;
    use crate::db::Db;

    /// A fresh folder under the system temp dir, removed on drop.
    pub struct TempStore {
        pub store: ImageStore,
        dir: PathBuf,
    }

    impl TempStore {
        pub fn new() -> Self {
            static NEXT: AtomicU64 = AtomicU64::new(0);
            let unique = format!(
                "cpm-test-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            );
            let dir = std::env::temp_dir().join(unique);
            Self {
                store: ImageStore::new(dir.clone()).unwrap(),
                dir,
            }
        }

        pub fn files(&self) -> Vec<String> {
            let mut v: Vec<String> = fs::read_dir(&self.dir)
                .unwrap()
                .map(|e| e.unwrap().file_name().into_string().unwrap())
                .collect();
            v.sort();
            v
        }
    }

    impl Drop for TempStore {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.dir);
        }
    }

    const H: &str = "ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12";

    #[test]
    fn only_resolves_names_cpm_writes() {
        let t = TempStore::new();
        assert!(t.store.resolve(&format!("{H}.png")).is_some());
        assert!(t.store.resolve(&format!("{H}.thumb.png")).is_some());
        for bad in [
            "../cpm.db",
            "x.png",
            "",
            &format!("{H}.jpg"),
            &format!("../{H}.png"),
        ] {
            assert!(t.store.resolve(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn saves_once_and_removes_unreferenced() {
        let t = TempStore::new();
        let name = t.store.save(H, b"full", b"thumb").unwrap();
        assert_eq!(name, format!("{H}.png"));
        // A second save keeps the existing files.
        t.store.save(H, b"other", b"other").unwrap();
        assert_eq!(t.store.read(&name).unwrap(), b"full");
        fs::write(t.dir.join("half.tmp"), b"x").unwrap();

        let db = Db::open_in_memory().unwrap();
        let conn = db.conn();
        conn.execute(
            "INSERT INTO clips (kind, image_path, hash, created_at, last_used_at)
             VALUES ('image', ?1, ?2, 0, 0)",
            rusqlite::params![name, H],
        )
        .unwrap();
        assert_eq!(t.store.remove_unreferenced(&conn).unwrap(), 1);
        assert_eq!(
            t.files(),
            vec![format!("{H}.png"), format!("{H}.thumb.png")]
        );

        conn.execute("DELETE FROM clips", []).unwrap();
        assert_eq!(t.store.remove_unreferenced(&conn).unwrap(), 2);
        assert!(t.files().is_empty());
    }
}
