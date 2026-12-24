/// Messages are shown to people and agents, so they say what to do.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("{0} was not found")]
    NotFound(String),
    #[error("{0}")]
    Invalid(String),
    #[error("{0}")]
    Conflict(String),
    #[error("Storage problem: {0}")]
    Database(#[from] rusqlite::Error),
    #[error("Storage problem: {0}")]
    Io(#[from] std::io::Error),
    #[error("Storage problem: {0}")]
    Json(#[from] serde_json::Error),
}

pub type Result<T> = std::result::Result<T, Error>;

pub(crate) fn invalid<T>(message: impl Into<String>) -> Result<T> {
    Err(Error::Invalid(message.into()))
}
