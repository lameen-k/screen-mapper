//! HTTP API, MCP server and web UI host. Used by the `screen-mapper` program and the desktop app.

mod api;
mod auth;
#[cfg(test)]
mod compatibility;
mod desktop;
pub mod links;
mod mcp;
#[cfg(test)]
mod tests;
mod ui;
mod updates;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::middleware;
use screenmapper_core::model::{Actor, ChangeEvent};
use screenmapper_core::{Error, Result};
use tokio::net::TcpListener;
use tokio::sync::{RwLock, broadcast};

pub use desktop::Desktop;
pub use screenmapper_core::{Store, default_data_dir};
pub use updates::{How, Stage, UpdateStatus};

pub const DEFAULT_PORT: u16 = 4747;
/// Screenshots and JSON. A project to import may be larger, see `api::import_project`.
const MAX_UPLOAD_BYTES: usize = screenmapper_core::MAX_IMAGE_BYTES;

struct Data {
    store: Arc<Store>,
    folder: PathBuf,
}

#[derive(Clone)]
pub struct AppState {
    /// All work holds this for reading. Changing the folder takes it for writing, so nothing is lost in between.
    data: Arc<RwLock<Data>>,
    desktop: Option<Arc<dyn Desktop>>,
    changing_folder: Arc<Mutex<()>>,
    updates: Arc<updates::Updates>,
    events: broadcast::Sender<ChangeEvent>,
    token: Option<Arc<str>>,
}

impl AppState {
    pub fn new(data_dir: PathBuf, token: Option<String>) -> Result<Self> {
        Ok(Self {
            data: Arc::new(RwLock::new(Data {
                store: Arc::new(Store::open(&data_dir)?),
                folder: std::path::absolute(data_dir)?,
            })),
            desktop: None,
            changing_folder: Arc::default(),
            updates: Arc::new(updates::Updates::from_environment()),
            events: broadcast::channel(256).0,
            token: token.filter(|t| !t.is_empty()).map(Into::into),
        })
    }

    /// Runs storage work off the async threads.
    async fn run<T: Send + 'static>(&self, work: impl FnOnce(&Store) -> Result<T> + Send + 'static) -> Result<T> {
        let data = self.data.clone().read_owned().await;
        match tokio::task::spawn_blocking(move || work(&data.store)).await {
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
