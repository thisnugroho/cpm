//! Turn raw clipboard text into a storable clip: kind, preview, hash.

use sha2::{Digest, Sha256};
use url::Url;

use crate::db::clips::NewClip;
use crate::models::ClipKind;

/// Characters kept in `preview`. Cards show at most 6 lines, so this is plenty.
const PREVIEW_CHARS: usize = 400;

/// `None` when the text should not be stored: blank, or larger than `max_bytes`.
pub fn prepare_text(text: &str, max_bytes: usize) -> Option<NewClip> {
    if text.trim().is_empty() || text.len() > max_bytes {
        return None;
    }
    let kind = detect_kind(text);
    Some(NewClip {
        kind,
        content: Some(text.to_owned()),
        hash: hash(text),
        preview: Some(text.chars().take(PREVIEW_CHARS).collect()),
        char_count: Some(u32::try_from(text.chars().count()).unwrap_or(u32::MAX)),
        image: None,
    })
}

/// A single http(s) URL with a host is a link; anything else is text.
pub fn detect_kind(text: &str) -> ClipKind {
    let t = text.trim();
    if t.contains(char::is_whitespace) {
        return ClipKind::Text;
    }
    match Url::parse(t) {
        Ok(u) if matches!(u.scheme(), "http" | "https") && u.host_str().is_some() => ClipKind::Link,
        _ => ClipKind::Text,
    }
}

/// SHA-256 hex digest, used to deduplicate clips.
pub fn hash(bytes: impl AsRef<[u8]>) -> String {
    Sha256::digest(bytes.as_ref())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_links() {
        assert_eq!(detect_kind("https://contoh.id/a?b=1"), ClipKind::Link);
        assert_eq!(detect_kind("  http://localhost:3000\n"), ClipKind::Link);
    }

    #[test]
    fn everything_else_is_text() {
        for t in [
            "halo dunia",
            "lihat https://contoh.id",
            "contoh.id",
            "mailto:a@b.c",
            "ftp://contoh.id",
            "https://",
        ] {
            assert_eq!(detect_kind(t), ClipKind::Text, "{t}");
        }
    }

    #[test]
    fn rejects_blank_and_oversized() {
        assert!(prepare_text("  \n\t ", 100).is_none());
        assert!(prepare_text("abcdef", 5).is_none());
        assert!(prepare_text("abcde", 5).is_some());
    }

    #[test]
    fn preview_count_and_hash() {
        let long = "é".repeat(500);
        let c = prepare_text(&long, 10_000).unwrap();
        assert_eq!(c.preview.unwrap().chars().count(), 400);
        assert_eq!(c.char_count, Some(500));
        assert_eq!(c.hash.len(), 64);
        assert_eq!(c.hash, prepare_text(&long, 10_000).unwrap().hash);
        assert_ne!(c.hash, prepare_text("lain", 100).unwrap().hash);
    }
}
