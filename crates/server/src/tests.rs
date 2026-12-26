use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use serde_json::{Value, json};
use tempfile::TempDir;
use tower::ServiceExt;

use crate::updates::Updates;
use crate::{AppState, Desktop, Store, router};

fn app(token: Option<&str>) -> (Router, TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let state = AppState::new(dir.path().into(), token.map(Into::into)).unwrap();
    (router(state), dir)
}

fn request(method: &str, path: &str, body: Value) -> Request<Body> {
    Request::builder()
        .method(method)
        .uri(path)
        .header(header::HOST, "127.0.0.1:4747")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::ACCEPT, "application/json, text/event-stream")
        .body(Body::from(body.to_string()))
        .unwrap()
}

async fn send(app: &Router, request: Request<Body>) -> (StatusCode, Value) {
    let response = app.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
}

async fn tool(app: &Router, name: &str, arguments: Value) -> (bool, String) {
    let call = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": { "name": name, "arguments": arguments } });
    let (status, body) = send(app, request("POST", "/mcp", call)).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let result = &body["result"];
    let failed = result["isError"].as_bool().unwrap_or(false);
    (failed, result["content"][0]["text"].as_str().unwrap_or_default().to_string())
}

#[tokio::test]
async fn an_agent_and_a_person_share_a_map() {
    let (app, _dir) = app(None);
    let (failed, project) = tool(&app, "create_project", json!({ "name": "Trailhead" })).await;
    assert!(!failed && project.contains("\"slug\":\"trailhead\""), "{project}");
    let map = json!({ "mode": "full", "screens": [{ "key": "home" }, { "key": "trail" }],
        "connections": [{ "from": "home", "to": "trail", "trigger": "Tap a trail" }] });
    let (failed, report) = tool(&app, "sync_map", json!({ "project": "trailhead", "map": map })).await;
    assert!(!failed && report.contains("home/iphone"), "{report}");

    let (_, stored) = send(&app, request("GET", "/api/projects/trailhead", Value::Null)).await;
    let id = stored["screens"][0]["id"].as_str().unwrap();
    let (status, edited) =
        send(&app, request("PATCH", &format!("/api/screens/{id}"), json!({ "title": "Explore" }))).await;
    assert_eq!((status, &edited["lockedFields"]), (StatusCode::OK, &json!(["title"])));

    let (status, _) = send(&app, request("POST", "/api/projects/trailhead/undo", json!({}))).await;
    assert_eq!(status, StatusCode::OK);
    let (status, body) = send(&app, request("POST", "/api/projects/trailhead/undo", json!({}))).await;
    assert_eq!((status, &body["error"]), (StatusCode::CONFLICT, &json!("There is nothing to undo")));
    let (_, changes) = send(&app, request("GET", "/api/projects/trailhead/changes", Value::Null)).await;
    assert_eq!((&changes[0]["undone"], &changes[1]["kind"]), (&json!(true), &json!("sync")));

    let (_, status) = tool(&app, "screenshot_status", json!({ "project": "trailhead" })).await;
    assert!(status.contains("http://127.0.0.1:4747/api/projects/trailhead/shots"), "{status}");
    let bad = json!({ "project": "trailhead", "map": { "screens": [{ "key": "x", "parent": "nope" }] } });
    let (failed, message) = tool(&app, "sync_map", bad).await;
    assert!(failed && message.contains("unknown parent `nope`"), "{message}");
}

