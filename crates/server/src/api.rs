//! The HTTP API, described in `docs/api.md`. Handlers only translate; the rules are in `screenmapper-core`.

use std::convert::Infallible;

use axum::body::{Body as RawBody, Bytes};
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRequest, Path, Query, State};
use axum::http::{StatusCode, header};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch, post, put};
use axum::{Json, Router};
use screenmapper_core::model::*;
use screenmapper_core::{Error, ImageSize, ShotFilter, ShotPlace, Store};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::io::AsyncWriteExt;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::{Stream, StreamExt};
use tokio_util::io::ReaderStream;

use crate::{AppState, UpdateStatus, auth, links, ui};

/// Far more than a project needs, and still an end for something that never stops sending.
const MAX_PROJECT_BYTES: u64 = 4 * 1024 * 1024 * 1024;

type ApiResult<T> = Result<T, ApiError>;

pub struct ApiError(StatusCode, String);

pub fn error_body(message: &str) -> Json<Value> {
    Json(json!({ "error": message }))
}

impl From<Error> for ApiError {
    fn from(error: Error) -> Self {
        let status = match &error {
            Error::NotFound(_) => StatusCode::NOT_FOUND,
            Error::Invalid(_) => StatusCode::BAD_REQUEST,
            Error::Conflict(_) => StatusCode::CONFLICT,
            Error::Database(_) | Error::Io(_) | Error::Json(_) => {
                tracing::error!("{error}");
                StatusCode::INTERNAL_SERVER_ERROR
            }
        };
        Self(status, error.to_string())
    }
}

impl From<JsonRejection> for ApiError {
    fn from(rejection: JsonRejection) -> Self {
        Self(rejection.status(), rejection.body_text())
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, error_body(&self.1)).into_response()
    }
}

/// JSON body whose errors use our error format.
#[derive(FromRequest)]
#[from_request(via(Json), rejection(ApiError))]
struct Body<T>(T);

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/status", get(auth::status))
        .route("/login", post(auth::login))
        .route("/settings", get(settings))
        .route("/data-folder/open", post(open_data_folder))
        .route("/data-folder/change", post(change_data_folder))
        .route("/agents", get(list_agents))
        .route("/updates", get(updates))
        .route("/updates/check", post(check_for_updates))
        .route("/updates/install", post(install_update))
        .route("/updates/restart", post(restart_after_update))
        .route("/events", get(events))
        .route("/sample", post(create_sample))
        .route("/import", post(import_project))
        .route("/projects", get(list_projects).post(create_project))
        .route("/projects/{project}", get(get_map).patch(update_project).delete(delete_project))
        .route("/projects/{project}/targets", post(create_target))
        .route("/projects/{project}/groups", post(create_group))
        .route("/projects/{project}/screens", post(create_screen))
        .route("/projects/{project}/connections", post(create_connection))
        .route("/projects/{project}/positions", put(set_positions))
        .route("/projects/{project}/shots", get(download_shots).put(put_shot))
        .route("/projects/{project}/sync", post(sync))
        .route("/projects/{project}/changes", get(list_changes))
        .route("/projects/{project}/undo", post(undo))
        .route("/projects/{project}/redo", post(redo))
        .route("/projects/{project}/export", get(export))
        .route("/projects/{project}/file", get(export_file))
        .route("/targets/{id}", patch(update_target).delete(delete_target))
        .route("/groups/{id}", patch(update_group).delete(delete_group))
        .route("/screens/{id}", patch(update_screen).delete(delete_screen))
        .route("/connections/{id}", patch(update_connection).delete(delete_connection))
        .route("/shots/{id}", axum::routing::delete(delete_shot))
        .route("/shots/{id}/image", get(shot_image))
}

async fn settings(State(state): State<AppState>) -> Json<Value> {
    Json(json!({
        "dataFolder": state.data.read().await.folder.to_string_lossy(),
        "canOpenDataFolder": state.desktop.is_some(),
        "canChangeDataFolder": state.desktop.as_ref().is_some_and(|d| d.can_change_data_folder()),
        "links": {
            "project": links::PROJECT,
            "releases": links::releases(),
            "reportProblem": links::report_problem(state.desktop.is_some()),
            "licenses": ui::licenses(),
        },
    }))
}

