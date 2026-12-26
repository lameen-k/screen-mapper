//! SQLite storage. Each item is a JSON document next to the columns we look things up by,
//! so adding an optional field to the model needs no migration (give it `#[serde(default)]`).

use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use rusqlite::{Connection as Db, OptionalExtension, params};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::error::{Error, Result, invalid};
use crate::history;
use crate::images::{self, ImageSize, Prepared};
use crate::model::*;
use crate::sample;
use crate::sync::{self, Deleted};

/// Append only. Each entry runs once, in order.
pub(crate) const MIGRATIONS: &[&str] = &[
    "
    CREATE TABLE projects (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, updated_at TEXT NOT NULL, data TEXT NOT NULL
    );
    CREATE TABLE items (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        data TEXT NOT NULL
    );
    CREATE INDEX items_by_project ON items(project_id, kind);
    CREATE TABLE deleted_items (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        key TEXT NOT NULL,
        PRIMARY KEY (project_id, kind, key)
    );
",
    "
    CREATE TABLE changes (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        undone INTEGER NOT NULL DEFAULT 0,
        data TEXT NOT NULL
    );
    CREATE INDEX changes_by_project ON changes(project_id, id);
    CREATE TABLE change_items (
        change_id TEXT NOT NULL REFERENCES changes(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        item_id TEXT NOT NULL,
        before TEXT,
        after TEXT,
        PRIMARY KEY (change_id, kind, item_id)
    );
    CREATE INDEX change_items_by_item ON change_items(item_id);
",
    "CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    "
    CREATE TABLE agents (
        name TEXT PRIMARY KEY, title TEXT NOT NULL, version TEXT NOT NULL, user_agent TEXT NOT NULL,
        connected_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
    );
",
];

pub(crate) const DATABASE: &str = "screen-mapper.db";
pub(crate) const IMAGES: &str = "images";

pub(crate) const TARGET: &str = "target";
pub(crate) const GROUP: &str = "group";
pub(crate) const SCREEN: &str = "screen";
pub(crate) const CONNECTION: &str = "connection";
pub(crate) const SHOT: &str = "shot";
const PERSON: (Actor, ChangeKind) = (Actor::User, ChangeKind::Edit);
const SYNC: (Actor, ChangeKind) = (Actor::Agent, ChangeKind::Sync);

pub struct Store {
    db: Mutex<Db>,
    folder: PathBuf,
    images: PathBuf,
}

/// Where a screenshot belongs. `screen` and `target` accept a key or an id.
#[derive(Clone, Copy)]
pub struct ShotPlace<'a> {
    pub screen: &'a str,
    pub target: &'a str,
    /// Empty means `default`.
    pub state: &'a str,
}

/// `SCREEN_MAPPER_DATA`, or the usual place for app data on this system.
pub fn default_data_dir() -> PathBuf {
    let var = |name: &str| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
    if let Some(dir) = var("SCREEN_MAPPER_DATA") {
        return dir;
    }
    let home = var("HOME").or_else(|| var("USERPROFILE")).unwrap_or_else(|| PathBuf::from("."));
    let base = if cfg!(target_os = "macos") {
        home.join("Library/Application Support")
    } else if cfg!(windows) {
        var("APPDATA").unwrap_or(home)
    } else {
        var("XDG_DATA_HOME").unwrap_or_else(|| home.join(".local/share"))
    };
    base.join("screen-mapper")
}

pub(crate) fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

