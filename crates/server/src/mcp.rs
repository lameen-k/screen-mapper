//! MCP tools. Thin wrappers over `screenmapper-core`, like the HTTP API. Agents read `guide.md`.

use std::sync::Arc;

use axum::http::{header, request::Parts};
use rmcp::handler::server::{
    router::tool::ToolRouter,
    tool::{Extension, ToolCallContext},
    wrapper::Parameters,
};
use rmcp::model::{
    CallToolRequestParams, CallToolResponse, DiscoverResult, Implementation, InitializeRequestParams, InitializeResult,
    ServerCapabilities, ServerConfig,
};
use rmcp::service::RequestContext;
use rmcp::transport::streamable_http_server::session::local::LocalSessionManager;
use rmcp::transport::streamable_http_server::{StreamableHttpServerConfig, StreamableHttpService};
use rmcp::{ErrorData, RoleServer, ServerHandler, tool, tool_handler, tool_router};
use schemars::JsonSchema;
use screenmapper_core::model::*;
use screenmapper_core::{Error, ImageSize, ShotFilter, Store, Visitor};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{AppState, links};

const GUIDE: &str = include_str!("guide.md");

type ToolResult = Result<String, String>;

pub fn service(state: AppState) -> StreamableHttpService<Tools, LocalSessionManager> {
    // `auth::guard` already checked Host, Origin and the token.
    let mut config = StreamableHttpServerConfig::default().disable_allowed_hosts();
    // Every tool answers at once, so no sessions: agents survive a server restart.
    config.legacy_session_mode = false;
    config.json_response = true;
    StreamableHttpService::new(move || Ok(Tools::new(state.clone())), Arc::default(), config)
}

#[derive(Clone)]
pub struct Tools {
    state: AppState,
    tool_router: ToolRouter<Self>,
}

#[derive(Deserialize, JsonSchema)]
struct ProjectArgs {
    /// Project slug or id.
    project: String,
}

#[derive(Deserialize, JsonSchema)]
struct CreateArgs {
    /// The app's name.
    name: String,
    /// What the app does, in one sentence.
    description: Option<String>,
    /// Devices it runs on. Starts with an iPhone if left out.
    #[serde(default)]
    targets: Vec<SyncTarget>,
}

#[derive(Deserialize, JsonSchema)]
struct SyncArgs {
    /// Project slug or id.
    project: String,
    /// What you found in the app.
    map: SyncInput,
}

#[derive(Deserialize, JsonSchema)]
struct RemovedArgs {
    /// Project slug or id.
    project: String,
    /// Keys of screens that no longer exist in the app.
    screens: Vec<String>,
}

#[derive(Deserialize, JsonSchema)]
struct ScreenshotsArgs {
    /// Project slug or id.
    project: String,
    /// Keys of screens. Leave out `screens` and `groups` for the whole app.
    #[serde(default)]
    screens: Vec<String>,
    /// Keys or names of groups, for every screen in them.
    #[serde(default)]
    groups: Vec<String>,
    /// Keys of targets, such as `iphone`. All if left out.
    #[serde(default)]
    targets: Vec<String>,
    /// Keys of states. All if left out; `default` alone gives one image per screen and target.
    #[serde(default)]
    states: Vec<String>,
    /// Images at most 480 pixels wide, which are quicker to look through.
    #[serde(default)]
    small: bool,
}

fn text(value: &impl Serialize) -> ToolResult {
    serde_json::to_string(value).map_err(|e| e.to_string())
}

#[tool_router]
impl Tools {
    #[cfg(test)]
    pub fn list() -> Vec<rmcp::model::Tool> {
        Self::tool_router().list_all()
    }

    fn new(state: AppState) -> Self {
        Self { state, tool_router: Self::tool_router() }
    }

