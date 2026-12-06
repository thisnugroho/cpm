use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::error::AppError;
use crate::models::{Clip, ClipKind};

/// A clip ready to be stored. Built by `clipboard::detect::prepare_text` or
/// `clipboard::image::store`.
#[derive(Debug, Clone)]
pub struct NewClip {
    pub kind: ClipKind,
    pub content: Option<String>,
    pub hash: String,
    pub preview: Option<String>,
    pub char_count: Option<u32>,
    pub image: Option<ImageMeta>,
}

/// An image clip's file (see `images::ImageStore`) and pixel size.
#[derive(Debug, Clone)]
pub struct ImageMeta {
    pub path: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Default, Clone)]
pub struct ListQuery {
    pub query: Option<String>,
    /// `None` lists the history; `Some(id)` lists one pinboard.
    pub pinboard_id: Option<i64>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

const COLUMNS: &str = "id, kind, content, image_path, image_width, image_height, preview, char_count, \
     source_app_id, source_app_name, pinboard_id, created_at, last_used_at, title";

/// Longest title in characters.
pub const TITLE_MAX: usize = 80;

const DEFAULT_LIMIT: u32 = 200;

fn kind_to_str(kind: ClipKind) -> &'static str {
    match kind {
        ClipKind::Text => "text",
        ClipKind::Link => "link",
        ClipKind::Image => "image",
    }
}

fn kind_from_str(s: &str) -> ClipKind {
    match s {
        "link" => ClipKind::Link,
        "image" => ClipKind::Image,
        _ => ClipKind::Text,
    }
}

fn from_row(r: &Row<'_>) -> rusqlite::Result<Clip> {
    let kind: String = r.get(1)?;
    Ok(Clip {
        id: r.get(0)?,
        kind: kind_from_str(&kind),
        content: r.get(2)?,
        image_path: r.get(3)?,
        image_width: r.get(4)?,
        image_height: r.get(5)?,
        preview: r.get(6)?,
        char_count: r.get(7)?,
        source_app_id: r.get(8)?,
        source_app_name: r.get(9)?,
        pinboard_id: r.get(10)?,
        created_at: r.get(11)?,
        last_used_at: r.get(12)?,
        title: r.get(13)?,
    })
}

/// Escape `%`, `_` and `\` so user input is matched literally by LIKE.
fn like_pattern(query: &str) -> String {
    let mut out = String::with_capacity(query.len() + 2);
    out.push('%');
    for c in query.chars() {
        if matches!(c, '%' | '_' | '\\') {
            out.push('\\');
        }
        out.push(c);
    }
    out.push('%');
    out
}

/// Insert into the history, or move an identical history item to the front.
/// Returns the clip id and whether a new row was created.
pub fn upsert_history(
    conn: &Connection,
    clip: &NewClip,
    now: i64,
) -> Result<(i64, bool), AppError> {
    let existing: Option<i64> = conn
        .query_row(
            "SELECT id FROM clips WHERE hash = ?1 AND pinboard_id IS NULL",
            params![clip.hash],
            |r| r.get(0),
        )
        .optional()?;

    if let Some(id) = existing {
        conn.execute(
            "UPDATE clips SET last_used_at = ?1 WHERE id = ?2",
            params![now, id],
        )?;
        return Ok((id, false));
    }

    let image = clip.image.as_ref();
    conn.execute(
        "INSERT INTO clips (kind, content, image_path, image_width, image_height, hash, preview,
                            char_count, created_at, last_used_at, title)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9,
                 (SELECT title FROM clips WHERE hash = ?6 AND title IS NOT NULL LIMIT 1))",
        params![
            kind_to_str(clip.kind),
            clip.content,
            image.map(|i| &i.path),
            image.map(|i| i.width),
            image.map(|i| i.height),
            clip.hash,
            clip.preview,
            clip.char_count,
            now
        ],
    )?;
    Ok((conn.last_insert_rowid(), true))
}

