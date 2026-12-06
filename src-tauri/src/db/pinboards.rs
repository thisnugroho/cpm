use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::error::AppError;
use crate::models::Pinboard;

/// The macOS label colors (Finder tags). See DESIGN.md §2.
pub const COLORS: &[&str] = &["red", "orange", "yellow", "green", "blue", "purple", "gray"];

const MAX_NAME_CHARS: usize = 40;

fn from_row(r: &Row<'_>) -> rusqlite::Result<Pinboard> {
    Ok(Pinboard {
        id: r.get(0)?,
        name: r.get(1)?,
        color: r.get(2)?,
        position: r.get(3)?,
        created_at: r.get(4)?,
    })
}

fn clean_name(name: &str) -> Result<String, AppError> {
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::Invalid("Nama koleksi tidak boleh kosong.".into()));
    }
    if name.chars().count() > MAX_NAME_CHARS {
        return Err(AppError::Invalid(format!(
            "Nama koleksi maksimal {MAX_NAME_CHARS} karakter."
        )));
    }
    Ok(name.to_owned())
}

fn check_color(color: &str) -> Result<(), AppError> {
    if COLORS.contains(&color) {
        Ok(())
    } else {
        Err(AppError::Invalid(format!(
            "Warna \"{color}\" tidak dikenal."
        )))
    }
}

pub fn list(conn: &Connection) -> Result<Vec<Pinboard>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, name, color, position, created_at FROM pinboards ORDER BY position, id",
    )?;
    let rows = stmt.query_map([], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn get(conn: &Connection, id: i64) -> Result<Pinboard, AppError> {
    conn.query_row(
        "SELECT id, name, color, position, created_at FROM pinboards WHERE id = ?1",
        params![id],
        from_row,
    )
    .optional()?
    .ok_or(AppError::PinboardNotFound(id))
}

/// Create a pinboard at the end of the tab row.
pub fn create(conn: &Connection, name: &str, color: &str, now: i64) -> Result<Pinboard, AppError> {
    let name = clean_name(name)?;
    check_color(color)?;
    conn.execute(
        "INSERT INTO pinboards (name, color, position, created_at)
         VALUES (?1, ?2, (SELECT IFNULL(MAX(position), -1) + 1 FROM pinboards), ?3)",
        params![name, color, now],
    )?;
    get(conn, conn.last_insert_rowid())
}

#[derive(Debug, Default)]
pub struct PinboardUpdate {
    pub name: Option<String>,
    pub color: Option<String>,
    pub position: Option<i64>,
}

pub fn update(conn: &Connection, id: i64, u: &PinboardUpdate) -> Result<Pinboard, AppError> {
    let current = get(conn, id)?;
    let name = match &u.name {
        Some(n) => clean_name(n)?,
        None => current.name,
    };
    let color = match &u.color {
        Some(c) => {
            check_color(c)?;
            c.clone()
        }
        None => current.color,
    };
    let position = u.position.unwrap_or(current.position);
    conn.execute(
        "UPDATE pinboards SET name = ?1, color = ?2, position = ?3 WHERE id = ?4",
        params![name, color, position, id],
    )?;
    get(conn, id)
}

/// Delete a pinboard and, through the foreign key cascade, every clip in it.
pub fn delete(conn: &Connection, id: i64) -> Result<(), AppError> {
    match conn.execute("DELETE FROM pinboards WHERE id = ?1", params![id])? {
        0 => Err(AppError::PinboardNotFound(id)),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clipboard::detect::prepare_text;
    use crate::db::{Db, clips};

    #[test]
    fn create_appends_positions() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let a = create(&c, "  Link Penting ", "red", 1).unwrap();
        let b = create(&c, "Kode", "blue", 2).unwrap();
        assert_eq!(a.name, "Link Penting");
        assert_eq!((a.position, b.position), (0, 1));
        assert_eq!(list(&c).unwrap().len(), 2);
    }

    #[test]
    fn rejects_bad_name_and_color() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        assert!(matches!(
            create(&c, "   ", "red", 0),
            Err(AppError::Invalid(_))
        ));
        assert!(matches!(
            create(&c, "x", "teal", 0),
            Err(AppError::Invalid(_))
        ));
        let long = "a".repeat(41);
        assert!(matches!(
            create(&c, &long, "red", 0),
            Err(AppError::Invalid(_))
        ));
    }

    #[test]
    fn update_changes_only_given_fields() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let p = create(&c, "Catatan", "yellow", 0).unwrap();
        let u = update(
            &c,
            p.id,
            &PinboardUpdate {
                color: Some("green".into()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!((u.name.as_str(), u.color.as_str()), ("Catatan", "green"));

        let u = update(
            &c,
            p.id,
            &PinboardUpdate {
                name: Some("Template".into()),
                position: Some(5),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!((u.name.as_str(), u.position), ("Template", 5));
        assert!(matches!(
            update(&c, 99, &PinboardUpdate::default()),
            Err(AppError::PinboardNotFound(99))
        ));
    }

    #[test]
    fn delete_cascades_to_clips() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let p = create(&c, "Hapus", "gray", 0).unwrap();
        let (id, _) = clips::upsert_history(&c, &prepare_text("isi", 100).unwrap(), 1).unwrap();
        clips::add_to_pinboard(&c, id, p.id, 2).unwrap();

        delete(&c, p.id).unwrap();
        let left: i64 = c
            .query_row(
                "SELECT COUNT(*) FROM clips WHERE pinboard_id IS NOT NULL",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(left, 0);
        // The history item stays.
        assert!(clips::get(&c, id).is_ok());
        assert!(matches!(
            delete(&c, p.id),
            Err(AppError::PinboardNotFound(_))
        ));
    }
}
