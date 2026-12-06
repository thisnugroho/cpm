use serde::{Serialize, Serializer};

/// Error type returned by every Tauri command. Messages are shown to the user, so they are
/// in Indonesian and never include clipboard content.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Item {0} tidak ditemukan.")]
    NotFound(i64),
    #[error("Koleksi {0} tidak ditemukan.")]
    PinboardNotFound(i64),
    #[error("{0}")]
    Invalid(String),
    #[error("Clipboard tidak bisa diakses.")]
    Clipboard,
    #[error("Database bermasalah: {0}")]
    Db(#[from] rusqlite::Error),
}

// Commands must return serializable errors; send the message string to the frontend.
impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_as_message() {
        let json = serde_json::to_string(&AppError::NotFound(7)).unwrap();
        assert_eq!(json, "\"Item 7 tidak ditemukan.\"");
    }
}