/// Put a pinboard item at the front of the history: an identical history item moves to the
/// front, otherwise the row is copied. Returns the history id and whether a row was created.
pub fn copy_to_history(conn: &Connection, clip_id: i64, now: i64) -> Result<(i64, bool), AppError> {
    let existing: Option<i64> = conn
        .query_row(
            "SELECT b.id FROM clips a JOIN clips b ON b.hash = a.hash
             WHERE a.id = ?1 AND b.pinboard_id IS NULL",
            params![clip_id],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(id) = existing {
        touch(conn, id, now)?;
        return Ok((id, false));
    }
    let inserted = conn.execute(
        "INSERT INTO clips (kind, content, image_path, image_width, image_height, hash, preview,
                            char_count, source_app_id, source_app_name, pinboard_id, created_at, last_used_at, title)
         SELECT kind, content, image_path, image_width, image_height, hash, preview,
                char_count, source_app_id, source_app_name, NULL, ?2, ?2, title
         FROM clips WHERE id = ?1",
        params![clip_id, now],
    )?;
    if inserted == 0 {
        return Err(AppError::NotFound(clip_id));
    }
    Ok((conn.last_insert_rowid(), true))
}

/// Keep the newest `limit` history items. Pinboard items are never trimmed.
pub fn trim_history(conn: &Connection, limit: u32) -> Result<usize, AppError> {
    let removed = conn.execute(
        "DELETE FROM clips WHERE pinboard_id IS NULL AND id NOT IN (
           SELECT id FROM clips WHERE pinboard_id IS NULL
           ORDER BY last_used_at DESC, id DESC LIMIT ?1
         )",
        params![limit],
    )?;
    Ok(removed)
}

pub fn list(conn: &Connection, q: &ListQuery) -> Result<Vec<Clip>, AppError> {
    let pattern = q
        .query
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(like_pattern);

    let sql = format!(
        "SELECT {COLUMNS} FROM clips
         WHERE pinboard_id IS ?1
           AND (?2 IS NULL OR content LIKE ?2 ESCAPE '\\' OR title LIKE ?2 ESCAPE '\\')
         ORDER BY last_used_at DESC, id DESC
         LIMIT ?3 OFFSET ?4"
    );
    let mut stmt = conn.prepare_cached(&sql)?;
    let rows = stmt.query_map(
        params![
            q.pinboard_id,
            pattern,
            q.limit.unwrap_or(DEFAULT_LIMIT),
            q.offset.unwrap_or(0)
        ],
        from_row,
    )?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn get(conn: &Connection, id: i64) -> Result<Clip, AppError> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM clips WHERE id = ?1"),
        params![id],
        from_row,
    )
    .optional()?
    .ok_or(AppError::NotFound(id))
}

/// Give a clip a title, or remove it with `None` or a blank string. Every row with the same
/// content (the history item and its pinboard copies) gets the same title.
pub fn set_title(conn: &Connection, id: i64, title: Option<&str>) -> Result<Clip, AppError> {
    let title = title.map(str::trim).filter(|t| !t.is_empty());
    if title.is_some_and(|t| t.chars().count() > TITLE_MAX) {
        return Err(AppError::Invalid(format!(
            "Titles can be at most {TITLE_MAX} characters."
        )));
    }
    let updated = conn.execute(
        "UPDATE clips SET title = ?1 WHERE hash = (SELECT hash FROM clips WHERE id = ?2)",
        params![title, id],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(id));
    }
    get(conn, id)
}

pub fn touch(conn: &Connection, id: i64, now: i64) -> Result<(), AppError> {
    match conn.execute(
        "UPDATE clips SET last_used_at = ?1 WHERE id = ?2",
        params![now, id],
    )? {
        0 => Err(AppError::NotFound(id)),
        _ => Ok(()),
    }
}

pub fn delete(conn: &Connection, id: i64) -> Result<(), AppError> {
    match conn.execute("DELETE FROM clips WHERE id = ?1", params![id])? {
        0 => Err(AppError::NotFound(id)),
        _ => Ok(()),
    }
}

/// Remove every history item. Pinboard items stay.
pub fn clear_history(conn: &Connection) -> Result<usize, AppError> {
    Ok(conn.execute("DELETE FROM clips WHERE pinboard_id IS NULL", [])?)
}

