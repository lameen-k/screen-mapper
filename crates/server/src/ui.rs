//! Serves the built interface, which is embedded in release builds and read from disk in debug builds.

use axum::http::{StatusCode, Uri, header};
use axum::response::{IntoResponse, Response};
use rust_embed::RustEmbed;

use crate::api::error_body;

#[derive(RustEmbed)]
#[folder = "../../ui/dist"]
#[allow_missing = true]
struct Assets;

const LICENSES: &str = "third-party-licenses.txt";

/// Only releases have the licences of what they are built with, see `scripts/licenses.mjs`.
pub fn licenses() -> Option<String> {
    Assets::get(LICENSES).map(|_| format!("/{LICENSES}"))
}

pub async fn serve(uri: Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    if path.starts_with("api/") {
        return (StatusCode::NOT_FOUND, error_body("There is nothing at this address")).into_response();
    }
    // Any other unknown path is a page inside the app.
    let (name, file) = match Assets::get(path) {
        Some(file) => (path, file),
        None => match Assets::get("index.html") {
            Some(file) => ("index.html", file),
            None => {
                let message = "The interface is not built yet. Run `pnpm build`, or use `pnpm dev`.";
                return (StatusCode::NOT_FOUND, message).into_response();
            }
        },
    };
    let mime = mime_guess::from_path(name).first_or_octet_stream();
    // Files in assets/ have a content hash in their name.
    let cache = if name.starts_with("assets/") { "public, max-age=31536000, immutable" } else { "no-cache" };
    let headers = [
        (header::CONTENT_TYPE, mime.as_ref().to_string()),
        (header::CACHE_CONTROL, cache.into()),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff".into()),
        (header::X_FRAME_OPTIONS, "DENY".into()),
    ];
    (headers, file.data).into_response()
}