    async fn run<T: Send + 'static>(
        &self,
        work: impl FnOnce(&Store) -> Result<T, Error> + Send + 'static,
    ) -> Result<T, String> {
        self.state.run(work).await.map_err(|e| e.to_string())
    }

    /// Keeps who was here, for the list of agents. If that fails, the agent can still work.
    async fn seen(&self, client: Option<Implementation>, context: &RequestContext<RoleServer>, connected: bool) {
        let user_agent = context.extensions.get::<Parts>().and_then(|p| p.headers.get(header::USER_AGENT));
        let mut visitor = Visitor {
            user_agent: user_agent.and_then(|v| v.to_str().ok()).unwrap_or_default().into(),
            ..Default::default()
        };
        if let Some(client) = client {
            visitor = Visitor { name: Some(client.name), title: client.title, version: client.version, ..visitor };
        }
        if let Err(e) = self.state.run(move |s| s.agent_seen(&visitor, connected)).await {
            tracing::warn!("Could not remember an agent: {e}");
        }
    }

    #[tool(
        description = "How to map an app well: keys, groups, connections and uploading screenshots. Read this before your first sync.",
        annotations(read_only_hint = true)
    )]
    async fn get_guide(&self) -> String {
        GUIDE.into()
    }

    #[tool(description = "List the apps in Screen Mapper.", annotations(read_only_hint = true))]
    async fn list_projects(&self) -> ToolResult {
        text(&self.run(Store::projects).await?)
    }

    #[tool(description = "Create a project for an app. Check list_projects first.")]
    async fn create_project(&self, Parameters(args): Parameters<CreateArgs>) -> ToolResult {
        let input = ProjectInput { name: Some(args.name), description: args.description };
        let project = self.run(move |s| s.create_project(&input, args.targets)).await?;
        self.state.changed(project.id.clone(), Actor::Agent);
        text(&project)
    }

    #[tool(
        description = "Get an app's current map, in the same format sync_map accepts, plus notes people wrote on screens and screens flagged as removed.",
        annotations(read_only_hint = true)
    )]
    async fn get_map(&self, Parameters(args): Parameters<ProjectArgs>) -> ToolResult {
        let (map, export) = self.run(move |s| Ok((s.map(&args.project)?, s.export(&args.project)?))).await?;
        let notes: serde_json::Map<_, _> = map
            .screens
            .iter()
            .filter(|s| !s.notes.is_empty())
            .map(|s| (s.key.clone(), s.notes.clone().into()))
            .collect();
        let removed: Vec<_> =
            map.screens.iter().filter(|s| s.lifecycle == Lifecycle::Removed).map(|s| &s.key).collect();
        text(&json!({ "project": map.project, "map": export, "notes": notes, "flaggedAsRemoved": removed }))
    }

    #[tool(
        description = "Add or update screens, connections, groups and targets, matched by key. Tours, tips and small sheets inside a screen are its `states`, not screens. mode `full` means this is the whole app and flags anything missing as removed; `partial` (the default) only adds and updates. Nothing is saved if there is a problem. People's edits are kept. Returns what changed and which screenshots are missing or outdated."
    )]
    async fn sync_map(&self, Parameters(args): Parameters<SyncArgs>) -> ToolResult {
        let saved = !args.map.dry_run;
        let (id, report) = self
            .run(move |s| {
                let id = s.project_id(&args.project)?;
                let report = s.sync(&id, &args.map)?;
                Ok((id, report))
            })
            .await?;
        if saved {
            self.state.changed(id, Actor::Agent);
        }
        text(&report)
    }

    #[tool(
        description = "Flag screens you deleted from the app, without a full sync. They stay on the map until a person deletes them. Screens a person added are skipped. Returns the keys that were flagged."
    )]
    async fn mark_removed(&self, Parameters(args): Parameters<RemovedArgs>) -> ToolResult {
        let (id, flagged) = self
            .run(move |s| {
                let id = s.project_id(&args.project)?;
                let flagged = s.mark_removed(&id, &args.screens)?;
                Ok((id, flagged))
            })
            .await?;
        self.state.changed(id, Actor::Agent);
        text(&flagged)
    }

    #[tool(
        description = "List missing and outdated screenshots, and states whose order is unknown because the screen does not list them, with the command that uploads a screenshot.",
        annotations(read_only_hint = true)
    )]
    async fn screenshot_status(
        &self,
        Parameters(args): Parameters<ProjectArgs>,
        Extension(parts): Extension<Parts>,
    ) -> ToolResult {
        let (slug, report) =
            self.run(move |s| Ok((s.map(&args.project)?.project.slug, s.screenshot_status(&args.project)?))).await?;
        let (auth, address) = self.shots_address(&parts, &slug);
        text(&json!({
            "missing": report.missing_screenshots,
            "stale": report.stale_screenshots,
            "unlistedStates": report.unlisted_states,
            "upload": format!(
                "curl -sf -X PUT{auth} --data-binary @FILE \"{address}?screen=SCREEN&target=TARGET&state=default\""
            ),
        }))
    }

    #[tool(
        description = "Get screenshots that are on the map, to look at screens or to use the images: one screen, some, a whole group or all. Lists them and gives one command that downloads exactly these.",
        annotations(read_only_hint = true)
    )]
    async fn get_screenshots(
        &self,
        Parameters(args): Parameters<ScreenshotsArgs>,
        Extension(parts): Extension<Parts>,
    ) -> ToolResult {
        let filter =
            ShotFilter { screens: args.screens, groups: args.groups, targets: args.targets, states: args.states };
        let size = if args.small { ImageSize::Thumb } else { ImageSize::Full };
        let mut query: Vec<String> = [
            ("screen", &filter.screens),
            ("group", &filter.groups),
            ("target", &filter.targets),
            ("state", &filter.states),
        ]
        .into_iter()
        .flat_map(|(name, values)| values.iter().map(move |value| format!("{name}={}", links::encode(value))))
        .collect();
        if args.small {
            query.push("size=thumb".into());
        }
        let (project, shots) = self.run(move |s| s.find_shots(&args.project, &filter, size)).await?;
        if shots.is_empty() {
            return text(
                &json!({ "screenshots": shots, "note": "No screenshots match. screenshot_status lists the missing ones." }),
            );
        }
        let (auth, address) = self.shots_address(&parts, &project.slug);
        let query = if query.is_empty() { String::new() } else { format!("?{}", query.join("&")) };
        text(&json!({
            "screenshots": shots,
            "download": format!(
                "curl -sSf{auth} -o screenshots.tar \"{address}{query}\" && tar -xf screenshots.tar"
            ),
        }))
    }

    /// Where the agent reaches the screenshots of a project, and the option for curl if a token is needed.
    fn shots_address(&self, parts: &Parts, slug: &str) -> (&'static str, String) {
        let header = |name| parts.headers.get(name).and_then(|h: &axum::http::HeaderValue| h.to_str().ok());
        let host = header(header::HOST.as_str()).unwrap_or("127.0.0.1:4747");
        let scheme = header("x-forwarded-proto").unwrap_or("http");
        let auth = if self.state.token.is_some() { " -H \"Authorization: Bearer $SCREEN_MAPPER_TOKEN\"" } else { "" };
        (auth, format!("{scheme}://{host}/api/projects/{}/shots", links::encode(slug)))
    }
}