/// Takes no path, so a request can never open anything else.
async fn open_data_folder(State(state): State<AppState>) -> ApiResult<StatusCode> {
    let Some(desktop) = &state.desktop else {
        return Err(ApiError(StatusCode::CONFLICT, "Only the desktop app can open the data folder".into()));
    };
    let folder = state.data.read().await.folder.clone();
    desktop.open_folder(&folder).map_err(|e| {
        ApiError(StatusCode::INTERNAL_SERVER_ERROR, format!("The data folder could not be opened: {e}"))
    })?;
    Ok(StatusCode::NO_CONTENT)
}

/// Takes no path either: the person picks the folder and confirms, in windows of the system.
async fn change_data_folder(State(state): State<AppState>) -> ApiResult<Json<Value>> {
    let changed = state.change_data_folder().await?;
    Ok(Json(json!({ "previous": changed.map(|c| c.previous.to_string_lossy().into_owned()) })))
}

async fn list_agents(State(state): State<AppState>) -> ApiResult<Json<Vec<Agent>>> {
    Ok(Json(state.run(Store::agents).await?))
}

async fn updates(State(state): State<AppState>) -> Json<UpdateStatus> {
    Json(state.updates().await)
}

async fn check_for_updates(State(state): State<AppState>) -> ApiResult<Json<UpdateStatus>> {
    state.check_for_updates().await.map(Json).map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

/// Takes no version or address: only our own signed releases can be installed.
async fn install_update(State(state): State<AppState>) -> ApiResult<Json<UpdateStatus>> {
    state.install_update().map_err(|e| ApiError(StatusCode::CONFLICT, e))?;
    Ok(Json(state.updates().await))
}

async fn restart_after_update(State(state): State<AppState>) -> ApiResult<StatusCode> {
    state.restart_after_update().map_err(|e| ApiError(StatusCode::CONFLICT, e))?;
    Ok(StatusCode::NO_CONTENT)
}

/// Runs a change to a project, then tells everyone watching.
async fn change<T: Send + 'static>(
    state: &AppState,
    project: String,
    actor: Actor,
    work: impl FnOnce(&Store, &str) -> screenmapper_core::Result<T> + Send + 'static,
) -> ApiResult<T> {
    let (id, result) = state
        .run(move |store| {
            let id = store.project_id(&project)?;
            let result = work(store, &id)?;
            Ok((id, result))
        })
        .await?;
    state.changed(id, actor);
    Ok(result)
}

/// The same, for a change to one item.
async fn change_item<T: Send + 'static>(
    state: &AppState,
    id: String,
    work: impl FnOnce(&Store, &str) -> screenmapper_core::Result<T> + Send + 'static,
) -> ApiResult<T> {
    let (project, result) = state
        .run(move |store| {
            let project = store.project_of(&id)?;
            let result = work(store, &id)?;
            Ok((project, result))
        })
        .await?;
    state.changed(project, Actor::User);
    Ok(result)
}

async fn events(State(state): State<AppState>) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let stream = BroadcastStream::new(state.events.subscribe()).filter_map(|event| {
        // A client that fell behind misses some events, but the next one refreshes the whole map.
        Some(Ok(Event::default().event("change").json_data(event.ok()?).ok()?))
    });
    Sse::new(stream).keep_alive(KeepAlive::default())
}

async fn list_projects(State(state): State<AppState>) -> ApiResult<Json<Vec<ProjectSummary>>> {
    Ok(Json(state.run(Store::projects).await?))
}

async fn create_project(
    State(state): State<AppState>,
    Body(input): Body<ProjectInput>,
) -> ApiResult<(StatusCode, Json<Project>)> {
    let project = state.run(move |s| s.create_project(&input, vec![])).await?;
    state.changed(project.id.clone(), Actor::User);
    Ok((StatusCode::CREATED, Json(project)))
}

async fn create_sample(State(state): State<AppState>) -> ApiResult<(StatusCode, Json<Project>)> {
    let project = state.run(Store::create_sample).await?;
    state.changed(project.id.clone(), Actor::User);
    Ok((StatusCode::CREATED, Json(project)))
}

async fn get_map(State(state): State<AppState>, Path(project): Path<String>) -> ApiResult<Json<ProjectMap>> {
    Ok(Json(state.run(move |s| s.map(&project)).await?))
}

