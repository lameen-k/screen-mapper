//! HTTP API, MCP server and web UI host. Used by the `screen-mapper` program and the desktop app.

mod api;
mod auth;
mod mcp;
#[cfg(test)]
mod tests;
mod ui;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::middleware;
use screenmapper_core::model::{Actor, ChangeEvent};
use screenmapper_core::{Error, Result, Store};
use tokio::net::TcpListener;
use tokio::sync::broadcast;

pub use screenmapper_core::default_data_dir;

pub const DEFAULT_PORT: u16 = 4747;
/// Screenshots and JSON. A project to import may be larger, see `api::import_project`.
const MAX_UPLOAD_BYTES: usize = screenmapper_core::MAX_IMAGE_BYTES;

/// Shows a folder to the person at this computer.
type OpenFolder = dyn Fn(&Path) -> std::result::Result<(), String> + Send + Sync;

#[derive(Clone)]
pub struct AppState {
    store: Arc<Store>,
    data_dir: Arc<Path>,
    open_folder: Option<Arc<OpenFolder>>,
    events: broadcast::Sender<ChangeEvent>,
    token: Option<Arc<str>>,
}

impl AppState {
    pub fn new(data_dir: PathBuf, token: Option<String>) -> Result<Self> {
        Ok(Self {
            store: Arc::new(Store::open(&data_dir)?),
            data_dir: std::path::absolute(data_dir)?.into(),
            open_folder: None,
            events: broadcast::channel(256).0,
            token: token.filter(|t| !t.is_empty()).map(Into::into),
        })
    }

    /// For the desktop app. Elsewhere the server may be on another computer than the person.
    pub fn with_open_folder(
        mut self,
        open: impl Fn(&Path) -> std::result::Result<(), String> + Send + Sync + 'static,
    ) -> Self {
        self.open_folder = Some(Arc::new(open));
        self
    }

    /// Runs storage work off the async threads.
    async fn run<T: Send + 'static>(&self, work: impl FnOnce(&Store) -> Result<T> + Send + 'static) -> Result<T> {
        let store = self.store.clone();
        match tokio::task::spawn_blocking(move || work(&store)).await {
            Ok(result) => result,
            Err(e) => Err(Error::Io(std::io::Error::other(e))),
        }
    }

    fn changed(&self, project_id: String, actor: Actor) {
        // Fails only when nobody is listening, which is fine.
        let _ = self.events.send(ChangeEvent { project_id, actor });
    }
}

pub fn router(state: AppState) -> Router {
    Router::new()
        .nest("/api", api::routes())
        .nest_service("/mcp", mcp::service(state.clone()))
        .fallback(ui::serve)
        .layer(DefaultBodyLimit::max(MAX_UPLOAD_BYTES))
        .layer(middleware::from_fn_with_state(state.clone(), auth::guard))
        .with_state(state)
}

/// Serves until the process ends. Refuses to listen beyond this machine without a token.
pub async fn serve(listener: TcpListener, state: AppState) -> std::io::Result<()> {
    if state.token.is_none() && !listener.local_addr()?.ip().is_loopback() {
        return Err(std::io::Error::other(
            "Listening on this address lets other machines connect, so a token is required. Set SCREEN_MAPPER_TOKEN",
        ));
    }
    axum::serve(listener, router(state)).await
}