#[tool_handler(router = self.tool_router)]
impl ServerHandler for Tools {
    async fn initialize(
        &self,
        request: InitializeRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<InitializeResult, ErrorData> {
        self.seen(Some(request.client_info.clone()), &context, true).await;
        context.peer.set_peer_info(request.clone());
        self.negotiate_initialize(&request)
    }

    /// How agents connect in newer versions of the protocol, which have no `initialize`.
    async fn discover(&self, context: RequestContext<RoleServer>) -> Result<DiscoverResult, ErrorData> {
        self.seen(context.meta.client_info(), &context, true).await;
        Ok(DiscoverResult::from_server_info(self.supported_protocol_versions().into_owned(), self.get_info()))
    }

    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, ErrorData> {
        // Not `context.client_info()`, which makes up a name when the agent gave none.
        self.seen(context.meta.client_info(), &context, false).await;
        self.tool_router.call(ToolCallContext::new(self, request, context)).await
    }

    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(Implementation::new("screen-mapper", env!("CARGO_PKG_VERSION")))
            .with_instructions(
                "Screen Mapper maps a mobile app: its screens as screenshots and the navigation between them. \
                 Use it when asked to map an app or show its flow, and after you add, remove or change screens \
                 or navigation in an app that has a project here. Call get_guide before your first sync.",
            )
    }
}