pub(crate) fn slugify(text: &str) -> String {
    let mut slug = String::new();
    for c in text.to_lowercase().chars() {
        if c.is_alphanumeric() {
            slug.push(c);
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    slug.trim_end_matches('-').to_string()
}

/// `base`, or `base-2`, `base-3` and so on.
fn unique(base: &str, fallback: &str, taken: impl Fn(&str) -> bool) -> String {
    let base = if base.is_empty() { fallback } else { base };
    let mut candidate = base.to_string();
    let mut n = 2;
    while taken(&candidate) {
        candidate = format!("{base}-{n}");
        n += 1;
    }
    candidate
}

fn required(value: &Option<String>, what: &str) -> Result<String> {
    match value.as_deref().map(str::trim) {
        Some(v) if !v.is_empty() => Ok(v.to_string()),
        _ => invalid(format!("{what} is required")),
    }
}

fn not_blank(value: &Option<String>, what: &str) -> Result<()> {
    if value.is_some() { required(value, what).map(drop) } else { Ok(()) }
}

pub(crate) fn save<T: Serialize>(db: &Db, project_id: &str, kind: &str, id: &str, item: &T) -> Result<()> {
    db.prepare_cached(
        "INSERT INTO items (id, project_id, kind, data) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data",
    )?
    .execute(params![id, project_id, kind, serde_json::to_string(item)?])?;
    Ok(())
}

fn load<T: DeserializeOwned>(db: &Db, project_id: &str, kind: &str) -> Result<Vec<T>> {
    let mut query = db.prepare_cached("SELECT data FROM items WHERE project_id = ?1 AND kind = ?2 ORDER BY id")?;
    let rows = query.query_map(params![project_id, kind], |row| row.get::<_, String>(0))?;
    rows.map(|row| Ok(serde_json::from_str(&row?)?)).collect()
}

fn remove(db: &Db, id: &str) -> Result<()> {
    db.execute("DELETE FROM items WHERE id = ?1", [id])?;
    Ok(())
}

pub(crate) fn save_project(db: &Db, project: &Project) -> Result<()> {
    db.execute(
        "INSERT INTO projects (id, slug, updated_at, data) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at, data = excluded.data",
        params![project.id, project.slug, project.updated_at, serde_json::to_string(project)?],
    )?;
    Ok(())
}

fn load_project(db: &Db, id_or_slug: &str) -> Result<Project> {
    let data: Option<String> =
        db.query_row("SELECT data FROM projects WHERE id = ?1 OR slug = ?1", [id_or_slug], |r| r.get(0)).optional()?;
    match data {
        Some(data) => Ok(serde_json::from_str(&data)?),
        None => Err(Error::NotFound(format!("Project `{id_or_slug}`"))),
    }
}

pub(crate) fn load_map(db: &Db, id_or_slug: &str) -> Result<ProjectMap> {
    let project = load_project(db, id_or_slug)?;
    let id = project.id.clone();
    let mut map = ProjectMap {
        project,
        targets: load(db, &id, TARGET)?,
        groups: load(db, &id, GROUP)?,
        screens: load(db, &id, SCREEN)?,
        connections: load(db, &id, CONNECTION)?,
        shots: load(db, &id, SHOT)?,
    };
    map.targets.sort_by_key(|t| t.position);
    map.groups.sort_by_key(|g| g.position);
    let screens: HashMap<&str, &Screen> = map.screens.iter().map(|s| (s.id.as_str(), s)).collect();
    for shot in &mut map.shots {
        shot.stale = screens.get(shot.screen_id.as_str()).is_some_and(|s| sync::is_stale(shot, s));
    }
    Ok(map)
}

pub(crate) fn save_map(db: &Db, map: &ProjectMap) -> Result<()> {
    let project = &map.project.id;
    for t in &map.targets {
        save(db, project, TARGET, &t.id, t)?;
    }
    for g in &map.groups {
        save(db, project, GROUP, &g.id, g)?;
    }
    for s in &map.screens {
        save(db, project, SCREEN, &s.id, s)?;
    }
    for c in &map.connections {
        save(db, project, CONNECTION, &c.id, c)?;
    }
    Ok(())
}

pub(crate) fn free_slug(db: &Db, name: &str) -> Result<String> {
    let mut query = db.prepare("SELECT slug FROM projects")?;
    let taken: HashSet<String> = query.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
    Ok(unique(&slugify(name), "project", |s| taken.contains(s)))
}

/// Saves a new project that starts with this map.
fn add_project(db: &Db, name: String, description: String, input: &SyncInput) -> Result<ProjectMap> {
    let slug = free_slug(db, &name)?;
    let time = now();
    let mut map = ProjectMap {
        project: Project {
            id: sync::new_id(),
            slug,
            name,
            description,
            created_at: time.clone(),
            updated_at: time.clone(),
        },
        targets: vec![],
        groups: vec![],
        screens: vec![],
        connections: vec![],
        shots: vec![],
    };
    sync::apply(&mut map, input, &Deleted::default(), &time)?;
    save_project(db, &map.project)?;
    save_map(db, &map)?;
    Ok(map)
}

fn load_deleted(db: &Db, project_id: &str) -> Result<Deleted> {
    let keys = |kind: &str| -> Result<HashSet<String>> {
        let mut query = db.prepare("SELECT key FROM deleted_items WHERE project_id = ?1 AND kind = ?2")?;
        let rows = query.query_map([project_id, kind], |r| r.get(0))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    };
    Ok(Deleted { targets: keys(TARGET)?, groups: keys(GROUP)?, screens: keys(SCREEN)?, connections: keys(CONNECTION)? })
}

fn remember_deleted(db: &Db, project_id: &str, kind: &str, key: &str) -> Result<()> {
    db.execute("INSERT OR IGNORE INTO deleted_items VALUES (?1, ?2, ?3)", [project_id, kind, key])?;
    Ok(())
}

fn forget_deleted(db: &Db, project_id: &str, kind: &str, key: &str) -> Result<()> {
    db.execute("DELETE FROM deleted_items WHERE project_id = ?1 AND kind = ?2 AND key = ?3", [project_id, kind, key])?;
    Ok(())
}

fn find<'a, T>(items: &'a mut [T], what: &str, id: &str, matches: impl Fn(&T) -> bool) -> Result<&'a mut T> {
    items.iter_mut().find(|i| matches(i)).ok_or_else(|| Error::NotFound(format!("{what} `{id}`")))
}

