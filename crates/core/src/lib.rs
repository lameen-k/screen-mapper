//! Data model, storage and sync for Screen Mapper.

mod error;
mod history;
mod images;
pub mod model;
mod sample;
mod store;
mod sync;
#[cfg(test)]
mod tests;

pub use error::{Error, Result};
pub use images::ImageSize;
pub use store::{ShotPlace, Store, default_data_dir};
