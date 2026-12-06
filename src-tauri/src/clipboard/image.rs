//! Turn raw clipboard image data (PNG or TIFF) into a stored PNG plus a card thumbnail.

use std::io::Cursor;

use image::{ImageFormat, ImageReader, Limits};

use super::detect::hash;
use crate::db::clips::{ImageMeta, NewClip};
use crate::images::ImageStore;
use crate::models::ClipKind;

/// Longest thumbnail side in pixels: cards are about 236 × 150 logical px, twice that on Retina.
const THUMB_SIDE: u32 = 480;
/// Refuse to decode anything wider or taller than this (decompression bombs).
const MAX_SIDE: u32 = 16_384;
const MAX_DECODE_BYTES: u64 = 512 * 1024 * 1024;

pub struct PreparedImage {
    pub png: Vec<u8>,
    pub thumb: Vec<u8>,
    pub hash: String,
    pub width: u32,
    pub height: u32,
}

/// `None` when the data is larger than `max_bytes` or cannot be decoded.
pub fn prepare_image(data: &[u8], max_bytes: usize) -> Option<PreparedImage> {
    if data.is_empty() || data.len() > max_bytes {
        return None;
    }
    let mut reader = ImageReader::new(Cursor::new(data))
        .with_guessed_format()
        .ok()?;
    let format = reader.format()?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(MAX_DECODE_BYTES);
    reader.limits(limits);
    let img = match reader.decode() {
        Ok(img) => img,
        Err(e) => {
            log::info!("clipboard image skipped: {e}");
            return None;
        }
    };

    // PNG data is kept as is; anything else (TIFF) is re-encoded once.
    let png = if format == ImageFormat::Png {
        data.to_vec()
    } else {
        encode_png(&img)?
    };
    // `thumbnail` also scales up, so a small image is its own thumbnail.
    let thumb = if img.width() > THUMB_SIDE || img.height() > THUMB_SIDE {
        encode_png(&img.thumbnail(THUMB_SIDE, THUMB_SIDE))?
    } else {
        png.clone()
    };
    Some(PreparedImage {
        hash: hash(&png),
        width: img.width(),
        height: img.height(),
        png,
        thumb,
    })
}

fn encode_png(img: &image::DynamicImage) -> Option<Vec<u8>> {
    let mut out = Cursor::new(Vec::new());
    match img.write_to(&mut out, ImageFormat::Png) {
        Ok(()) => Some(out.into_inner()),
        Err(e) => {
            log::warn!("png encode: {e}");
            None
        }
    }
}

/// Write the files, then describe the clip for the database.
pub fn store(store: &ImageStore, img: &PreparedImage) -> std::io::Result<NewClip> {
    let path = store.save(&img.hash, &img.png, &img.thumb)?;
    Ok(NewClip {
        kind: ClipKind::Image,
        content: None,
        hash: img.hash.clone(),
        preview: None,
        char_count: None,
        image: Some(ImageMeta {
            path,
            width: img.width,
            height: img.height,
        }),
    })
}

#[cfg(test)]
pub mod tests {
    use super::*;

    /// A small RGBA image encoded as `format`.
    pub fn sample(width: u32, height: u32, format: ImageFormat) -> Vec<u8> {
        let img = image::RgbaImage::from_fn(width, height, |x, y| {
            image::Rgba([(x % 256) as u8, (y % 256) as u8, 120, 255])
        });
        let mut out = Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut out, format)
            .unwrap();
        out.into_inner()
    }

    #[test]
    fn keeps_png_bytes_and_makes_a_thumbnail() {
        let data = sample(1200, 600, ImageFormat::Png);
        let img = prepare_image(&data, usize::MAX).unwrap();
        assert_eq!((img.width, img.height), (1200, 600));
        assert_eq!(img.png, data);
        let thumb = image::load_from_memory(&img.thumb).unwrap();
        assert_eq!((thumb.width(), thumb.height()), (480, 240));
    }

    #[test]
    fn small_images_are_not_scaled_up() {
        let data = sample(125, 125, ImageFormat::Png);
        let img = prepare_image(&data, usize::MAX).unwrap();
        assert_eq!(img.thumb, data);
    }

    #[test]
    fn converts_tiff_to_png() {
        let img = prepare_image(&sample(40, 30, ImageFormat::Tiff), usize::MAX).unwrap();
        assert_eq!(image::guess_format(&img.png).unwrap(), ImageFormat::Png);
        assert_eq!((img.width, img.height), (40, 30));
        // Same pixels give the same hash, so a repeated copy is deduplicated.
        let again = prepare_image(&sample(40, 30, ImageFormat::Tiff), usize::MAX).unwrap();
        assert_eq!(img.hash, again.hash);
    }

    #[test]
    fn rejects_oversized_and_garbage() {
        let data = sample(10, 10, ImageFormat::Png);
        assert!(prepare_image(&data, data.len() - 1).is_none());
        assert!(prepare_image(b"bukan gambar", usize::MAX).is_none());
        assert!(prepare_image(&[], usize::MAX).is_none());
    }
}
