//! Undo, redo and "what changed".
//!
//! Every edit stores each touched item as it was before and after. Undoing puts back only the
//! fields that edit changed, so later changes to other fields of the same item survive.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use rusqlite::{Connection as Db, OptionalExtension, params};
use serde_json::{Map, Value};

use crate::error::{Error, Result};
use crate::model::*;
use crate::sync::new_id;

const KEEP: u32 = 300;
/// Uploads by an agent closer together than this are one step.
const BATCH_MINUTES: i64 = 10;
/// Kind used for the keys a person deleted, stored in `deleted_items` and not in `items`.
const TOMBSTONE: &str = "tombstone";
/// The project's own name and description, which live in `projects` and not in `items`.
const PROJECT: &str = "project";
const PROJECT_DATA: &str = "json_object('name', data ->> 'name', 'description', data ->> 'description')";
/// Changes on its own accord, so it is neither shown nor compared.
const CLOCK: &str = "updatedAt";

/// Everything in a project that can be undone, by kind and id.
pub(crate) type Snapshot = BTreeMap<(String, String), String>;

pub(crate) fn snapshot(db: &Db, project_id: &str) -> Result<Snapshot> {
    let mut query = db.prepare_cached(&format!(
        "SELECT kind, id, data FROM items WHERE project_id = ?1
         UNION ALL SELECT ?2, kind || ':' || key, '{{}}' FROM deleted_items WHERE project_id = ?1
         UNION ALL SELECT ?3, id, {PROJECT_DATA} FROM projects WHERE id = ?1"
    ))?;
    let rows = query.query_map([project_id, TOMBSTONE, PROJECT], |r| Ok(((r.get(0)?, r.get(1)?), r.get(2)?)))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

fn fields(data: &str) -> Result<Map<String, Value>> {
    Ok(serde_json::from_str(data)?)
}

fn changed_fields(before: &Map<String, Value>, after: &Map<String, Value>) -> Vec<String> {
    let names: BTreeSet<&String> = before.keys().chain(after.keys()).collect();
    names.into_iter().filter(|n| *n != CLOCK && before.get(*n) != after.get(*n)).cloned().collect()
}

pub(crate) fn record(
    db: &Db,
    project_id: &str,
    (actor, kind): (Actor, ChangeKind),
    before: &Snapshot,
    after: &Snapshot,
) -> Result<()> {
    let keys: BTreeSet<_> = before.keys().chain(after.keys()).filter(|k| before.get(*k) != after.get(*k)).collect();
    if keys.is_empty() {
        return Ok(());
    }
    let names = Names::new(before, after)?;
    let mut entries = vec![];
    for key @ (item, id) in &keys {
        if item != TOMBSTONE {
            entries.extend(names.entry(item, id, before.get(*key), after.get(*key))?);
        }
    }

    let batch = if kind == ChangeKind::Screenshots { open_batch(db, project_id)? } else { None };
    let mut change = batch.unwrap_or_else(|| Change {
        id: new_id(),
        actor,
        kind,
        at: String::new(),
        undone: false,
        entries: vec![],
    });
    change.at = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    for entry in entries {
        // In a batch, a screenshot that was added and then replaced is still an added one.
        if !change.entries.iter().any(|e| e.id == entry.id) {
            change.entries.push(entry);
        }
    }
    db.execute(
        "INSERT INTO changes (id, project_id, data) VALUES (?1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data",
        params![change.id, project_id, serde_json::to_string(&change)?],
    )?;
    let mut insert = db.prepare_cached(
        "INSERT INTO change_items (change_id, kind, item_id, before, after) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(change_id, kind, item_id) DO UPDATE SET after = excluded.after",
    )?;
    for key @ (item, id) in keys {
        insert.execute(params![change.id, item, id, before.get(key), after.get(key)])?;
    }
    Ok(())
}

/// The latest change, if an agent is still in the middle of uploading screenshots.
fn open_batch(db: &Db, project_id: &str) -> Result<Option<Change>> {
    let latest = db
        .query_row(
            "SELECT undone, data FROM changes WHERE project_id = ?1 ORDER BY id DESC LIMIT 1",
            [project_id],
            read_change,
        )
        .optional()?
        .transpose()?;
    Ok(latest.filter(|c| {
        let recent = chrono::DateTime::parse_from_rfc3339(&c.at)
            .is_ok_and(|at| (chrono::Utc::now() - at.to_utc()).num_minutes() < BATCH_MINUTES);
        c.kind == ChangeKind::Screenshots && !c.undone && recent
    }))
}

fn read_change(row: &rusqlite::Row) -> rusqlite::Result<Result<Change>> {
    let (undone, data): (bool, String) = (row.get(0)?, row.get(1)?);
    Ok(serde_json::from_str::<Change>(&data).map(|c| Change { undone, ..c }).map_err(Error::from))
}

pub(crate) fn list(db: &Db, project_id: &str) -> Result<Vec<Change>> {
    let mut query = db.prepare("SELECT undone, data FROM changes WHERE project_id = ?1 ORDER BY id DESC")?;
    let rows = query.query_map([project_id], read_change)?;
    rows.map(|r| r?).collect()
}

/// Names for things, including things that are gone after the change.
struct Names {
    screens: HashMap<String, String>,
    targets: HashMap<String, String>,
}

impl Names {
    fn new(before: &Snapshot, after: &Snapshot) -> Result<Self> {
        let mut names = Self { screens: HashMap::new(), targets: HashMap::new() };
        for ((kind, id), data) in before.iter().chain(after) {
            let (map, field) = match kind.as_str() {
                "screen" => (&mut names.screens, "title"),
                "target" => (&mut names.targets, "name"),
                _ => continue,
            };
            map.insert(id.clone(), text(&fields(data)?, field));
        }
        Ok(names)
    }

    fn entry(
        &self,
        kind: &str,
        id: &str,
        before: Option<&String>,
        after: Option<&String>,
    ) -> Result<Option<ChangeEntry>> {
        let before = before.map(|d| fields(d)).transpose()?;
        let after = after.map(|d| fields(d)).transpose()?;
        let lifecycle = |item: &Map<String, Value>| text(item, "lifecycle");
        let (action, changed) = match (&before, &after) {
            (None, _) => (ChangeAction::Added, vec![]),
            (_, None) => (ChangeAction::Removed, vec![]),
            (Some(b), Some(a)) if lifecycle(b) != lifecycle(a) => {
                (if lifecycle(a) == "removed" { ChangeAction::Removed } else { ChangeAction::Added }, vec![])
            }
            (Some(b), Some(a)) => {
                // Bookkeeping follows from the fields people care about.
                let hidden = ["lockedFields", "locked", "syncKey", "createdBy", "stale"];
                let changed: Vec<_> =
                    changed_fields(b, a).into_iter().filter(|f| !hidden.contains(&f.as_str())).collect();
                if changed.is_empty() {
                    return Ok(None);
                }
                (ChangeAction::Changed, changed)
            }
        };
        let Some(item) = after.or(before) else { return Ok(None) };
        let screen = |field: &str| self.screens.get(&text(&item, field)).cloned().unwrap_or_default();
        let (item_kind, name, screen_ids) = match kind {
            PROJECT => (ItemKind::Project, text(&item, "name"), vec![]),
            "target" => (ItemKind::Target, text(&item, "name"), vec![]),
            "group" => (ItemKind::Group, text(&item, "name"), vec![]),
            "screen" => (ItemKind::Screen, text(&item, "title"), vec![id.to_string()]),
            "connection" => (
                ItemKind::Connection,
                format!("{} → {}", screen("fromId"), screen("toId")),
                vec![text(&item, "fromId"), text(&item, "toId")],
            ),
            _ => {
                let target = self.targets.get(&text(&item, "targetId")).cloned().unwrap_or_default();
                let state = match text(&item, "state").as_str() {
                    "default" => String::new(),
                    state => format!(", {state}"),
                };
                (ItemKind::Shot, format!("{} on {target}{state}", screen("screenId")), vec![text(&item, "screenId")])
            }
        };
        Ok(Some(ChangeEntry { item: item_kind, id: id.into(), name, action, fields: changed, screen_ids }))
    }
}

fn text(item: &Map<String, Value>, field: &str) -> String {
    item.get(field).and_then(Value::as_str).unwrap_or_default().to_string()
}

/// Undoes or redoes one change.
pub(crate) fn travel(db: &Db, project_id: &str, change_id: Option<&str>, undo: bool) -> Result<Change> {
    let word = if undo { "undo" } else { "redo" };
    let changes = list(db, project_id)?;
    let change = match change_id {
        Some(id) => {
            changes.into_iter().find(|c| c.id == id).ok_or_else(|| Error::NotFound(format!("Change `{id}`")))?
        }
        None => {
            let mut own = changes.into_iter().filter(|c| c.actor == Actor::User);
            // A new edit after an undo ends the chance to redo, so only the newest undone run counts.
            let found = if undo { own.find(|c| !c.undone) } else { own.take_while(|c| c.undone).last() };
            found.ok_or_else(|| Error::Conflict(format!("There is nothing to {word}")))?
        }
    };
    if change.undone == undo {
        return Err(Error::Conflict(format!("This was already {}", if undo { "undone" } else { "redone" })));
    }

    let mut query = db.prepare("SELECT kind, item_id, before, after FROM change_items WHERE change_id = ?1")?;
    let items: Vec<(String, String, Option<String>, Option<String>)> = query
        .query_map([&change.id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
        .collect::<rusqlite::Result<_>>()?;
    for (kind, id, before, after) in items {
        let (from, to) = if undo { (after, before) } else { (before, after) };
        put_back(db, project_id, &kind, &id, from, to)?;
    }
    db.execute("UPDATE changes SET undone = ?2 WHERE id = ?1", params![change.id, undo])?;
    Ok(Change { undone: undo, ..change })
}

/// Moves one item from one version to another, if what the change touched is still as it left it.
fn put_back(db: &Db, project_id: &str, kind: &str, id: &str, from: Option<String>, to: Option<String>) -> Result<()> {
    if kind == TOMBSTONE {
        let (item, key) = id.split_once(':').unwrap_or_default();
        let sql = if to.is_some() {
            "INSERT OR IGNORE INTO deleted_items VALUES (?1, ?2, ?3)"
        } else {
            "DELETE FROM deleted_items WHERE project_id = ?1 AND kind = ?2 AND key = ?3"
        };
        db.execute(sql, [project_id, item, key])?;
        return Ok(());
    }
    let changed_since =
        || Error::Conflict("Something here was changed again later. Undo the later change first".into());
    let current = if kind == PROJECT {
        format!("SELECT {PROJECT_DATA} FROM projects WHERE id = ?1")
    } else {
        "SELECT data FROM items WHERE id = ?1".into()
    };
    let current: Option<String> = db.query_row(&current, [id], |r| r.get(0)).optional()?;
    let result = match (&from, &to, current) {
        (None, Some(to), None) => Some(to.clone()),
        (Some(from), to, Some(current)) => {
            let (from, mut current) = (fields(from)?, fields(&current)?);
            match to {
                Some(to) => {
                    let to = fields(to)?;
                    for name in changed_fields(&from, &to) {
                        if current.get(&name) != from.get(&name) {
                            return Err(changed_since());
                        }
                        match to.get(&name) {
                            Some(value) => current.insert(name, value.clone()),
                            None => current.remove(&name),
                        };
                    }
                    Some(serde_json::to_string(&current)?)
                }
                None if changed_fields(&from, &current).is_empty() => None,
                None => return Err(changed_since()),
            }
        }
        _ => return Err(changed_since()),
    };
    match result {
        Some(data) if kind == PROJECT => {
            db.execute("UPDATE projects SET data = json_patch(data, ?2) WHERE id = ?1", params![id, data])?
        }
        Some(data) => db.execute(
            "INSERT INTO items (id, project_id, kind, data) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET data = excluded.data",
            params![id, project_id, kind, data],
        )?,
        None => db.execute("DELETE FROM items WHERE id = ?1", [id])?,
    };
    Ok(())
}

/// True if everything that is referred to exists, and no two items share a key.
pub(crate) fn is_sound(map: &ProjectMap) -> bool {
    let screens: HashSet<&String> = map.screens.iter().map(|s| &s.id).collect();
    let targets: HashSet<&String> = map.targets.iter().map(|t| &t.id).collect();
    let groups: HashSet<&String> = map.groups.iter().map(|g| &g.id).collect();
    let keys: HashSet<&String> = map.screens.iter().map(|s| &s.key).collect();
    let target_keys: HashSet<&String> = map.targets.iter().map(|t| &t.key).collect();
    let group_keys: HashSet<&String> = map.groups.iter().map(|g| &g.key).collect();
    !targets.is_empty()
        && keys.len() == map.screens.len()
        && target_keys.len() == map.targets.len()
        && group_keys.len() == map.groups.len()
        && map.screens.iter().all(|s| {
            s.group_id.iter().all(|id| groups.contains(id))
                && s.parent_id.iter().all(|id| screens.contains(id))
                && s.hidden_target_ids.iter().all(|id| targets.contains(id))
                && !crate::sync::has_parent_cycle(&map.screens, &s.id)
        })
        && map.connections.iter().all(|c| {
            screens.contains(&c.from_id)
                && screens.contains(&c.to_id)
                && c.target_ids.iter().chain(c.hotspots.keys()).all(|id| targets.contains(id))
        })
        && map.shots.iter().all(|s| screens.contains(&s.screen_id) && targets.contains(&s.target_id))
}

/// Refuses an undo or redo that would leave something pointing at an item that is gone.
pub(crate) fn check_references(map: &ProjectMap, undo: bool) -> Result<()> {
    if is_sound(map) {
        return Ok(());
    }
    let word = if undo { "undone" } else { "redone" };
    Err(Error::Conflict(format!("This cannot be {word}, because later changes depend on it")))
}

/// Forgets old changes. Returns screenshots nothing refers to any more, so their files can go.
pub(crate) fn prune(db: &Db, project_id: &str) -> Result<Vec<Shot>> {
    let old = "SELECT id FROM changes WHERE project_id = ?1 ORDER BY id DESC LIMIT -1 OFFSET ?2";
    let mut query = db.prepare_cached(&format!(
        "SELECT before FROM change_items WHERE kind = 'shot' AND before IS NOT NULL AND change_id IN ({old})
         UNION SELECT after FROM change_items WHERE kind = 'shot' AND after IS NOT NULL AND change_id IN ({old})"
    ))?;
    let forgotten = read_shots(query.query_map(params![project_id, KEEP], |r| r.get(0))?)?;
    db.execute(&format!("DELETE FROM changes WHERE id IN ({old})"), params![project_id, KEEP])?;
    if forgotten.is_empty() {
        return Ok(vec![]);
    }
    let used: HashSet<(String, String)> = all_shots(db, project_id)?.into_iter().map(|s| (s.id, s.hash)).collect();
    Ok(forgotten.into_iter().filter(|s| !used.contains(&(s.id.clone(), s.hash.clone()))).collect())
}

/// Every version of every screenshot, now and in the history.
pub(crate) fn all_shots(db: &Db, project_id: &str) -> Result<Vec<Shot>> {
    let mut query = db.prepare(
        "SELECT data FROM items WHERE project_id = ?1 AND kind = 'shot'
         UNION SELECT before FROM change_items JOIN changes ON changes.id = change_id
            WHERE project_id = ?1 AND kind = 'shot' AND before IS NOT NULL
         UNION SELECT after FROM change_items JOIN changes ON changes.id = change_id
            WHERE project_id = ?1 AND kind = 'shot' AND after IS NOT NULL",
    )?;
    read_shots(query.query_map([project_id], |r| r.get(0))?)
}

fn read_shots(rows: impl Iterator<Item = rusqlite::Result<String>>) -> Result<Vec<Shot>> {
    rows.map(|row| Ok(serde_json::from_str(&row?)?)).collect()
}
