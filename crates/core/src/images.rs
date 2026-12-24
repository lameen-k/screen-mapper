//! Checks uploaded screenshots and makes thumbnails.

use std::io::Cursor;

use image::{DynamicImage, ImageFormat, ImageReader, Limits, codecs::jpeg::JpegEncoder};
use sha2::{Digest, Sha256};

use crate::error::{Result, invalid};

const MAX_SIDE: u32 = 12_000;
const THUMB_WIDTH: u32 = 480;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageSize {
    Full,
    Thumb,
}

pub(crate) struct Prepared {
    pub width: u32,
    pub height: u32,
    pub hash: String,
    pub extension: &'static str,
    pub thumb: Vec<u8>,
}

pub(crate) fn prepare(bytes: &[u8]) -> Result<Prepared> {
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format()?;
    let extension = match reader.format() {
        Some(ImageFormat::Png) => "png",
        Some(ImageFormat::Jpeg) => "jpg",
        Some(ImageFormat::WebP) => "webp",
        _ => return invalid("Screenshots must be PNG, JPEG or WebP images"),
    };
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    reader.limits(limits);
    let image = match reader.decode() {
        Ok(image) => image,
        Err(e) => return invalid(format!("The image could not be read: {e}")),
    };

    Ok(Prepared {
        width: image.width(),
        height: image.height(),
        hash: hex(&Sha256::digest(bytes))[..16].to_string(),
        extension,
        thumb: thumbnail(&image)?,
    })
}

fn thumbnail(image: &DynamicImage) -> Result<Vec<u8>> {
    let small = if image.width() > THUMB_WIDTH {
        let height = (u64::from(image.height()) * u64::from(THUMB_WIDTH) / u64::from(image.width())).max(1);
        image.thumbnail_exact(THUMB_WIDTH, height as u32)
    } else {
        image.clone()
    };
    let mut out = Vec::new();
    match JpegEncoder::new_with_quality(&mut out, 85).encode_image(&small.to_rgb8()) {
        Ok(()) => Ok(out),
        Err(e) => invalid(format!("The image could not be resized: {e}")),
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