fn known_targets(map: &ProjectMap, ids: &Option<Vec<String>>) -> Result<()> {
    match ids.iter().flatten().find(|id| !map.targets.iter().any(|t| t.id == **id)) {
        Some(id) => Err(Error::NotFound(format!("Target `{id}`"))),
        None => Ok(()),
    }
}

/// A copy of the database as it was before a new version changes its format. Screenshots do not change.
fn keep_backup(db: &Db, dir: &Path) -> Result<()> {
    let folder = dir.join("backups");
    std::fs::create_dir_all(&folder)?;
    let file = folder.join(format!("before-format-{}.db", MIGRATIONS.len()));
    if file.exists() {
        return Ok(());
    }
    // Under another name until it is complete.
    let draft = file.with_extension("new");
    if draft.exists() {
        std::fs::remove_file(&draft)?;
    }
    let Some(name) = draft.to_str() else { return invalid("The name of the data folder cannot be used") };
    db.execute("VACUUM INTO ?1", [name])?;
    Ok(std::fs::rename(&draft, &file)?)
}

impl Store {
    pub fn open(dir: &Path) -> Result<Self> {
        let images = dir.join(IMAGES);
        std::fs::create_dir_all(&images)?;
        let mut db = Db::open(dir.join(DATABASE))?;
        db.busy_timeout(std::time::Duration::from_secs(5))?;
        db.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
        let done = db.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))? as usize;
        if done > MIGRATIONS.len() {
            return invalid("This data folder was made by a newer version of Screen Mapper. Update the app to open it");
        }
        if done > 0 && done < MIGRATIONS.len() {
            keep_backup(&db, dir)?;
        }
        for (index, migration) in MIGRATIONS.iter().enumerate().skip(done) {
            let tx = db.transaction()?;
            tx.execute_batch(migration)?;
            tx.pragma_update(None, "user_version", index as u32 + 1)?;
            tx.commit()?;
        }
        Ok(Self { db: Mutex::new(db), folder: dir.into(), images })
    }

    pub(crate) fn db(&self) -> MutexGuard<'_, Db> {
        // Writes use transactions, so a panic elsewhere cannot leave half-written data.
        self.db.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Where everything is kept. Temporary files go here too, so that they are on a disk with room for them.
    pub(crate) fn folder(&self) -> &Path {
        &self.folder
    }

    /// Loads the map, lets `change` edit and save parts of it, and records what happened so it can be undone.
    fn edit<T>(
        &self,
        project: &str,
        by: (Actor, ChangeKind),
        change: impl FnOnce(&Db, &mut ProjectMap) -> Result<T>,
    ) -> Result<T> {
        let mut db = self.db();
        let tx = db.transaction()?;
        let mut map = load_map(&tx, project)?;
        let before = history::snapshot(&tx, &map.project.id)?;
        let result = change(&tx, &mut map)?;
        map.project.updated_at = now();
        save_project(&tx, &map.project)?;
        let after = history::snapshot(&tx, &map.project.id)?;
        history::record(&tx, &map.project.id, by, &before, &after)?;
        let unused = history::prune(&tx, &map.project.id)?;
        tx.commit()?;
        self.delete_files(unused.iter());
        Ok(result)
    }

    // ---- Settings of the server, not of a project ----

    pub fn setting(&self, key: &str) -> Result<Option<String>> {
        let found = self.db().query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0)).optional();
        Ok(found?)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        self.db().execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)", [key, value])?;
        Ok(())
    }

    /// The project an item belongs to.
    pub fn project_of(&self, item_id: &str) -> Result<String> {
        self.db()
            .query_row("SELECT project_id FROM items WHERE id = ?1", [item_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| Error::NotFound(format!("Item `{item_id}`")))
    }

    // ---- Projects ----

    pub fn projects(&self) -> Result<Vec<ProjectSummary>> {
        let db = self.db();
        let mut query = db.prepare("SELECT id FROM projects ORDER BY updated_at DESC")?;
        let ids: Vec<String> = query.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        ids.iter().map(|id| Ok(summary(load_map(&db, id)?))).collect()
    }

    pub fn project_id(&self, id_or_slug: &str) -> Result<String> {
        Ok(load_project(&self.db(), id_or_slug)?.id)
    }

    pub fn map(&self, project: &str) -> Result<ProjectMap> {
        load_map(&self.db(), project)
    }

    /// Without targets, the project starts with an iPhone.
    pub fn create_project(&self, input: &ProjectInput, targets: Vec<SyncTarget>) -> Result<Project> {
        let name = required(&input.name, "A project name")?;
        let targets = if targets.is_empty() {
            vec![SyncTarget {
                key: "iphone".into(),
                name: Some("iPhone".into()),
                platform: Some(Platform::Ios),
                ..Default::default()
            }]
        } else {
            targets
        };
        let mut db = self.db();
        let tx = db.transaction()?;
        let description = input.description.clone().unwrap_or_default();
        let map = add_project(&tx, name, description, &SyncInput { targets, ..Default::default() })?;
        tx.commit()?;
        Ok(map.project)
    }

    /// Adds the sample app, with its screenshots, as a project like any other.
    pub fn create_sample(&self) -> Result<Project> {
        let sample = sample::load()?;
        // The slow part, done before taking the database lock.
        let shots = sample::shots(&sample.map)?;
        let mut db = self.db();
        let tx = db.transaction()?;
        let map = add_project(&tx, sample.name, sample.description, &sample.map)?;
        for item in shots {
            let screen = map.screens.iter().find(|s| s.key == item.screen);
            let target = map.targets.iter().find(|t| t.key == item.target);
            let (Some(screen), Some(target)) = (screen, target) else { continue };
            let outdated = sample.outdated.contains(&screen.key);
            let shot = Shot {
                id: sync::new_id(),
                screen_id: screen.id.clone(),
                target_id: target.id.clone(),
                state: item.state,
                width: item.image.width,
                height: item.image.height,
                hash: item.image.hash.clone(),
                source_hash: if outdated { Some("older".into()) } else { screen.source_hash.clone() },
                stale: outdated,
                captured_at: now(),
            };
            self.write_files(&shot, &item.image, &item.bytes)?;
            save(&tx, &map.project.id, SHOT, &shot.id, &shot)?;
        }
        tx.commit()?;
        Ok(map.project)
    }

    pub fn update_project(&self, project: &str, input: &ProjectInput) -> Result<Project> {
        not_blank(&input.name, "A project name")?;
        self.edit(project, PERSON, |_, map| {
            if let Some(name) = &input.name {
                map.project.name = name.trim().into();
            }
            if let Some(description) = &input.description {
                map.project.description = description.clone();
            }
            Ok(())
        })?;
        load_project(&self.db(), project)
    }

    pub fn delete_project(&self, project: &str) -> Result<()> {
        let db = self.db();
        let id = load_project(&db, project)?.id;
        let shots = history::all_shots(&db, &id)?;
        db.execute("DELETE FROM projects WHERE id = ?1", [&id])?;
        self.delete_files(shots.iter());
        Ok(())
    }

    // ---- Targets ----

    pub fn create_target(&self, project: &str, input: &TargetInput) -> Result<Target> {
        let name = required(&input.name, "A target name")?;
        self.edit(project, PERSON, |db, map| {
            let wanted = input.key.clone().unwrap_or_else(|| slugify(&name));
            let key = unique(&wanted, "target", |k| map.targets.iter().any(|t| t.key == k));
            let mut target = sync::new_target(map, &key, &name);
            target.locked_fields.push("name".into());
            apply_target_input(&mut target, input)?;
            save(db, &map.project.id, TARGET, &target.id, &target)?;
            forget_deleted(db, &map.project.id, TARGET, &key)?;
            Ok(target)
        })
    }

    pub fn update_target(&self, id: &str, input: &TargetInput) -> Result<Target> {
        not_blank(&input.name, "A target name")?;
        not_blank(&input.key, "A target key")?;
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            if let Some(key) = &input.key
                && map.targets.iter().any(|t| t.key == *key && t.id != id)
            {
                return Err(Error::Conflict(format!("Another target already uses the key `{key}`")));
            }
            let target = find(&mut map.targets, "Target", id, |t| t.id == id)?;
            set(&mut target.key, &input.key);
            if let Some(name) = input.name.as_ref().filter(|n| **n != target.name) {
                target.name = name.clone();
                lock(&mut target.locked_fields, "name");
            }
            apply_target_input(target, input)?;
            save(db, &map.project.id, TARGET, id, target)?;
            Ok(target.clone())
        })
    }

    pub fn delete_target(&self, id: &str) -> Result<()> {
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            let key = find(&mut map.targets, "Target", id, |t| t.id == id)?.key.clone();
            if map.targets.len() == 1 {
                return Err(Error::Conflict("A project needs at least one target".into()));
            }
            for screen in map.screens.iter_mut().filter(|s| s.hidden_target_ids.iter().any(|t| t == id)) {
                screen.hidden_target_ids.retain(|t| t != id);
                save(db, &map.project.id, SCREEN, &screen.id, screen)?;
            }
            for connection in &mut map.connections {
                let had_hotspot = connection.hotspots.remove(id).is_some();
                let was_limited = connection.target_ids.iter().any(|t| t == id);
                connection.target_ids.retain(|t| t != id);
                if was_limited && connection.target_ids.is_empty() {
                    // It only existed on this target. An empty list would mean "everywhere".
                    remove(db, &connection.id)?;
                } else if was_limited || had_hotspot {
                    save(db, &map.project.id, CONNECTION, &connection.id, connection)?;
                }
            }
            remember_deleted(db, &map.project.id, TARGET, &key)?;
            remove(db, id)?;
            delete_shots(db, map, |s| s.target_id == id)
        })
    }

    // ---- Groups ----

    pub fn create_group(&self, project: &str, input: &GroupInput) -> Result<Group> {
        let name = required(&input.name, "A group name")?;
        self.edit(project, PERSON, |db, map| {
            let wanted = input.key.clone().unwrap_or_else(|| slugify(&name));
            let key = unique(&wanted, "group", |k| map.groups.iter().any(|g| g.key == k));
            let mut group = sync::new_group(map, &key, &name);
            apply_group_input(&mut group, input)?;
            save(db, &map.project.id, GROUP, &group.id, &group)?;
            forget_deleted(db, &map.project.id, GROUP, &key)?;
            Ok(group)
        })
    }

    pub fn update_group(&self, id: &str, input: &GroupInput) -> Result<Group> {
        not_blank(&input.name, "A group name")?;
        not_blank(&input.key, "A group key")?;
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            if let Some(key) = &input.key
                && map.groups.iter().any(|g| g.key == *key && g.id != id)
            {
                return Err(Error::Conflict(format!("Another group already uses the key `{key}`")));
            }
            let group = find(&mut map.groups, "Group", id, |g| g.id == id)?;
            set(&mut group.key, &input.key);
            set(&mut group.name, &input.name);
            apply_group_input(group, input)?;
            save(db, &map.project.id, GROUP, id, group)?;
            Ok(group.clone())
        })
    }

    pub fn delete_group(&self, id: &str) -> Result<()> {
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            let key = find(&mut map.groups, "Group", id, |g| g.id == id)?.key.clone();
            for screen in map.screens.iter_mut().filter(|s| s.group_id.as_deref() == Some(id)) {
                screen.group_id = None;
                lock(&mut screen.locked_fields, "groupId");
                save(db, &map.project.id, SCREEN, &screen.id, screen)?;
            }
            remember_deleted(db, &map.project.id, GROUP, &key)?;
            remove(db, id)
        })
    }

    // ---- Screens ----

    pub fn create_screen(&self, project: &str, input: &ScreenInput) -> Result<Screen> {
        let title = required(&input.title, "A screen title")?;
        self.edit(project, PERSON, |db, map| {
            let wanted = input.key.clone().unwrap_or_else(|| slugify(&title));
            let key = unique(&wanted, "screen", |k| map.screens.iter().any(|s| s.key == k));
            let mut screen = sync::new_screen(&key, &title, Actor::User, &now());
            screen.locked_fields.push("title".into());
            let id = screen.id.clone();
            map.screens.push(screen);
            apply_screen_input(map, &id, &ScreenInput { key: None, title: None, ..input.clone() })?;
            let screen = find(&mut map.screens, "Screen", &id, |s| s.id == id)?;
            save(db, &map.project.id, SCREEN, &id, screen)?;
            forget_deleted(db, &map.project.id, SCREEN, &key)?;
            Ok(screen.clone())
        })
    }

    /// A person's edit: every changed field is locked against syncs.
    pub fn update_screen(&self, id: &str, input: &ScreenInput) -> Result<Screen> {
        not_blank(&input.title, "A screen title")?;
        not_blank(&input.key, "A screen key")?;
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            apply_screen_input(map, id, input)?;
            let screen = find(&mut map.screens, "Screen", id, |s| s.id == id)?;
            screen.updated_at = now();
            save(db, &map.project.id, SCREEN, id, screen)?;
            Ok(screen.clone())
        })
    }

    pub fn delete_screen(&self, id: &str) -> Result<()> {
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            let screen = find(&mut map.screens, "Screen", id, |s| s.id == id)?.clone();
            // Clearing out a flagged screen is tidying. Deleting a live one is a choice a sync must respect.
            if screen.lifecycle == Lifecycle::Active && screen.created_by == Actor::Agent {
                remember_deleted(db, &map.project.id, SCREEN, &screen.key)?;
            }
            for child in map.screens.iter_mut().filter(|s| s.parent_id.as_deref() == Some(id)) {
                child.parent_id = screen.parent_id.clone();
                save(db, &map.project.id, SCREEN, &child.id, child)?;
            }
            for connection in map.connections.iter().filter(|c| c.from_id == id || c.to_id == id) {
                remove(db, &connection.id)?;
            }
            remove(db, id)?;
            delete_shots(db, map, |s| s.screen_id == id)
        })
    }

    pub fn set_positions(&self, project: &str, positions: &[ScreenPosition]) -> Result<()> {
        self.edit(project, PERSON, |db, map| {
            for p in positions {
                let screen = find(&mut map.screens, "Screen", &p.screen_id, |s| s.id == p.screen_id)?;
                if p.simplified {
                    (screen.simple_x, screen.simple_y) = (p.x, p.y);
                } else {
                    (screen.x, screen.y) = (p.x, p.y);
                }
                save(db, &map.project.id, SCREEN, &screen.id, screen)?;
            }
            Ok(())
        })
    }

    // ---- Connections ----

    pub fn create_connection(&self, project: &str, input: &ConnectionInput) -> Result<Connection> {
        let from_id = required(&input.from_id, "The screen a connection starts on")?;
        let to_id = required(&input.to_id, "The screen a connection leads to")?;
        self.edit(project, PERSON, |db, map| {
            let mut connection = Connection {
                id: sync::new_id(),
                sync_key: sync::connection_key(&from_id, &to_id, input.trigger.as_deref().unwrap_or_default()),
                from_id,
                to_id,
                trigger: String::new(),
                kind: ConnectionKind::Push,
                hotspots: BTreeMap::new(),
                target_ids: vec![],
                locked: true,
                lifecycle: Lifecycle::Active,
            };
            apply_connection_input(map, &mut connection, input)?;
            save(db, &map.project.id, CONNECTION, &connection.id, &connection)?;
            forget_deleted(db, &map.project.id, CONNECTION, &connection.sync_key)?;
            Ok(connection)
        })
    }

    pub fn update_connection(&self, id: &str, input: &ConnectionInput) -> Result<Connection> {
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            let mut connection = find(&mut map.connections, "Connection", id, |c| c.id == id)?.clone();
            apply_connection_input(map, &mut connection, input)?;
            connection.locked = true;
            save(db, &map.project.id, CONNECTION, id, &connection)?;
            Ok(connection)
        })
    }

    pub fn delete_connection(&self, id: &str) -> Result<()> {
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            let connection = find(&mut map.connections, "Connection", id, |c| c.id == id)?;
            if connection.lifecycle == Lifecycle::Active {
                remember_deleted(db, &map.project.id, CONNECTION, &connection.sync_key)?;
            }
            remove(db, id)
        })
    }

    // ---- Screenshots ----

    pub fn put_shot(
        &self,
        project: &str,
        by: Actor,
        place: ShotPlace,
        source_hash: Option<String>,
        bytes: &[u8],
    ) -> Result<Shot> {
        let ShotPlace { screen, target, state } = place;
        let state = slugify(state);
        let state = if state.is_empty() { "default".to_string() } else { state };
        // The slow part, done before taking the database lock.
        let image = images::prepare(bytes)?;
        let kind = if by == Actor::User { ChangeKind::Edit } else { ChangeKind::Screenshots };
        self.edit(project, (by, kind), |db, map| {
            let screen = find(&mut map.screens, "Screen", screen, |s| s.id == screen || s.key == screen)?.clone();
            let target = find(&mut map.targets, "Target", target, |t| t.id == target || t.key == target)?.clone();
            let old = map
                .shots
                .iter()
                .find(|s| s.screen_id == screen.id && s.target_id == target.id && s.state == state)
                .cloned();
            let mut shot = Shot {
                id: old.as_ref().map_or_else(sync::new_id, |s| s.id.clone()),
                screen_id: screen.id.clone(),
                target_id: target.id,
                state,
                width: image.width,
                height: image.height,
                hash: image.hash.clone(),
                source_hash: source_hash.or_else(|| screen.source_hash.clone()),
                stale: false,
                captured_at: now(),
            };
            shot.stale = sync::is_stale(&shot, &screen);
            // Files first: if saving the row fails, the worst case is an unused file.
            self.write_files(&shot, &image, bytes)?;
            save(db, &map.project.id, SHOT, &shot.id, &shot)?;
            Ok(shot)
        })
    }

    pub(crate) fn write_files(&self, shot: &Shot, image: &Prepared, bytes: &[u8]) -> Result<()> {
        std::fs::write(self.images.join(format!("{}-{}.{}", shot.id, shot.hash, image.extension)), bytes)?;
        std::fs::write(self.images.join(format!("{}-{}.thumb.jpg", shot.id, shot.hash)), &image.thumb)?;
        Ok(())
    }

    /// The file and its content type.
    pub fn shot_file(&self, id: &str, size: ImageSize) -> Result<(PathBuf, &'static str)> {
        let data: Option<String> = self
            .db()
            .query_row("SELECT data FROM items WHERE id = ?1 AND kind = ?2", [id, SHOT], |r| r.get(0))
            .optional()?;
        let missing = || Error::NotFound(format!("Screenshot `{id}`"));
        let shot: Shot = serde_json::from_str(&data.ok_or_else(missing)?)?;
        let base = format!("{}-{}", shot.id, shot.hash);
        let candidates: &[(&str, &str)] = match size {
            ImageSize::Thumb => &[("thumb.jpg", "image/jpeg")],
            ImageSize::Full => &[("png", "image/png"), ("jpg", "image/jpeg"), ("webp", "image/webp")],
        };
        candidates
            .iter()
            .map(|(extension, mime)| (self.images.join(format!("{base}.{extension}")), *mime))
            .find(|(path, _)| path.exists())
            .ok_or_else(missing)
    }

    pub fn delete_shot(&self, id: &str) -> Result<()> {
        self.edit(&self.project_of(id)?, PERSON, |db, map| {
            find(&mut map.shots, "Screenshot", id, |s| s.id == id)?;
            delete_shots(db, map, |s| s.id == id)
        })
    }

    /// Best effort: a leftover file is harmless, a failed request is not.
    pub(crate) fn delete_files<'a>(&self, shots: impl Iterator<Item = &'a Shot>) {
        for shot in shots {
            for extension in ["png", "jpg", "webp", "thumb.jpg"] {
                let _ = std::fs::remove_file(self.images.join(format!("{}-{}.{extension}", shot.id, shot.hash)));
            }
        }
    }

    // ---- History ----

    /// Newest first.
    pub fn changes(&self, project: &str) -> Result<Vec<Change>> {
        let db = self.db();
        history::list(&db, &load_project(&db, project)?.id)
    }

    pub fn undo(&self, project: &str, change_id: Option<&str>) -> Result<Change> {
        self.travel(project, change_id, true)
    }

    pub fn redo(&self, project: &str, change_id: Option<&str>) -> Result<Change> {
        self.travel(project, change_id, false)
    }

    fn travel(&self, project: &str, change_id: Option<&str>, undo: bool) -> Result<Change> {
        let mut db = self.db();
        let tx = db.transaction()?;
        let id = load_project(&tx, project)?.id;
        let change = history::travel(&tx, &id, change_id, undo)?;
        // Loaded after, because the change may have been to the project itself.
        let mut project = load_project(&tx, &id)?;
        history::check_references(&load_map(&tx, &project.id)?, undo)?;
        project.updated_at = now();
        save_project(&tx, &project)?;
        tx.commit()?;
        Ok(change)
    }

    // ---- Sync ----

    pub fn sync(&self, project: &str, input: &SyncInput) -> Result<SyncReport> {
        if input.dry_run {
            let db = self.db();
            let mut map = load_map(&db, project)?;
            let deleted = load_deleted(&db, &map.project.id)?;
            return sync::apply(&mut map, input, &deleted, &now());
        }
        self.edit(project, SYNC, |db, map| {
            let deleted = load_deleted(db, &map.project.id)?;
            let report = sync::apply(map, input, &deleted, &now())?;
            save_map(db, map)?;
            Ok(report)
        })
    }

    /// Flags screens an agent removed from the app, without a full sync. Returns the keys it flagged.
    pub fn mark_removed(&self, project: &str, keys: &[String]) -> Result<Vec<String>> {
        self.edit(project, SYNC, |db, map| {
            let mut flagged = vec![];
            for key in keys {
                let screen = find(&mut map.screens, "Screen", key, |s| s.key == *key)?;
                if screen.created_by == Actor::User || screen.lifecycle == Lifecycle::Removed {
                    continue;
                }
                screen.lifecycle = Lifecycle::Removed;
                screen.updated_at = now();
                save(db, &map.project.id, SCREEN, &screen.id, screen)?;
                flagged.push(key.clone());
            }
            Ok(flagged)
        })
    }

    /// Missing and outdated screenshots.
    pub fn screenshot_status(&self, project: &str) -> Result<SyncReport> {
        let mut report = SyncReport::default();
        sync::fill_screenshot_status(&self.map(project)?, &mut report);
        Ok(report)
    }

    pub fn export(&self, project: &str) -> Result<SyncInput> {
        Ok(sync::export(&self.map(project)?))
    }
}

