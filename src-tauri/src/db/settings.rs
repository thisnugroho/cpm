//! Key/value settings (`settings` table, PRD §10).

use rusqlite::{Connection, OptionalExtension, params};

use crate::error::AppError;

/// Global shortcut that toggles the panel, as a `global-hotkey` string such as `Super+Shift+KeyV`.
pub const SHORTCUT: &str = "shortcut";

/// Newest version whose release notes the user has closed.
pub const SEEN_VERSION: &str = "seen_version";

pub fn get(conn: &Connection, key: &str) -> Result<Option<String>, AppError> {
    Ok(conn
        .query_row(
            "SELECT value FROM settings WHERE key = ?1",
            params![key],
            |r| r.get(0),
        )
        .optional()?)
}

pub fn set(conn: &Connection, key: &str, value: &str) -> Result<(), AppError> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    #[test]
    fn missing_key_is_none_then_set_overwrites() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        assert_eq!(get(&c, SHORTCUT).unwrap(), None);
        set(&c, SHORTCUT, "Super+Shift+KeyV").unwrap();
        set(&c, SHORTCUT, "Alt+KeyC").unwrap();
        assert_eq!(get(&c, SHORTCUT).unwrap().as_deref(), Some("Alt+KeyC"));
    }
}