#[tokio::test]
async fn errors_are_readable() {
    let (app, _dir) = app(None);
    let (status, body) = send(&app, request("GET", "/api/projects/nope", Value::Null)).await;
    assert_eq!((status, &body["error"]), (StatusCode::NOT_FOUND, &json!("Project `nope` was not found")));
    let (status, body) = send(&app, request("POST", "/api/projects", json!({}))).await;
    assert_eq!((status, &body["error"]), (StatusCode::BAD_REQUEST, &json!("A project name is required")));
    let (status, body) = send(&app, request("POST", "/api/projects", json!([]))).await;
    assert!(status.is_client_error() && body["error"].is_string());
    assert_eq!(send(&app, request("GET", "/api/nope", Value::Null)).await.0, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn other_websites_are_refused() {
    let (app, _dir) = app(None);
    let with = |name: header::HeaderName, value: &str, path: &str| {
        let mut r = request("GET", path, Value::Null);
        r.headers_mut().insert(name, value.parse().unwrap());
        r
    };
    for path in ["/api/projects", "/mcp"] {
        assert_eq!(send(&app, with(header::HOST, "evil.example", path)).await.0, StatusCode::FORBIDDEN);
        assert_eq!(send(&app, with(header::ORIGIN, "https://evil.example", path)).await.0, StatusCode::FORBIDDEN);
        assert_eq!(send(&app, with(header::ORIGIN, "null", path)).await.0, StatusCode::FORBIDDEN);
    }
    let own = with(header::ORIGIN, "http://localhost:4748", "/api/projects");
    assert_eq!(send(&app, own).await.0, StatusCode::OK);
}

#[tokio::test]
async fn a_token_protects_the_api_and_mcp() {
    let (app, _dir) = app(Some("secret"));
    for path in ["/api/projects", "/api/events", "/mcp"] {
        assert_eq!(send(&app, request("GET", path, Value::Null)).await.0, StatusCode::UNAUTHORIZED, "{path}");
    }
    let (status, body) = send(&app, request("GET", "/api/status", Value::Null)).await;
    assert_eq!((status, &body["authenticated"]), (StatusCode::OK, &json!(false)));

    let mut bearer = request("GET", "/api/projects", Value::Null);
    bearer.headers_mut().insert(header::AUTHORIZATION, "Bearer secret".parse().unwrap());
    assert_eq!(send(&app, bearer).await.0, StatusCode::OK);

    let wrong = request("POST", "/api/login", json!({ "token": "guess" }));
    assert_eq!(send(&app, wrong).await.0, StatusCode::UNAUTHORIZED);
    let login = app.clone().oneshot(request("POST", "/api/login", json!({ "token": "secret" }))).await.unwrap();
    let cookie = login.headers()[header::SET_COOKIE].to_str().unwrap().split(';').next().unwrap().to_string();
    assert!(!cookie.contains("secret"));
    let mut signed_in = request("GET", "/api/projects", Value::Null);
    signed_in.headers_mut().insert(header::COOKIE, cookie.parse().unwrap());
    assert_eq!(send(&app, signed_in).await.0, StatusCode::OK);
}

#[tokio::test]
async fn refuses_to_listen_publicly_without_a_token() {
    let dir = tempfile::tempdir().unwrap();
    let state = AppState::new(dir.path().into(), None).unwrap();
    let listener = tokio::net::TcpListener::bind("0.0.0.0:0").await.unwrap();
    assert!(crate::serve(listener, state).await.unwrap_err().to_string().contains("token is required"));
}

#[tokio::test]
async fn a_project_can_be_downloaded_and_imported() {
    let (app, _dir) = app(None);
    send(&app, request("POST", "/api/projects", json!({ "name": "Жизнь" }))).await;
    let slug = "%D0%B6%D0%B8%D0%B7%D0%BD%D1%8C";
    let download = request("GET", &format!("/api/projects/{slug}/file"), Value::Null);
    let response = app.clone().oneshot(download).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let name = response.headers()[header::CONTENT_DISPOSITION].to_str().unwrap();
    assert_eq!(name, format!("attachment; filename*=UTF-8''{slug}.screenmapper"));
    let file = axum::body::to_bytes(response.into_body(), usize::MAX).await.unwrap();

    let import = |body: Body| Request::post("/api/import").header(header::HOST, "127.0.0.1:4747").body(body).unwrap();
    let (status, project) = send(&app, import(Body::from(file.clone()))).await;
    assert_eq!((status, &project["slug"]), (StatusCode::CREATED, &json!("жизнь-2")));
    let (status, error) = send(&app, import(Body::from(file.slice(..file.len() / 2)))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{error}");
}

/// A person who picks a folder and answers the question.
#[derive(Clone, Default)]
struct Person {
    picks: Option<PathBuf>,
    refuses: bool,
    cannot_save: bool,
    seen: Arc<Mutex<Vec<String>>>,
}

impl Person {
    fn saw(&self, what: impl Into<String>) {
        self.seen.lock().unwrap().push(what.into());
    }
}

impl Desktop for Person {
    fn open_folder(&self, folder: &Path) -> Result<(), String> {
        self.saw(format!("opened {}", folder.display()));
        Ok(())
    }
    fn can_change_data_folder(&self) -> bool {
        true
    }
    fn pick_folder(&self) -> Option<PathBuf> {
        self.picks.clone()
    }
    fn confirm(&self, question: &str, details: &str, _yes: &str) -> bool {
        self.saw(format!("{question} {details}"));
        !self.refuses
    }
    fn remember_data_folder(&self, folder: &Path) -> Result<(), String> {
        self.saw(format!("remembered {}", folder.display()));
        if self.cannot_save { Err("no room".into()) } else { Ok(()) }
    }
    fn can_install_updates(&self) -> bool {
        true
    }
    fn install_update(&self, _manifest: &str, arrived: &dyn Fn(u8)) -> Result<(), String> {
        arrived(40);
        self.saw("installed");
        if self.cannot_save { Err("no room".into()) } else { Ok(()) }
    }
    fn restart(&self) {
        self.saw("restarted");
    }
}

fn desktop(person: &Person) -> (Router, TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let state = AppState::new(dir.path().into(), None).unwrap().with_desktop(person.clone());
    (router(state), dir)
}

#[tokio::test]
async fn only_the_desktop_app_opens_or_changes_the_data_folder() {
    let (program, dir) = app(None);
    let (_, settings) = send(&program, request("GET", "/api/settings", Value::Null)).await;
    assert_eq!(settings["dataFolder"], json!(dir.path().to_string_lossy()));
    assert_eq!((&settings["canOpenDataFolder"], &settings["canChangeDataFolder"]), (&json!(false), &json!(false)));
    let report = settings["links"]["reportProblem"].as_str().unwrap();
    let version = env!("CARGO_PKG_VERSION").replace('.', "%2E");
    assert!(report.contains(&format!("template=bug.yml&where={version}%2C%20program%20on%20")), "{report}");
    for path in ["/api/data-folder/open", "/api/data-folder/change"] {
        let (status, _) = send(&program, request("POST", path, Value::Null)).await;
        assert_eq!(status, StatusCode::CONFLICT);
    }

    let person = Person::default();
    let (app_window, dir) = desktop(&person);
    let (status, _) = send(&app_window, request("POST", "/api/data-folder/open", Value::Null)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(*person.seen.lock().unwrap(), [format!("opened {}", dir.path().display())]);

    let (locked, _dir) = app(Some("secret"));
    let (status, _) = send(&locked, request("GET", "/api/settings", Value::Null)).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn changing_the_data_folder_takes_everything_along() {
    let place = tempfile::tempdir().unwrap();
    let new = place.path().canonicalize().unwrap();
    let change = || request("POST", "/api/data-folder/change", Value::Null);
    let projects = || request("GET", "/api/projects", Value::Null);
    let data_folder = async |app: &Router| {
        send(app, request("GET", "/api/settings", Value::Null)).await.1["dataFolder"].as_str().unwrap().to_string()
    };

    // Cancelled in the first window, then in the second, then the choice cannot be saved.
    for person in [Person::default(), Person { picks: Some(new.clone()), refuses: true, ..Default::default() }] {
        let (app, dir) = desktop(&person);
        assert_eq!(send(&app, change()).await, (StatusCode::OK, json!({ "previous": null })));
        assert_eq!(data_folder(&app).await, dir.path().to_string_lossy());
        assert_eq!(std::fs::read_dir(&new).unwrap().count(), 0);
    }
    let elsewhere = tempfile::tempdir().unwrap();
    let person = Person { picks: Some(elsewhere.path().into()), cannot_save: true, ..Default::default() };
    let (app, dir) = desktop(&person);
    assert_eq!(send(&app, change()).await.0, StatusCode::CONFLICT);
    assert_eq!(data_folder(&app).await, dir.path().to_string_lossy());

    let person = Person { picks: Some(new.clone()), ..Default::default() };
    let (app, dir) = desktop(&person);
    send(&app, request("POST", "/api/projects", json!({ "name": "Trailhead" }))).await;
    let (_, before) = send(&app, projects()).await;
    let old = dir.path().to_string_lossy().into_owned();
    assert_eq!(send(&app, change()).await, (StatusCode::OK, json!({ "previous": old })));
    assert_eq!(person.seen.lock().unwrap().last().unwrap(), &format!("remembered {}", new.display()));
    assert_eq!(data_folder(&app).await, new.to_string_lossy());
    assert_eq!(send(&app, projects()).await.1, before);
    // An agent's tools use the new folder too, and the old one is no longer written to.
    let (failed, _) = tool(&app, "create_project", json!({ "name": "Second" })).await;
    assert!(!failed);
    let stored = |folder: &Path| Store::open(folder).unwrap().projects().unwrap().len();
    assert_eq!((stored(&new), stored(dir.path())), (2, 1));

    // Someone else picks the same folder: they are told what is in it, and use it as it is.
    let person = Person { picks: Some(new.clone()), ..Default::default() };
    let (app, _dir) = desktop(&person);
    assert_eq!(send(&app, change()).await.0, StatusCode::OK);
    assert!(person.seen.lock().unwrap()[0].contains("Trailhead, last changed 20"));
    assert_eq!(send(&app, projects()).await.1.as_array().unwrap().len(), 2);
}

/// Stands in for GitHub. Counts how often it is asked.
async fn releases(body: &'static str) -> (String, Arc<Mutex<u32>>) {
    let asked = Arc::new(Mutex::new(0));
    let count = asked.clone();
    let page = Router::new().route(
        "/latest.json",
        axum::routing::get(move || async move {
            *count.lock().unwrap() += 1;
            body
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = format!("http://{}/latest.json", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, page).await.unwrap() });
    (address, asked)
}

fn with_updates(manifest: Option<String>, person: Option<&Person>) -> (Router, TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let mut state = AppState::new(dir.path().into(), None).unwrap();
    state.updates = Arc::new(Updates::new(manifest));
    if let Some(person) = person {
        state = state.with_desktop(person.clone());
    }
    (router(state), dir)
}

#[tokio::test]
async fn new_versions_are_noticed_once_a_day() {
    let status = || request("GET", "/api/updates", Value::Null);
    let check = || request("POST", "/api/updates/check", Value::Null);
    let (address, asked) = releases(r#"{ "version": "99.1.0", "platforms": {} }"#).await;
    let (app, _dir) = with_updates(Some(address), None);
    let (_, first) = send(&app, status()).await;
    assert_eq!((&first["available"], &first["how"]), (&json!("99.1.0"), &json!("download")));
    send(&app, status()).await;
    assert_eq!(*asked.lock().unwrap(), 1);
    send(&app, check()).await;
    assert_eq!(*asked.lock().unwrap(), 2);
    // Only the desktop app installs.
    let (code, _) = send(&app, request("POST", "/api/updates/install", Value::Null)).await;
    assert_eq!(code, StatusCode::CONFLICT);

    // An older version is no news.
    let (address, asked) = releases(r#"{ "version": "0.0.1" }"#).await;
    let (app, _dir) = with_updates(Some(address), None);
    let (_, older) = send(&app, check()).await;
    assert_eq!((*asked.lock().unwrap(), &older["available"]), (1, &Value::Null));

    // A failure is only told to someone who asked.
    for body in ["<html>", r#"{ "version": "new" }"#] {
        let (address, _) = releases(body).await;
        let (app, _dir) = with_updates(Some(address), None);
        assert_eq!(send(&app, status()).await.0, StatusCode::OK);
        assert_eq!(send(&app, check()).await.0, StatusCode::BAD_GATEWAY);
    }
    let (app, _dir) = with_updates(None, None);
    assert_eq!(send(&app, status()).await.1["canCheck"], false);
    assert_eq!(send(&app, check()).await.0, StatusCode::BAD_GATEWAY);
}

#[tokio::test]
async fn the_desktop_app_installs_a_new_version_and_restarts_when_told() {
    let install = || request("POST", "/api/updates/install", Value::Null);
    let restart = || request("POST", "/api/updates/restart", Value::Null);
    let settled = async |app: &Router| {
        for _ in 0..100 {
            let (_, status) = send(app, request("GET", "/api/updates", Value::Null)).await;
            if status["stage"] != "downloading" {
                return status;
            }
            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        }
        panic!("it never ended");
    };
    let (address, _) = releases(r#"{ "version": "99.1.0" }"#).await;
    let person = Person::default();
    let (app, _dir) = with_updates(Some(address.clone()), Some(&person));
    // Nothing is known yet.
    assert_eq!(send(&app, install()).await.0, StatusCode::CONFLICT);
    assert_eq!(settled(&app).await["how"], "install");
    assert_eq!(send(&app, restart()).await.0, StatusCode::CONFLICT);
    assert_eq!(send(&app, install()).await.0, StatusCode::OK);
    assert_eq!(settled(&app).await["stage"], "ready");
    assert_eq!(*person.seen.lock().unwrap(), ["installed"]);
    assert_eq!(send(&app, restart()).await.0, StatusCode::NO_CONTENT);
    assert_eq!(*person.seen.lock().unwrap(), ["installed", "restarted"]);

    let person = Person { cannot_save: true, ..Default::default() };
    let (app, _dir) = with_updates(Some(address), Some(&person));
    settled(&app).await;
    send(&app, install()).await;
    let failed = settled(&app).await;
    assert_eq!((&failed["stage"], &failed["problem"]), (&json!("idle"), &json!("no room")));
    // It can be tried again.
    assert_eq!(send(&app, install()).await.0, StatusCode::OK);
}

#[tokio::test]
async fn agents_that_connect_are_listed() {
    let (app, _dir) = app(None);
    let from = |user_agent: &str, body: Value| {
        let mut request = request("POST", "/mcp", body);
        request.headers_mut().insert(header::USER_AGENT, user_agent.parse().unwrap());
        request
    };
    let agents = async || send(&app, request("GET", "/api/agents", Value::Null)).await.1;
    let call = json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": { "name": "list_projects" } });
    // The library would fill in its own name.
    send(&app, from("claude-code/2.1", call.clone())).await;
    assert_eq!(agents().await, json!([]));

    let hello = json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
        "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": { "name": "claude-code", "version": "2.1" } } });
    let (status, reply) = send(&app, from("claude-code/2.1", hello)).await;
    assert_eq!((status, &reply["result"]["serverInfo"]["name"]), (StatusCode::OK, &json!("screen-mapper")), "{reply}");
    let first = agents().await;
    assert_eq!((&first[0]["title"], &first[0]["version"]), (&json!("Claude Code"), &json!("2.1")));

    tokio::time::sleep(std::time::Duration::from_millis(3)).await;
    send(&app, from("claude-code/2.1", call)).await;
    let later = agents().await;
    assert_eq!(later.as_array().unwrap().len(), 1);
    assert_eq!(later[0]["connectedAt"], first[0]["connectedAt"]);
    assert_ne!(later[0]["lastSeenAt"], first[0]["lastSeenAt"]);
}

#[tokio::test]
async fn agents_can_download_screenshots() {
    let (app, _dir) = app(None);
    send(&app, request("POST", "/api/sample", Value::Null)).await;
    let (_, map) = send(&app, request("GET", "/api/projects/trailhead", Value::Null)).await;
    let shot = &map["shots"][0];
    let screen = map["screens"].as_array().unwrap().iter().find(|s| s["id"] == shot["screenId"]).unwrap();
    let ask = json!({ "project": "trailhead", "screens": [screen["key"]], "small": true });
    let (failed, reply) = tool(&app, "get_screenshots", ask).await;
    assert!(!failed, "{reply}");
    let reply: Value = serde_json::from_str(&reply).unwrap();
    assert_eq!(reply["screenshots"][0]["screen"], screen["key"]);

    // The address in the command gives the files in the list.
    let command = reply["download"].as_str().unwrap();
    let address = command.split('"').nth(1).unwrap().strip_prefix("http://127.0.0.1:4747").unwrap();
    let response = app.clone().oneshot(request("GET", address, Value::Null)).await.unwrap();
    assert_eq!(response.headers()[header::CONTENT_TYPE], "application/zip");
    let zip = axum::body::to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let file = reply["screenshots"][0]["file"].as_str().unwrap().as_bytes();
    assert!(zip.starts_with(b"PK") && zip.windows(file.len()).any(|part| part == file));

    let (status, _) = send(&app, request("GET", "/api/projects/trailhead/shots?screens=home", Value::Null)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let (failed, message) = tool(&app, "get_screenshots", json!({ "project": "trailhead", "screens": ["nope"] })).await;
    assert!(failed && message.contains("Screen `nope` was not found"), "{message}");
}
