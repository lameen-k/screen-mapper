//! Data model, storage and sync for Screen View.

mod error;
mod images;
pub mod model;
mod store;
mod sync;
#[cfg(test)]
mod tests;

pub use error::{Error, Result};
pub use images::ImageSize;
pub use store::{Store, default_data_dir};