/// Copy a clip into a pinboard. If the pinboard already holds the same content,
/// that item is moved to the front instead of duplicated.
pub fn add_to_pinboard(
    conn: &Connection,
    clip_id: i64,
    pinboard_id: i64,
    now: i64,
) -> Result<Clip, AppError> {
    crate::db::pinboards::get(conn, pinboard_id)?;

    let existing: Option<i64> = conn
        .query_row(
            "SELECT b.id FROM clips a JOIN clips b ON b.hash = a.hash
             WHERE a.id = ?1 AND b.pinboard_id = ?2",
            params![clip_id, pinboard_id],
            |r| r.get(0),
        )
        .optional()?;

    let id = match existing {
        Some(id) => {
            touch(conn, id, now)?;
            id
        }
        None => {
            let inserted = conn.execute(
                "INSERT INTO clips (kind, content, image_path, image_width, image_height, hash, preview,
                                    char_count, source_app_id, source_app_name, pinboard_id, created_at, last_used_at, title)
                 SELECT kind, content, image_path, image_width, image_height, hash, preview,
                        char_count, source_app_id, source_app_name, ?2, ?3, ?3, title
                 FROM clips WHERE id = ?1",
                params![clip_id, pinboard_id, now],
            )?;
            if inserted == 0 {
                return Err(AppError::NotFound(clip_id));
            }
            conn.last_insert_rowid()
        }
    };
    get(conn, id)
}

