//! Data shapes shared with the frontend. Mirror in `src/lib/types.ts`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ClipKind {
    Text,
    Link,
    Image,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    pub id: i64,
    pub kind: ClipKind,
    /// Set by the user to say what the clip is about. `None` shows the type label.
    pub title: Option<String>,
    pub content: Option<String>,
    pub image_path: Option<String>,
    pub image_width: Option<u32>,
    pub image_height: Option<u32>,
    pub preview: Option<String>,
    pub char_count: Option<u32>,
    pub source_app_id: Option<String>,
    pub source_app_name: Option<String>,
    pub pinboard_id: Option<i64>,
    /// Unix milliseconds.
    pub created_at: i64,
    /// Unix milliseconds.
    pub last_used_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pinboard {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub position: i64,
    pub created_at: i64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clip_serializes_camel_case() {
        let clip = Clip {
            id: 1,
            kind: ClipKind::Link,
            title: None,
            content: Some("https://example.com".into()),
            image_path: None,
            image_width: None,
            image_height: None,
            preview: None,
            char_count: Some(19),
            source_app_id: None,
            source_app_name: None,
            pinboard_id: None,
            created_at: 0,
            last_used_at: 0,
        };
        let v = serde_json::to_value(&clip).unwrap();
        assert_eq!(v["kind"], "link");
        assert_eq!(v["charCount"], 19);
        assert!(v.get("lastUsedAt").is_some());
    }
}

/// Settings shown in the panel. Grows with P1 (history limit, theme, retention).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// `global-hotkey` string, e.g. `Super+Shift+KeyV`.
    pub shortcut: String,
    pub shortcut_registered: bool,
    pub start_at_login: bool,
    /// Version of the running app.
    pub version: String,
}
