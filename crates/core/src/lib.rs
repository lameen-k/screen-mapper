//! Data model, storage and sync for Screen Mapper.

mod agents;
mod archive;
#[cfg(test)]
mod compatibility;
mod error;
mod history;
mod images;
pub mod model;
mod relocate;
mod sample;
mod screenshots;
mod store;
mod sync;
#[cfg(test)]
mod tests;
mod work;

/// The largest screenshot, as a file.
pub const MAX_IMAGE_BYTES: usize = 25 * 1024 * 1024;

pub use agents::Visitor;
pub use error::{Error, Result};
pub use images::ImageSize;
pub use relocate::{Destination, FoundProject};
pub use screenshots::{FoundShot, ShotFilter};
pub use store::{ShotPlace, Store, default_data_dir};