async fn delete_project(State(state): State<AppState>, Path(project): Path<String>) -> ApiResult<StatusCode> {
    change(&state, project, Actor::User, |s, id| s.delete_project(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn update_project(
    State(state): State<AppState>,
    Path(project): Path<String>,
    Body(input): Body<ProjectInput>,
) -> ApiResult<Json<Project>> {
    Ok(Json(change(&state, project, Actor::User, move |s, id| s.update_project(id, &input)).await?))
}

macro_rules! create {
    ($handler:ident, $input:ty, $output:ty) => {
        async fn $handler(
            State(state): State<AppState>,
            Path(project): Path<String>,
            Body(input): Body<$input>,
        ) -> ApiResult<(StatusCode, Json<$output>)> {
            let item = change(&state, project, Actor::User, move |s, id| s.$handler(id, &input)).await?;
            Ok((StatusCode::CREATED, Json(item)))
        }
    };
}
create!(create_target, TargetInput, Target);
create!(create_group, GroupInput, Group);
create!(create_screen, ScreenInput, Screen);
create!(create_connection, ConnectionInput, Connection);

macro_rules! update {
    ($handler:ident, $input:ty, $output:ty) => {
        async fn $handler(
            State(state): State<AppState>,
            Path(id): Path<String>,
            Body(input): Body<$input>,
        ) -> ApiResult<Json<$output>> {
            Ok(Json(change_item(&state, id, move |s, id| s.$handler(id, &input)).await?))
        }
    };
}
update!(update_target, TargetInput, Target);
update!(update_group, GroupInput, Group);
update!(update_screen, ScreenInput, Screen);
update!(update_connection, ConnectionInput, Connection);

macro_rules! delete {
    ($handler:ident) => {
        async fn $handler(State(state): State<AppState>, Path(id): Path<String>) -> ApiResult<StatusCode> {
            change_item(&state, id, |s, id| s.$handler(id)).await?;
            Ok(StatusCode::NO_CONTENT)
        }
    };
}
delete!(delete_target);
delete!(delete_group);
delete!(delete_screen);
delete!(delete_connection);
delete!(delete_shot);

async fn set_positions(
    State(state): State<AppState>,
    Path(project): Path<String>,
    Body(positions): Body<Vec<ScreenPosition>>,
) -> ApiResult<StatusCode> {
    change(&state, project, Actor::User, move |s, id| s.set_positions(id, &positions)).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ShotQuery {
    screen: String,
    target: String,
    #[serde(default)]
    state: String,
    source_hash: Option<String>,
    /// The interface says `user`. Agents upload with a plain command, so `agent` is the default.
    #[serde(default)]
    by: Actor,
}

async fn put_shot(
    State(state): State<AppState>,
    Path(project): Path<String>,
    Query(q): Query<ShotQuery>,
    bytes: Bytes,
) -> ApiResult<Json<Shot>> {
    let shot = change(&state, project, q.by, move |s, id| {
        let place = ShotPlace { screen: &q.screen, target: &q.target, state: &q.state };
        s.put_shot(id, q.by, place, q.source_hash, &bytes)
    });
    Ok(Json(shot.await?))
}

#[derive(Deserialize)]
struct ImageQuery {
    size: Option<String>,
}

async fn shot_image(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<ImageQuery>,
) -> ApiResult<Response> {
    let size = if query.size.as_deref() == Some("thumb") { ImageSize::Thumb } else { ImageSize::Full };
    let (bytes, mime) = state
        .run(move |s| {
            let (path, mime) = s.shot_file(&id, size)?;
            Ok((std::fs::read(path)?, mime))
        })
        .await?;
    let headers = [
        (header::CONTENT_TYPE, mime),
        // The interface adds `?v=<hash>`, so a replaced image gets a new address.
        (header::CACHE_CONTROL, "private, max-age=31536000, immutable"),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
    ];
    Ok((headers, bytes).into_response())
}

/// `screen`, `group`, `target` and `state` can each be there more than once.
async fn download_shots(
    State(state): State<AppState>,
    Path(project): Path<String>,
    Query(query): Query<Vec<(String, String)>>,
) -> ApiResult<Response> {
    let mut filter = ShotFilter::default();
    let mut size = ImageSize::Full;
    for (name, value) in query {
        match (name.as_str(), value.as_str()) {
            ("screen", _) => filter.screens.push(value),
            ("group", _) => filter.groups.push(value),
            ("target", _) => filter.targets.push(value),
            ("state", _) => filter.states.push(value),
            ("size", "full") => size = ImageSize::Full,
            ("size", "thumb") => size = ImageSize::Thumb,
            // A typing mistake must not lead to every screenshot.
            _ => {
                return Err(ApiError(
                    StatusCode::BAD_REQUEST,
                    format!("`{name}={value}` is not something to choose by"),
                ));
            }
        }
    }
    let (project, file) = state.run(move |s| s.shots_file(&project, &filter, size)).await?;
    send_file(file, "application/x-tar", &project.slug, "-screenshots.tar")
}

async fn sync(
    State(state): State<AppState>,
    Path(project): Path<String>,
    Body(input): Body<SyncInput>,
) -> ApiResult<Json<SyncReport>> {
    if input.dry_run {
        return Ok(Json(state.run(move |s| s.sync(&project, &input)).await?));
    }
    Ok(Json(change(&state, project, Actor::Agent, move |s, id| s.sync(id, &input)).await?))
}

async fn export(State(state): State<AppState>, Path(project): Path<String>) -> ApiResult<Json<SyncInput>> {
    Ok(Json(state.run(move |s| s.export(&project)).await?))
}

/// Sent piece by piece, because the screenshots of a large app may not fit in memory.
async fn export_file(State(state): State<AppState>, Path(project): Path<String>) -> ApiResult<Response> {
    let (project, file) = state.run(move |s| s.export_file(&project)).await?;
    send_file(file, "application/octet-stream", &project.slug, ".screenmapper")
}

fn send_file(file: std::fs::File, kind: &str, slug: &str, ending: &str) -> ApiResult<Response> {
    let size = file.metadata().map_err(Error::from)?.len();
    // A slug can have letters of any language, which a header cannot.
    let name = links::encode(slug);
    let headers = [
        (header::CONTENT_TYPE, kind.to_string()),
        (header::CONTENT_LENGTH, size.to_string()),
        (header::CONTENT_DISPOSITION, format!("attachment; filename*=UTF-8''{name}{ending}")),
        (header::CACHE_CONTROL, "no-store".into()),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff".into()),
    ];
    let body = ReaderStream::with_capacity(tokio::fs::File::from_std(file), 64 * 1024);
    Ok((headers, RawBody::from_stream(body)).into_response())
}

async fn import_project(State(state): State<AppState>, body: RawBody) -> ApiResult<(StatusCode, Json<Project>)> {
    let incoming = state.run(Store::incoming_file).await?;
    let mut file = tokio::fs::File::from_std(incoming.reopen().map_err(Error::from)?);
    let mut pieces = body.into_data_stream();
    let mut size = 0;
    while let Some(piece) = pieces.next().await {
        let piece =
            piece.map_err(|_| ApiError(StatusCode::BAD_REQUEST, "The file did not arrive completely".into()))?;
        size += piece.len() as u64;
        if size > MAX_PROJECT_BYTES {
            return Err(ApiError(StatusCode::PAYLOAD_TOO_LARGE, "This file is too large".into()));
        }
        file.write_all(&piece).await.map_err(Error::from)?;
    }
    file.flush().await.map_err(Error::from)?;
    drop(file);
    let project = state.run(move |s| s.import_file(&incoming)).await?;
    state.changed(project.id.clone(), Actor::User);
    Ok((StatusCode::CREATED, Json(project)))
}

async fn list_changes(State(state): State<AppState>, Path(project): Path<String>) -> ApiResult<Json<Vec<Change>>> {
    Ok(Json(state.run(move |s| s.changes(&project)).await?))
}

macro_rules! travel {
    ($handler:ident) => {
        async fn $handler(
            State(state): State<AppState>,
            Path(project): Path<String>,
            Body(input): Body<UndoInput>,
        ) -> ApiResult<Json<Change>> {
            let work = move |s: &Store, id: &str| s.$handler(id, input.change_id.as_deref());
            Ok(Json(change(&state, project, Actor::User, work).await?))
        }
    };
}
travel!(undo);
travel!(redo);
