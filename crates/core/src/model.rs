//! The data model. These types are the contract for the HTTP API, the MCP tools and the UI.
//! TypeScript versions are generated into `ui/src/api/generated` by `cargo test -p screenmapper-core`.

use std::collections::BTreeMap;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

macro_rules! string_enum {
    ($(#[$m:meta])* $name:ident { $($(#[$vm:meta])* $variant:ident = $text:literal),+ $(,)? }) => {
        $(#[$m])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Hash, Serialize, Deserialize, JsonSchema, TS)]
        #[ts(export)]
        #[serde(rename_all = "snake_case")]
        pub enum $name { $($(#[$vm])* $variant),+ }
        impl $name {
            pub fn as_str(self) -> &'static str { match self { $(Self::$variant => $text),+ } }
            pub fn parse(s: &str) -> Self { match s { $($text => Self::$variant,)+ _ => Self::default() } }
        }
    };
}

string_enum!(Platform { Ios = "ios", Android = "android", Web = "web", #[default] Other = "other" });
string_enum!(FormFactor { #[default] Phone = "phone", Foldable = "foldable", Tablet = "tablet", Desktop = "desktop", Watch = "watch", Other = "other" });
string_enum!(ScreenKind {
    #[default] Screen = "screen",
    Modal = "modal",
    Sheet = "sheet",
    /// A root reached from the app's tab bar or drawer.
    Tab = "tab",
    /// Something outside the app, such as a web page or system settings.
    External = "external",
});
string_enum!(
    /// Whether the simplified flow shows a screen.
    ScreenLevel {
    /// Decided by kind and parent: a sheet or modal inside a screen is a detail,
    /// unless a main screen lives inside it.
    #[default] Auto = "auto",
    Main = "main",
    Detail = "detail",
});
string_enum!(ConnectionKind {
    #[default] Push = "push",
    Modal = "modal",
    /// Switching tabs. Shown as a badge, not an arrow, unless the user asks.
    Tab = "tab",
    /// Replaces the current screen, for example after sign in.
    Replace = "replace",
    /// Going back or closing. Hidden on the canvas by default.
    Back = "back",
    DeepLink = "deep_link",
    External = "external",
});
string_enum!(
    /// `removed` means a sync no longer listed it. It stays until a person deletes or restores it.
    Lifecycle { #[default] Active = "active", Removed = "removed" });
string_enum!(
    /// Who made a change. Syncs never overwrite fields a user edited.
    Actor { User = "user", #[default] Agent = "agent" });

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    /// Unique, URL-safe name. The API and MCP tools accept it anywhere an id is accepted.
    pub slug: String,
    pub name: String,
    pub description: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    #[serde(flatten)]
    pub project: Project,
    pub screen_count: u32,
    pub connection_count: u32,
    pub target_count: u32,
    /// Up to four screenshot ids for the project card.
    pub cover_shot_ids: Vec<String>,
}

/// A device or platform the same flow runs on.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    pub id: String,
    pub key: String,
    pub name: String,
    pub platform: Platform,
    pub form_factor: FormFactor,
    /// Logical size in points. Only its aspect ratio matters, for placeholders.
    pub width: u32,
    pub height: u32,
    pub position: i64,
    /// Fields a person edited, which a sync leaves alone.
    #[serde(default)]
    pub locked_fields: Vec<String>,
}

/// A coding agent that has been here.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Agent {
    /// What it calls itself in the protocol, such as `claude-code`.
    pub name: String,
    /// The name for people.
    pub title: String,
    pub version: String,
    pub connected_at: String,
    /// When it last connected or used a tool.
    pub last_seen_at: String,
}

/// A feature area, such as Onboarding or Settings.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Group {
    pub id: String,
    pub key: String,
    pub name: String,
    /// One of: slate, blue, violet, pink, red, orange, amber, green, teal, cyan.
    pub color: String,
    pub position: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Screen {
    pub id: String,
    /// Stable identifier chosen by the agent, such as `settings.profile`.
    pub key: String,
    pub title: String,
    pub description: String,
    pub kind: ScreenKind,
    pub group_id: Option<String>,
    /// Position in the site map. Not the same as a connection.
    pub parent_id: Option<String>,
    pub route: String,
    pub is_entry: bool,
    pub source_files: Vec<String>,
    /// Fingerprint of the source files, reported by the agent. Used to spot outdated screenshots.
    pub source_hash: Option<String>,
    /// Written by people. Agents can read it but a sync never changes it.
    pub notes: String,
    /// Set when a person placed the screen. Null means automatic layout decides.
    pub x: Option<f64>,
    pub y: Option<f64>,
    #[serde(default)]
    pub level: ScreenLevel,
    /// The same as `x` and `y`, for the simplified flow, which has its own arrangement.
    #[serde(default)]
    pub simple_x: Option<f64>,
    #[serde(default)]
    pub simple_y: Option<f64>,
    /// What happens inside the screen, in the order people meet it. Reported by the agent.
    /// Screenshots can have states that are not listed here.
    #[serde(default)]
    pub states: Vec<ScreenState>,
    /// Targets this screen does not exist on.
    pub hidden_target_ids: Vec<String>,
    /// Fields a person edited, which a sync leaves alone.
    pub locked_fields: Vec<String>,
    pub lifecycle: Lifecycle,
    /// `user` when a person created or restored it. A sync does not flag those as removed.
    #[serde(default)]
    pub created_by: Actor,
    pub updated_at: String,
}

/// Something that happens inside a screen without leaving it: a step of a tour, a tip, a small sheet, an error.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScreenState {
    /// Lowercase letters, digits and hyphens, such as `loans`. Screenshots are uploaded with it as `state`.
    /// `default` is how the screen first looks. It always exists; list it only to give it a title.
    pub key: String,
    /// What people read, such as `Loans`. Made from the key if left out.
    #[serde(default)]
    pub title: String,
    /// What the person does to get there, such as "Tap Next".
    #[serde(default)]
    pub trigger: String,
}

/// One screenshot: a screen, on a target, in a state.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Shot {
    pub id: String,
    pub screen_id: String,
    pub target_id: String,
    /// `default`, or a variant such as `empty`, `error`, `loading`.
    pub state: String,
    pub width: u32,
    pub height: u32,
    /// Content hash. Append as `?v=` to image URLs so they can be cached forever.
    pub hash: String,
    pub source_hash: Option<String>,
    /// True when the screen's source changed after this was captured.
    pub stale: bool,
    pub captured_at: String,
}

/// Tappable area on a screenshot, in fractions of its size (0 to 1).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
pub struct Hotspot {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Connection {
    pub id: String,
    pub from_id: String,
    pub to_id: String,
    /// What the person does, such as "Tap Sign in".
    pub trigger: String,
    pub kind: ConnectionKind,
    /// Where to tap, by target id: the same button sits in another place on a tablet.
    #[serde(default)]
    pub hotspots: BTreeMap<String, Hotspot>,
    /// Targets it applies to. Empty means all.
    pub target_ids: Vec<String>,
    /// True when a person created, edited or restored it. A sync leaves it alone.
    pub locked: bool,
    pub lifecycle: Lifecycle,
    /// How a sync recognises it, even after a person rewrites the trigger.
    #[serde(default)]
    pub sync_key: String,
}

/// Everything needed to draw a project.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ProjectMap {
    pub project: Project,
    pub targets: Vec<Target>,
    pub groups: Vec<Group>,
    pub screens: Vec<Screen>,
    pub connections: Vec<Connection>,
    pub shots: Vec<Shot>,
}

// ---- Inputs from people (HTTP API). Missing fields are left unchanged. ----

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", default)]
pub struct ProjectInput {
    pub name: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", default)]
pub struct TargetInput {
    pub key: Option<String>,
    pub name: Option<String>,
    pub platform: Option<Platform>,
    pub form_factor: Option<FormFactor>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub position: Option<i64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", default)]
pub struct GroupInput {
    pub key: Option<String>,
    pub name: Option<String>,
    pub color: Option<String>,
    pub position: Option<i64>,
}

/// For `groupId` and `parentId`, an empty string clears the value.
#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", default)]
pub struct ScreenInput {
    pub key: Option<String>,
    pub title: Option<String>,
    pub description: Option<String>,
    pub kind: Option<ScreenKind>,
    pub level: Option<ScreenLevel>,
    pub group_id: Option<String>,
    pub parent_id: Option<String>,
    pub route: Option<String>,
    pub is_entry: Option<bool>,
    pub notes: Option<String>,
    pub hidden_target_ids: Option<Vec<String>>,
    /// `active` restores a screen that a sync flagged as removed.
    pub lifecycle: Option<Lifecycle>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", default)]
pub struct ConnectionInput {
    pub from_id: Option<String>,
    pub to_id: Option<String>,
    pub trigger: Option<String>,
    pub kind: Option<ConnectionKind>,
    /// By target id. Targets left out stay unchanged; null clears one.
    pub hotspots: Option<BTreeMap<String, Option<Hotspot>>>,
    pub target_ids: Option<Vec<String>>,
    pub lifecycle: Option<Lifecycle>,
}

/// Null coordinates hand the screen back to automatic layout.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ScreenPosition {
    pub screen_id: String,
    pub x: Option<f64>,
    pub y: Option<f64>,
    /// True for its place in the simplified flow.
    #[serde(default)]
    pub simplified: bool,
}

// ---- Sync: what an agent sends. Refers to things by key, never by id. ----

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SyncTarget {
    /// Stable key, such as `iphone` or `android-tablet`.
    pub key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub platform: Option<Platform>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub form_factor: Option<FormFactor>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SyncGroup {
    pub key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// One of: slate, blue, violet, pink, red, orange, amber, green, teal, cyan.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SyncScreen {
    /// Stable key, such as `settings.profile`. Keep it the same across syncs, even if the title changes.
    pub key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    /// What the screen is for, in one sentence.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<ScreenKind>,
    /// Whether the simplified flow shows it. Leave out unless the automatic choice is wrong: a sheet or
    /// modal with a parent is a detail, and everything else is a main screen.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub level: Option<ScreenLevel>,
    /// Key of the feature group. Unknown keys create a group.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
    /// Key of the parent screen in the site map.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    /// Route or view name in the code, such as `/settings/profile` or `ProfileView`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub route: Option<String>,
    /// True for the first screen people see.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_entry: Option<bool>,
    /// Paths relative to the app's repository.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_files: Option<Vec<String>>,
    /// Any fingerprint of the source files that changes when they do, such as `git hash-object` output.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_hash: Option<String>,
    /// What happens inside the screen without leaving it, in the order people meet it: steps of a tour, tips,
    /// small sheets, empty and error states. Use this instead of separate screens. Replaces the whole list.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub states: Option<Vec<ScreenState>>,
    /// Keys of targets this screen does not exist on.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hidden_on: Option<Vec<String>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SyncConnection {
    /// Key of the screen it starts on.
    pub from: String,
    /// Key of the screen it leads to.
    pub to: String,
    /// What the person does, such as "Tap Sign in". Together with from and to, it identifies the connection.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trigger: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<ConnectionKind>,
    /// Where to tap, by target key. Targets left out stay unchanged.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hotspots: Option<BTreeMap<String, Hotspot>>,
    /// Keys of the targets it applies to. Leave out for all.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub only_on: Option<Vec<String>>,
}

string_enum!(
    /// `full`: this is the whole app, so anything missing is flagged as removed.
    /// `partial`: only add and update what is listed.
    SyncMode { Full = "full", #[default] Partial = "partial" });

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct SyncInput {
    pub mode: SyncMode,
    /// Report what would change without saving.
    pub dry_run: bool,
    pub targets: Vec<SyncTarget>,
    pub groups: Vec<SyncGroup>,
    pub screens: Vec<SyncScreen>,
    pub connections: Vec<SyncConnection>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SyncReport {
    pub dry_run: bool,
    pub added: Vec<String>,
    pub updated: Vec<String>,
    pub removed: Vec<String>,
    pub restored: Vec<String>,
    /// What was left alone because a person edited or deleted it, such as `home: title` or `old-screen: deleted by a person`.
    pub kept_user_edits: Vec<String>,
    /// `screen/target` pairs with no default screenshot, and `screen/target/state` for listed states without one.
    pub missing_screenshots: Vec<String>,
    /// `screen/target/state` screenshots taken before the screen's source changed.
    pub stale_screenshots: Vec<String>,
    /// `screen/state` screenshots whose state is not in the screen's `states`, so their order is unknown.
    pub unlisted_states: Vec<String>,
}

string_enum!(ChangeKind {
    /// One edit, made in the interface or the API.
    #[default] Edit = "edit",
    /// An agent's sync, or screens it flagged as removed.
    Sync = "sync",
    /// Screenshots an agent uploaded in one go.
    Screenshots = "screenshots",
});
string_enum!(ItemKind { Project = "project", Target = "target", Group = "group", #[default] Screen = "screen", Connection = "connection", Shot = "shot" });
string_enum!(ChangeAction { Added = "added", #[default] Changed = "changed", Removed = "removed" });

/// One item that a change touched.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChangeEntry {
    pub item: ItemKind,
    pub id: String,
    /// What it was called at the time, since it may be gone now.
    pub name: String,
    /// `removed` covers both deleting something and a sync flagging it.
    pub action: ChangeAction,
    /// Names of the changed fields, such as `title` or `x`. Empty unless `changed`.
    pub fields: Vec<String>,
    /// Screens to point at on the map: the screen itself, both ends of a connection, or a screenshot's screen.
    pub screen_ids: Vec<String>,
}

/// A step in a project's history that can be undone.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    pub id: String,
    pub actor: Actor,
    pub kind: ChangeKind,
    pub at: String,
    pub undone: bool,
    pub entries: Vec<ChangeEntry>,
}

/// Which change to undo or redo. Without an id: the person's latest.
#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase", default)]
pub struct UndoInput {
    pub change_id: Option<String>,
}

/// Sent over `/api/events` after every change.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChangeEvent {
    pub project_id: String,
    pub actor: Actor,
}