fn set<T: Clone>(field: &mut T, value: &Option<T>) {
    if let Some(value) = value {
        *field = value.clone();
    }
}

fn lock(locked_fields: &mut Vec<String>, field: &str) {
    if !locked_fields.iter().any(|f| f == field) {
        locked_fields.push(field.into());
    }
}

fn summary(map: ProjectMap) -> ProjectSummary {
    let active: Vec<&Screen> = map.screens.iter().filter(|s| s.lifecycle == Lifecycle::Active).collect();
    let first_target = map.targets.first().map(|t| t.id.as_str());
    let mut covers: Vec<&&Screen> = active.iter().collect();
    covers.sort_by_key(|s| !s.is_entry);
    let cover_shot_ids = covers
        .iter()
        .filter_map(|screen| {
            map.shots.iter().find(|shot| {
                shot.screen_id == screen.id && shot.state == "default" && Some(shot.target_id.as_str()) == first_target
            })
        })
        .take(4)
        .map(|shot| shot.id.clone())
        .collect();
    ProjectSummary {
        screen_count: active.len() as u32,
        connection_count: map.connections.iter().filter(|c| c.lifecycle == Lifecycle::Active).count() as u32,
        target_count: map.targets.len() as u32,
        cover_shot_ids,
        project: map.project,
    }
}

