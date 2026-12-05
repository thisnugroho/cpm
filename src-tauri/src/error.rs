use serde::{Serialize, Serializer};

/// Error type returned by every Tauri command.
#[derive(Debug, thiserror::Error)]
#[allow(dead_code)] // Variants are used once commands land in M1.
pub enum AppError {
    #[error("item {0} tidak ditemukan")]
    NotFound(i64),
    #[error("{0}")]
    Internal(String),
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
        assert_eq!(json, "\"item 7 tidak ditemukan\"");
    }
}
