use serde::{Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("not found")]
    NotFound,
    #[error("invalid input: {0}")]
    Invalid(String),
    #[error("internal error")]
    Internal,
}

/// Errors cross into the webview as plain strings. Details of database or
/// file-system failures are logged here, never sent to the UI.
impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let message = match self {
            AppError::NotFound | AppError::Invalid(_) => self.to_string(),
            _ => {
                eprintln!("[dem] {self}");
                "internal error".to_string()
            }
        };
        serializer.serialize_str(&message)
    }
}