fn delete_shots(db: &Db, map: &ProjectMap, matches: impl Fn(&Shot) -> bool) -> Result<()> {
    map.shots.iter().filter(|s| matches(s)).try_for_each(|s| remove(db, &s.id))
}

fn apply_target_input(target: &mut Target, input: &TargetInput) -> Result<()> {
    if input.width == Some(0) || input.height == Some(0) {
        return invalid("A target's width and height must be more than 0");
    }
    macro_rules! field {
        ($name:literal, $field:ident) => {
            if let Some(value) = input.$field.filter(|v| *v != target.$field) {
                target.$field = value;
                lock(&mut target.locked_fields, $name);
            }
        };
    }
    field!("platform", platform);
    field!("formFactor", form_factor);
    field!("width", width);
    field!("height", height);
    set(&mut target.position, &input.position);
    Ok(())
}

fn apply_group_input(group: &mut Group, input: &GroupInput) -> Result<()> {
    if let Some(color) = input.color.as_deref().filter(|c| !sync::GROUP_COLORS.contains(c)) {
        return invalid(format!("Unknown group color `{color}`"));
    }
    set(&mut group.color, &input.color);
    set(&mut group.position, &input.position);
    Ok(())
}

fn apply_screen_input(map: &mut ProjectMap, id: &str, input: &ScreenInput) -> Result<()> {
    let optional_id = |value: &Option<String>| value.as_ref().map(|v| (!v.is_empty()).then(|| v.clone()));
    let group_id = optional_id(&input.group_id);
    let parent_id = optional_id(&input.parent_id);
    if let Some(Some(group)) = &group_id {
        find(&mut map.groups, "Group", group, |g| g.id == *group)?;
    }
    if let Some(Some(parent)) = &parent_id {
        find(&mut map.screens, "Screen", parent, |s| s.id == *parent)?;
    }
    known_targets(map, &input.hidden_target_ids)?;
    if let Some(key) = &input.key
        && map.screens.iter().any(|s| s.key == *key && s.id != id)
    {
        return Err(Error::Conflict(format!("Another screen already uses the key `{key}`")));
    }

    let screen = find(&mut map.screens, "Screen", id, |s| s.id == id)?;
    macro_rules! field {
        ($name:literal, $field:expr, $value:expr) => {
            if let Some(value) = $value {
                if $field != value {
                    $field = value;
                    lock(&mut screen.locked_fields, $name);
                }
            }
        };
    }
    field!("title", screen.title, input.title.as_ref().map(|t| t.trim().to_string()));
    field!("description", screen.description, input.description.clone());
    field!("kind", screen.kind, input.kind);
    field!("level", screen.level, input.level);
    field!("groupId", screen.group_id, group_id);
    field!("parentId", screen.parent_id, parent_id);
    field!("route", screen.route, input.route.clone());
    field!("isEntry", screen.is_entry, input.is_entry);
    field!("hiddenTargetIds", screen.hidden_target_ids, input.hidden_target_ids.clone());
    set(&mut screen.key, &input.key);
    set(&mut screen.notes, &input.notes);
    if let Some(lifecycle) = input.lifecycle {
        if lifecycle == Lifecycle::Active && screen.lifecycle == Lifecycle::Removed {
            // Restored by a person, so the next full sync must not flag it again.
            screen.created_by = Actor::User;
        }
        screen.lifecycle = lifecycle;
    }

    if sync::has_parent_cycle(&map.screens, id) {
        return invalid("A screen cannot be its own parent, directly or through other screens");
    }
    Ok(())
}

fn apply_connection_input(map: &mut ProjectMap, connection: &mut Connection, input: &ConnectionInput) -> Result<()> {
    set(&mut connection.from_id, &input.from_id);
    set(&mut connection.to_id, &input.to_id);
    for id in [&connection.from_id, &connection.to_id] {
        find(&mut map.screens, "Screen", id, |s| s.id == *id)?;
    }
    known_targets(map, &input.target_ids)?;
    for (target, hotspot) in input.hotspots.iter().flatten() {
        find(&mut map.targets, "Target", target, |t| t.id == *target)?;
        match hotspot {
            Some(h) if !sync::valid_hotspot(h) => {
                return invalid("A hotspot must be inside the screenshot, in fractions from 0 to 1");
            }
            Some(h) => connection.hotspots.insert(target.clone(), *h),
            None => connection.hotspots.remove(target),
        };
    }
    set(&mut connection.trigger, &input.trigger);
    set(&mut connection.kind, &input.kind);
    set(&mut connection.target_ids, &input.target_ids);
    set(&mut connection.lifecycle, &input.lifecycle);
    Ok(())
}
