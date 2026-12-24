//! Who may talk to the server.
//!
//! Without a token the server is for this machine only, and the danger is a web page the person
//! happens to visit. Checking `Host` stops DNS rebinding, and checking `Origin` stops other sites.

use axum::extract::{Request, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::{Json, http::HeaderValue};
use serde::Deserialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

use crate::AppState;
use crate::api::error_body;

const COOKIE: &str = "screen_mapper_session";

pub async fn guard(State(state): State<AppState>, request: Request, next: Next) -> Response {
    let headers = request.headers();
    let host = headers
        .get(header::HOST)
        .and_then(|h| h.to_str().ok())
        .or_else(|| request.uri().authority().map(|a| a.as_str()))
        .unwrap_or_default();

    if state.token.is_none() && !is_loopback(host) {
        return refuse(StatusCode::FORBIDDEN, "This server only answers to localhost. Set a token to use another name");
    }
    if let Some(origin) = headers.get(header::ORIGIN) {
        let origin = origin.to_str().ok().and_then(|o| o.split_once("://")).map(|(_, authority)| authority);
        // A page on this machine may use another port, such as the UI's development server.
        let allowed = origin.is_some_and(|o| o == host || (is_loopback(o) && is_loopback(host)));
        if !allowed {
            return refuse(StatusCode::FORBIDDEN, "Requests from other websites are not allowed");
        }
    }

    let path = request.uri().path();
    let private = path.starts_with("/api/") || path == "/mcp" || path.starts_with("/mcp/");
    let open = matches!(path, "/api/status" | "/api/login");
    if private && !open && !is_signed_in(&state, headers) {
        return refuse(StatusCode::UNAUTHORIZED, "A valid access token is required");
    }
    next.run(request).await
}

fn refuse(status: StatusCode, message: &str) -> Response {
    let mut response = (status, error_body(message)).into_response();
    if status == StatusCode::UNAUTHORIZED {
        response.headers_mut().insert(header::WWW_AUTHENTICATE, HeaderValue::from_static("Bearer"));
    }
    response
}

fn is_loopback(authority: &str) -> bool {
    let name = match authority.strip_prefix('[') {
        Some(rest) => rest.split(']').next().unwrap_or_default(),
        None => authority.split(':').next().unwrap_or_default(),
    };
    matches!(name, "localhost" | "127.0.0.1" | "::1")
}

fn session(token: &str) -> String {
    Sha256::digest(format!("screen-mapper-session:{token}")).iter().map(|b| format!("{b:02x}")).collect()
}

fn same(a: &str, b: &str) -> bool {
    a.as_bytes().ct_eq(b.as_bytes()).into()
}

fn is_signed_in(state: &AppState, headers: &HeaderMap) -> bool {
    let Some(token) = &state.token else { return true };
    let bearer = headers
        .get(header::AUTHORIZATION)
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
        .is_some_and(|t| same(t.trim(), token));
    bearer
        || headers
            .get_all(header::COOKIE)
            .iter()
            .filter_map(|h| h.to_str().ok())
            .flat_map(|h| h.split(';'))
            .filter_map(|c| c.trim().split_once('='))
            .any(|(name, value)| name == COOKIE && same(value, &session(token)))
}

pub async fn status(State(state): State<AppState>, headers: HeaderMap) -> impl IntoResponse {
    Json(json!({
        "app": "screen-mapper",
        "version": env!("CARGO_PKG_VERSION"),
        "authRequired": state.token.is_some(),
        "authenticated": is_signed_in(&state, &headers),
    }))
}

#[derive(Deserialize)]
pub struct Login {
    token: String,
}

pub async fn login(State(state): State<AppState>, headers: HeaderMap, Json(login): Json<Login>) -> Response {
    let Some(token) = &state.token else { return StatusCode::NO_CONTENT.into_response() };
    if !same(login.token.trim(), token) {
        // Slows down guessing.
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        return refuse(StatusCode::UNAUTHORIZED, "That token is not correct");
    }
    let https = headers.get("x-forwarded-proto").is_some_and(|p| p == "https");
    let secure = if https { "; Secure" } else { "" };
    let cookie = format!("{COOKIE}={}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000{secure}", session(token));
    (StatusCode::NO_CONTENT, [(header::SET_COOKIE, cookie)]).into_response()
}