/// Put a clip into a pinboard. A clip from another pinboard leaves its old one; a history clip
/// stays in history, like `add_to_pinboard`. Run inside a transaction.
pub fn move_to_pinboard(
    conn: &Connection,
    clip_id: i64,
    pinboard_id: i64,
    now: i64,
) -> Result<Clip, AppError> {
    let source = get(conn, clip_id)?;
    let target = add_to_pinboard(conn, clip_id, pinboard_id, now)?;
    if source.pinboard_id.is_some() && source.pinboard_id != Some(pinboard_id) {
        delete(conn, clip_id)?;
    }
    Ok(target)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clipboard::detect::prepare_text;
    use crate::db::{Db, pinboards};

    fn new(text: &str) -> NewClip {
        prepare_text(text, 1_000_000).unwrap()
    }

    fn history(conn: &Connection) -> Vec<Clip> {
        list(conn, &ListQuery::default()).unwrap()
    }

    #[test]
    fn upsert_inserts_then_moves_duplicate_to_front() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let (a, inserted_a) = upsert_history(&c, &new("satu"), 1).unwrap();
        upsert_history(&c, &new("dua"), 2).unwrap();
        assert!(inserted_a);

        let (again, inserted_again) = upsert_history(&c, &new("satu"), 3).unwrap();
        assert_eq!(again, a);
        assert!(!inserted_again);

        let items = history(&c);
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].content.as_deref(), Some("satu"));
        assert_eq!(items[0].last_used_at, 3);
        assert_eq!(items[0].created_at, 1);
    }

    #[test]
    fn trim_keeps_newest_and_spares_pinboards() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let board = pinboards::create(&c, "Kode", "blue", 0).unwrap();
        for i in 0..5 {
            upsert_history(&c, &new(&format!("item {i}")), i).unwrap();
        }
        let first = history(&c).last().unwrap().id;
        add_to_pinboard(&c, first, board.id, 10).unwrap();

        let removed = trim_history(&c, 2).unwrap();
        assert_eq!(removed, 3);
        let items = history(&c);
        assert_eq!(
            items
                .iter()
                .map(|c| c.content.clone().unwrap())
                .collect::<Vec<_>>(),
            vec!["item 4", "item 3"]
        );
        let pinned = list(
            &c,
            &ListQuery {
                pinboard_id: Some(board.id),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(pinned.len(), 1);
        assert_eq!(pinned[0].content.as_deref(), Some("item 0"));
    }

    #[test]
    fn search_is_case_insensitive_and_literal() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        upsert_history(&c, &new("Nomor Resi JNE"), 1).unwrap();
        upsert_history(&c, &new("diskon 50%"), 2).unwrap();
        upsert_history(&c, &new("diskon 500"), 3).unwrap();

        let q = |s: &str| {
            list(
                &c,
                &ListQuery {
                    query: Some(s.into()),
                    ..Default::default()
                },
            )
            .unwrap()
        };
        assert_eq!(q("resi").len(), 1);
        assert_eq!(q("50%").len(), 1, "% must match literally");
        assert_eq!(q("  ").len(), 3, "blank query lists everything");
    }

    #[test]
    fn list_respects_limit_and_offset() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        for i in 0..5 {
            upsert_history(&c, &new(&format!("x{i}")), i).unwrap();
        }
        let page = list(
            &c,
            &ListQuery {
                limit: Some(2),
                offset: Some(1),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(
            page.iter()
                .map(|c| c.content.clone().unwrap())
                .collect::<Vec<_>>(),
            vec!["x3", "x2"]
        );
    }

    #[test]
    fn delete_and_clear_history() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let board = pinboards::create(&c, "Simpan", "green", 0).unwrap();
        let (a, _) = upsert_history(&c, &new("a"), 1).unwrap();
        let (b, _) = upsert_history(&c, &new("b"), 2).unwrap();
        add_to_pinboard(&c, b, board.id, 3).unwrap();

        delete(&c, a).unwrap();
        assert!(matches!(delete(&c, a), Err(AppError::NotFound(_))));

        assert_eq!(clear_history(&c).unwrap(), 1);
        assert!(history(&c).is_empty());
        let pinned = list(
            &c,
            &ListQuery {
                pinboard_id: Some(board.id),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(pinned.len(), 1);
    }

    #[test]
    fn add_to_pinboard_copies_once() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let board = pinboards::create(&c, "Link", "red", 0).unwrap();
        let (id, _) = upsert_history(&c, &new("https://contoh.id"), 1).unwrap();

        let copy = add_to_pinboard(&c, id, board.id, 2).unwrap();
        assert_ne!(copy.id, id);
        assert_eq!(copy.pinboard_id, Some(board.id));
        assert_eq!(copy.kind, ClipKind::Link);

        let again = add_to_pinboard(&c, id, board.id, 5).unwrap();
        assert_eq!(again.id, copy.id);
        assert_eq!(again.last_used_at, 5);

        assert!(matches!(
            add_to_pinboard(&c, 999, board.id, 6),
            Err(AppError::NotFound(999))
        ));
        assert!(matches!(
            add_to_pinboard(&c, id, 999, 6),
            Err(AppError::PinboardNotFound(999))
        ));
    }

    #[test]
    fn touch_and_get() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let (id, _) = upsert_history(&c, &new("halo"), 1).unwrap();
        touch(&c, id, 9).unwrap();
        assert_eq!(get(&c, id).unwrap().last_used_at, 9);
        assert!(matches!(get(&c, 42), Err(AppError::NotFound(42))));
    }

    #[test]
    fn move_between_pinboards_leaves_the_old_one() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let a = pinboards::create(&c, "A", "red", 1).unwrap();
        let b = pinboards::create(&c, "B", "blue", 1).unwrap();
        let (hist, _) = upsert_history(&c, &new("halo"), 1).unwrap();
        let in_a = add_to_pinboard(&c, hist, a.id, 2).unwrap();

        let in_b = move_to_pinboard(&c, in_a.id, b.id, 3).unwrap();
        assert_eq!(in_b.pinboard_id, Some(b.id));
        assert!(matches!(get(&c, in_a.id), Err(AppError::NotFound(_))));
        // History is untouched.
        assert_eq!(history(&c).len(), 1);
    }

    #[test]
    fn move_from_history_keeps_the_history_item() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let a = pinboards::create(&c, "A", "red", 1).unwrap();
        let (hist, _) = upsert_history(&c, &new("halo"), 1).unwrap();

        let copy = move_to_pinboard(&c, hist, a.id, 2).unwrap();
        assert_eq!(copy.pinboard_id, Some(a.id));
        assert!(get(&c, hist).is_ok());
    }

    #[test]
    fn move_into_a_pinboard_that_has_it_merges() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let a = pinboards::create(&c, "A", "red", 1).unwrap();
        let b = pinboards::create(&c, "B", "blue", 1).unwrap();
        let (hist, _) = upsert_history(&c, &new("halo"), 1).unwrap();
        let in_a = add_to_pinboard(&c, hist, a.id, 2).unwrap();
        let in_b = add_to_pinboard(&c, hist, b.id, 2).unwrap();

        let moved = move_to_pinboard(&c, in_a.id, b.id, 5).unwrap();
        assert_eq!(moved.id, in_b.id);
        assert_eq!(moved.last_used_at, 5);
        assert!(matches!(get(&c, in_a.id), Err(AppError::NotFound(_))));
    }

    #[test]
    fn move_within_the_same_pinboard_keeps_it() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let a = pinboards::create(&c, "A", "red", 1).unwrap();
        let (hist, _) = upsert_history(&c, &new("halo"), 1).unwrap();
        let in_a = add_to_pinboard(&c, hist, a.id, 2).unwrap();

        assert_eq!(move_to_pinboard(&c, in_a.id, a.id, 3).unwrap().id, in_a.id);
        assert!(get(&c, in_a.id).is_ok());
    }

    #[test]
    fn titles_are_shared_searched_and_kept() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let board = pinboards::create(&c, "Auth", "blue", 0).unwrap();
        let (a, _) = upsert_history(&c, &new("token rahasia"), 1).unwrap();
        let pinned = add_to_pinboard(&c, a, board.id, 2).unwrap();

        let named = set_title(&c, a, Some("  Token staging  ")).unwrap();
        assert_eq!(named.title.as_deref(), Some("Token staging"));
        // The pinboard copy shows the same title.
        assert_eq!(
            get(&c, pinned.id).unwrap().title.as_deref(),
            Some("Token staging")
        );

        let found = list(
            &c,
            &ListQuery {
                query: Some("staging".into()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(found.len(), 1, "search matches the title");

        // Copied again after it left the history: the title comes back from the pinboard copy.
        delete(&c, a).unwrap();
        let (again, _) = upsert_history(&c, &new("token rahasia"), 3).unwrap();
        assert_eq!(
            get(&c, again).unwrap().title.as_deref(),
            Some("Token staging")
        );

        assert_eq!(set_title(&c, again, Some("   ")).unwrap().title, None);
        assert_eq!(get(&c, pinned.id).unwrap().title, None);
        assert!(matches!(
            set_title(&c, again, Some(&"x".repeat(TITLE_MAX + 1))),
            Err(AppError::Invalid(_))
        ));
        assert!(matches!(
            set_title(&c, 999, Some("x")),
            Err(AppError::NotFound(999))
        ));
    }

    #[test]
    fn copy_to_history_copies_or_moves_to_front() {
        let db = Db::open_in_memory().unwrap();
        let c = db.conn();
        let board = pinboards::create(&c, "Gambar", "blue", 0).unwrap();
        let (a, _) = upsert_history(&c, &new("satu"), 1).unwrap();
        let pinned = add_to_pinboard(&c, a, board.id, 2).unwrap();
        upsert_history(&c, &new("dua"), 3).unwrap();

        // Still in history: that item moves to the front, nothing is copied.
        assert_eq!(copy_to_history(&c, pinned.id, 4).unwrap(), (a, false));
        assert_eq!(history(&c)[0].id, a);

        // Gone from history: the pinboard row is copied back.
        delete(&c, a).unwrap();
        let (b, inserted) = copy_to_history(&c, pinned.id, 5).unwrap();
        assert!(inserted);
        let front = &history(&c)[0];
        assert_eq!(
            (front.id, front.content.as_deref(), front.pinboard_id),
            (b, Some("satu"), None)
        );
        assert!(matches!(
            copy_to_history(&c, 999, 6),
            Err(AppError::NotFound(999))
        ));
    }
}
