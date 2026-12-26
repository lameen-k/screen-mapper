//! Applies what an agent found to a project map. Pure: no storage, so the rules are easy to test.
//!
//! The rules: people's edits win, nothing is deleted, and things are matched by key.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use uuid::Uuid;

use crate::error::{Result, invalid};
use crate::model::*;
use crate::store::slugify;

pub(crate) const GROUP_COLORS: [&str; 10] =
    ["blue", "violet", "teal", "orange", "pink", "green", "amber", "cyan", "red", "slate"];

/// Keys of items a person deleted. A sync must not bring them back.
#[derive(Debug, Default)]
pub(crate) struct Deleted {
    pub targets: HashSet<String>,
    pub groups: HashSet<String>,
    pub screens: HashSet<String>,
    pub connections: HashSet<String>,
}

pub(crate) fn new_id() -> String {
    Uuid::now_v7().to_string()
}

pub(crate) fn connection_key(from_id: &str, to_id: &str, trigger: &str) -> String {
    format!("{from_id}>{to_id}:{}", trigger.trim().to_lowercase())
}

/// Platform, shape and size are guessed from the key, so `ipad` alone is enough.
pub(crate) fn new_target(map: &ProjectMap, key: &str, name: &str) -> Target {
    let has = |words: &[&str]| words.iter().any(|w| key.to_lowercase().contains(w));
    let platform = if has(&["iphone", "ipad", "ios", "apple-watch"]) {
        Platform::Ios
    } else if has(&["android", "pixel", "galaxy"]) {
        Platform::Android
    } else if has(&["web"]) {
        Platform::Web
    } else {
        Platform::Other
    };
    let (form_factor, width, height) = if has(&["ipad", "tablet"]) {
        (FormFactor::Tablet, 820, 1180)
    } else if has(&["fold", "duo"]) {
        (FormFactor::Foldable, 720, 800)
    } else if has(&["watch"]) {
        (FormFactor::Watch, 205, 251)
    } else if platform == Platform::Android {
        (FormFactor::Phone, 412, 915)
    } else {
        (FormFactor::Phone, 393, 852)
    };
    Target {
        id: new_id(),
        key: key.into(),
        name: name.into(),
        platform,
        form_factor,
        width,
        height,
        position: map.targets.iter().map(|t| t.position + 1).max().unwrap_or(0),
        locked_fields: vec![],
    }
}

pub(crate) fn new_group(map: &ProjectMap, key: &str, name: &str) -> Group {
    Group {
        id: new_id(),
        key: key.into(),
        name: name.into(),
        color: GROUP_COLORS[map.groups.len() % GROUP_COLORS.len()].into(),
        position: map.groups.iter().map(|g| g.position + 1).max().unwrap_or(0),
    }
}

pub(crate) fn new_screen(key: &str, title: &str, created_by: Actor, now: &str) -> Screen {
    Screen {
        id: new_id(),
        key: key.into(),
        title: title.into(),
        description: String::new(),
        kind: ScreenKind::Screen,
        group_id: None,
        parent_id: None,
        route: String::new(),
        is_entry: false,
        source_files: vec![],
        source_hash: None,
        notes: String::new(),
        x: None,
        y: None,
        level: ScreenLevel::Auto,
        simple_x: None,
        simple_y: None,
        states: vec![],
        hidden_target_ids: vec![],
        locked_fields: vec![],
        lifecycle: Lifecycle::Active,
        created_by,
        updated_at: now.into(),
    }
}

/// `settings.edit-profile` becomes `Settings edit profile`.
pub(crate) fn title_from_key(key: &str) -> String {
    let words = key.replace(['.', '-', '_', '/'], " ");
    let words = words.trim();
    let mut chars = words.chars();
    let title: String = chars.next().map(|c| c.to_uppercase().chain(chars).collect()).unwrap_or_default();
    title.replace("Iphone", "iPhone").replace("Ipad", "iPad")
}

/// True if following parents from `start` leads back to it.
pub(crate) fn has_parent_cycle(screens: &[Screen], start: &str) -> bool {
    let parents: HashMap<&str, &str> =
        screens.iter().filter_map(|s| Some((s.id.as_str(), s.parent_id.as_deref()?))).collect();
    let mut seen = HashSet::new();
    let mut current = start;
    while let Some(parent) = parents.get(current) {
        if !seen.insert(current) {
            return true;
        }
        current = parent;
    }
    false
}

pub(crate) fn apply(map: &mut ProjectMap, input: &SyncInput, deleted: &Deleted, now: &str) -> Result<SyncReport> {
    check(map, input, deleted)?;
    let mut report = SyncReport { dry_run: input.dry_run, ..Default::default() };

    for target in &input.targets {
        apply_target(map, target, deleted, &mut report);
    }
    for group in &input.groups {
        apply_group(map, group, deleted, &mut report);
    }
    apply_screens(map, input, deleted, now, &mut report);
    apply_connections(map, input, deleted, &mut report);

    if let Some(screen) = map.screens.iter().find(|s| has_parent_cycle(&map.screens, &s.id)) {
        return invalid(format!("The parents of `{}` form a loop", screen.key));
    }
    fill_screenshot_status(map, &mut report);
    Ok(report)
}

/// Finds every problem before changing anything, so an agent can fix them in one go.
fn check(map: &ProjectMap, input: &SyncInput, deleted: &Deleted) -> Result<()> {
    let mut problems = vec![];
    let mut keys = |kind: &str, sent: Vec<&String>, stored: Vec<&String>| -> HashSet<String> {
        let mut seen = HashSet::new();
        for key in sent {
            if key.trim().is_empty() {
                problems.push(format!("a {kind} has an empty key"));
            } else if !seen.insert(key.clone()) {
                problems.push(format!("{kind} `{key}` is listed twice"));
            }
        }
        seen.extend(stored.into_iter().cloned());
        seen
    };
    let mut targets =
        keys("target", input.targets.iter().map(|t| &t.key).collect(), map.targets.iter().map(|t| &t.key).collect());
    targets.extend(deleted.targets.iter().cloned());
    keys("group", input.groups.iter().map(|g| &g.key).collect(), vec![]);
    let mut screens =
        keys("screen", input.screens.iter().map(|s| &s.key).collect(), map.screens.iter().map(|s| &s.key).collect());
    screens.extend(deleted.screens.iter().cloned());

    for group in &input.groups {
        if let Some(color) = group.color.as_deref().filter(|c| !GROUP_COLORS.contains(c)) {
            problems.push(format!("group `{}` has unknown color `{color}`", group.key));
        }
    }
    for screen in &input.screens {
        if let Some(parent) = screen.parent.as_deref().filter(|p| !p.is_empty() && !screens.contains(*p)) {
            problems.push(format!("screen `{}` has unknown parent `{parent}`", screen.key));
        }
        for key in screen.hidden_on.iter().flatten().filter(|k| !targets.contains(*k)) {
            problems.push(format!("screen `{}` is hidden on unknown target `{key}`", screen.key));
        }
    }
    for screen in &input.screens {
        let mut seen = HashSet::new();
        for ScreenState { key, .. } in screen.states.iter().flatten() {
            if key.is_empty() || slugify(key) != *key {
                problems.push(format!(
                    "screen `{}` has state `{key}`: use lowercase letters, digits and hyphens",
                    screen.key
                ));
            } else if !seen.insert(key) {
                problems.push(format!("screen `{}` lists state `{key}` twice", screen.key));
            }
        }
    }
    for c in &input.connections {
        for key in [&c.from, &c.to].into_iter().filter(|k| !screens.contains(*k)) {
            problems.push(format!("connection `{}` to `{}` uses unknown screen `{key}`", c.from, c.to));
        }
        for key in c.only_on.iter().flatten().filter(|k| !targets.contains(*k)) {
            problems.push(format!("connection `{}` to `{}` uses unknown target `{key}`", c.from, c.to));
        }
        for (key, hotspot) in c.hotspots.iter().flatten() {
            if !targets.contains(key) {
                problems.push(format!("connection `{}` to `{}` has a hotspot on unknown target `{key}`", c.from, c.to));
            }
            if !valid_hotspot(hotspot) {
                problems.push(format!("connection `{}` to `{}` has a hotspot outside 0 to 1", c.from, c.to));
            }
        }
    }
    if problems.is_empty() { Ok(()) } else { invalid(format!("Nothing was saved: {}", problems.join("; "))) }
}

/// Each state has a proper key of its own.
pub(crate) fn valid_states(states: &[ScreenState]) -> bool {
    let mut seen = HashSet::new();
    states.iter().all(|s| !s.key.is_empty() && slugify(&s.key) == s.key && seen.insert(&s.key))
}

pub(crate) fn valid_hotspot(h: &Hotspot) -> bool {
    let inside = |start: f64, size: f64| start >= 0.0 && size > 0.0 && start + size <= 1.001;
    inside(h.x, h.w) && inside(h.y, h.h)
}

fn set<T: Clone + PartialEq>(field: &mut T, value: &Option<T>) -> bool {
    match value {
        Some(v) if v != field => {
            *field = v.clone();
            true
        }
        _ => false,
    }
}

fn apply_target(map: &mut ProjectMap, input: &SyncTarget, deleted: &Deleted, report: &mut SyncReport) {
    let index = match map.targets.iter().position(|t| t.key == input.key) {
        Some(index) => index,
        None if deleted.targets.contains(&input.key) => {
            report.kept_user_edits.push(format!("target {}: deleted by a person", input.key));
            return;
        }
        None => {
            let target = new_target(map, &input.key, &title_from_key(&input.key));
            map.targets.push(target);
            map.targets.len() - 1
        }
    };
    let target = &mut map.targets[index];
    let locked = target.locked_fields.clone();
    macro_rules! field {
        ($name:literal, $field:expr, $value:expr) => {
            let value = $value;
            if !locked.iter().any(|l| l == $name) {
                set(&mut $field, &value);
            } else if value.is_some_and(|v| v != $field) {
                report.kept_user_edits.push(format!("target {}: {}", input.key, $name));
            }
        };
    }
    field!("name", target.name, input.name.clone());
    field!("platform", target.platform, input.platform);
    field!("formFactor", target.form_factor, input.form_factor);
    field!("width", target.width, input.width.filter(|w| *w > 0));
    field!("height", target.height, input.height.filter(|h| *h > 0));
}

fn apply_group(map: &mut ProjectMap, input: &SyncGroup, deleted: &Deleted, report: &mut SyncReport) {
    // An existing group keeps its name and color, since a person may have changed them.
    if map.groups.iter().any(|g| g.key == input.key) {
        return;
    }
    if deleted.groups.contains(&input.key) {
        // Every screen in the group leads here, but it is worth saying only once.
        let note = format!("group {}: deleted by a person", input.key);
        if !report.kept_user_edits.contains(&note) {
            report.kept_user_edits.push(note);
        }
        return;
    }
    let name = input.name.clone().unwrap_or_else(|| title_from_key(&input.key));
    let mut group = new_group(map, &input.key, &name);
    set(&mut group.color, &input.color);
    map.groups.push(group);
}

fn apply_screens(map: &mut ProjectMap, input: &SyncInput, deleted: &Deleted, now: &str, report: &mut SyncReport) {
    let wanted: Vec<&SyncScreen> = input
        .screens
        .iter()
        .filter(|s| {
            let skip = deleted.screens.contains(&s.key);
            if skip {
                report.kept_user_edits.push(format!("{}: deleted by a person", s.key));
            }
            !skip
        })
        .collect();

    let mut added = HashSet::new();
    for s in &wanted {
        if let Some(group) = s.group.as_deref().filter(|g| !g.is_empty()) {
            apply_group(map, &SyncGroup { key: group.into(), name: None, color: None }, deleted, report);
        }
        if !map.screens.iter().any(|e| e.key == s.key) {
            map.screens.push(new_screen(&s.key, &title_from_key(&s.key), Actor::Agent, now));
            added.insert(s.key.clone());
        }
    }

    // Screens exist now, so parents can refer to any of them.
    let screen_ids: HashMap<String, String> = map.screens.iter().map(|s| (s.key.clone(), s.id.clone())).collect();
    let group_ids: HashMap<String, String> = map.groups.iter().map(|g| (g.key.clone(), g.id.clone())).collect();
    let target_ids: HashMap<String, String> = map.targets.iter().map(|t| (t.key.clone(), t.id.clone())).collect();

    for s in wanted {
        let Some(screen) = map.screens.iter_mut().find(|e| e.key == s.key) else { continue };
        let locked = screen.locked_fields.clone();
        let mut changed = false;
        let mut kept = vec![];
        // Applies a field unless a person edited it.
        macro_rules! field {
            ($name:literal, $field:expr, $value:expr) => {{
                let value = $value;
                if value.as_ref().is_some_and(|v| *v != $field) {
                    if locked.iter().any(|l| l == $name) {
                        kept.push($name);
                    } else {
                        changed |= set(&mut $field, &value);
                    }
                }
            }};
        }
        field!("title", screen.title, s.title.clone().filter(|t| !t.trim().is_empty()));
        field!("description", screen.description, s.description.clone());
        field!("kind", screen.kind, s.kind);
        field!("level", screen.level, s.level);
        field!("groupId", screen.group_id, s.group.as_ref().map(|g| group_ids.get(g).cloned()));
        field!("parentId", screen.parent_id, s.parent.as_ref().map(|p| screen_ids.get(p).cloned()));
        field!("route", screen.route, s.route.clone());
        field!("isEntry", screen.is_entry, s.is_entry);
        field!(
            "hiddenTargetIds",
            screen.hidden_target_ids,
            s.hidden_on.as_ref().map(|keys| keys.iter().filter_map(|k| target_ids.get(k).cloned()).collect::<Vec<_>>())
        );
        changed |= set(&mut screen.states, &s.states);
        changed |= set(&mut screen.source_files, &s.source_files);
        changed |= set(&mut screen.source_hash, &s.source_hash.clone().map(Some));
        report.kept_user_edits.extend(kept.iter().map(|field| format!("{}: {field}", s.key)));

        let restored = screen.lifecycle == Lifecycle::Removed;
        screen.lifecycle = Lifecycle::Active;
        // Once an agent knows a screen, a later full sync may flag it.
        screen.created_by = Actor::Agent;
        if changed || restored {
            screen.updated_at = now.into();
        }
        if added.contains(&s.key) {
            report.added.push(s.key.clone());
        } else if restored {
            report.restored.push(s.key.clone());
        } else if changed {
            report.updated.push(s.key.clone());
        }
    }

    if input.mode == SyncMode::Full {
        let sent: HashSet<&String> = input.screens.iter().map(|s| &s.key).collect();
        for screen in map
            .screens
            .iter_mut()
            .filter(|s| s.lifecycle == Lifecycle::Active && s.created_by == Actor::Agent && !sent.contains(&s.key))
        {
            screen.lifecycle = Lifecycle::Removed;
            screen.updated_at = now.into();
            report.removed.push(screen.key.clone());
        }
    }
}

fn apply_connections(map: &mut ProjectMap, input: &SyncInput, deleted: &Deleted, report: &mut SyncReport) {
    let screen_ids: HashMap<String, String> = map.screens.iter().map(|s| (s.key.clone(), s.id.clone())).collect();
    let screen_keys: HashMap<String, String> = map.screens.iter().map(|s| (s.id.clone(), s.key.clone())).collect();
    let target_ids: HashMap<String, String> = map.targets.iter().map(|t| (t.key.clone(), t.id.clone())).collect();
    let label = |c: &Connection| {
        let key = |id: &String| screen_keys.get(id).cloned().unwrap_or_default();
        format!("{} -> {} ({})", key(&c.from_id), key(&c.to_id), c.trigger)
    };

    // Every sync key in this request, to tell a renamed trigger from a second connection.
    let sent: HashSet<String> = input
        .connections
        .iter()
        .filter_map(|c| {
            let trigger = c.trigger.as_deref().unwrap_or_default();
            Some(connection_key(screen_ids.get(&c.from)?, screen_ids.get(&c.to)?, trigger))
        })
        .collect();
    let mut matched: HashSet<String> = HashSet::new();

    for c in &input.connections {
        // Missing ids mean a person deleted one of the screens; that is already reported.
        let (Some(from_id), Some(to_id)) = (screen_ids.get(&c.from), screen_ids.get(&c.to)) else { continue };
        let trigger = c.trigger.clone().unwrap_or_default();
        let sync_key = connection_key(from_id, to_id, &trigger);
        if deleted.connections.contains(&sync_key) {
            report.kept_user_edits.push(format!("{} -> {} ({trigger}): deleted by a person", c.from, c.to));
            continue;
        }
        let only_on: Option<Vec<String>> =
            c.only_on.as_ref().map(|keys| keys.iter().filter_map(|k| target_ids.get(k).cloned()).collect());
        if only_on.as_ref().is_some_and(Vec::is_empty) && c.only_on.as_ref().is_some_and(|keys| !keys.is_empty()) {
            // A person deleted every target it exists on. An empty list would mean "everywhere".
            report
                .kept_user_edits
                .push(format!("{} -> {} ({trigger}): its targets were deleted by a person", c.from, c.to));
            continue;
        }

        let existing = map.connections.iter().position(|e| e.sync_key == sync_key).or_else(|| {
            // In a full sync, one leftover connection between the same screens is the same one, reworded.
            let mut leftovers = map.connections.iter().enumerate().filter(|(_, e)| {
                e.from_id == *from_id
                    && e.to_id == *to_id
                    && e.lifecycle == Lifecycle::Active
                    && !sent.contains(&e.sync_key)
                    && !matched.contains(&e.id)
            });
            match (input.mode, leftovers.next(), leftovers.next()) {
                (SyncMode::Full, Some((index, _)), None) => Some(index),
                _ => None,
            }
        });
        let hotspots: BTreeMap<String, Hotspot> =
            c.hotspots.iter().flatten().filter_map(|(key, h)| Some((target_ids.get(key)?.clone(), *h))).collect();

        let Some(index) = existing else {
            let connection = Connection {
                id: new_id(),
                from_id: from_id.clone(),
                to_id: to_id.clone(),
                trigger,
                kind: c.kind.unwrap_or_default(),
                hotspots,
                target_ids: only_on.unwrap_or_default(),
                locked: false,
                lifecycle: Lifecycle::Active,
                sync_key,
            };
            matched.insert(connection.id.clone());
            report.added.push(label(&connection));
            map.connections.push(connection);
            continue;
        };

        let connection = &mut map.connections[index];
        matched.insert(connection.id.clone());
        connection.sync_key = sync_key;
        let new_hotspots = hotspots.iter().any(|(id, h)| connection.hotspots.get(id) != Some(h));
        if connection.locked {
            let differs = connection.trigger != trigger
                || c.kind.is_some_and(|k| k != connection.kind)
                || new_hotspots
                || only_on.is_some_and(|t| t != connection.target_ids);
            if differs {
                report.kept_user_edits.push(label(connection));
            }
            continue;
        }
        let mut changed = set(&mut connection.trigger, &Some(trigger));
        changed |= set(&mut connection.kind, &c.kind);
        changed |= new_hotspots;
        connection.hotspots.extend(hotspots);
        changed |= set(&mut connection.target_ids, &only_on);
        if connection.lifecycle == Lifecycle::Removed {
            connection.lifecycle = Lifecycle::Active;
            report.restored.push(label(connection));
        } else if changed {
            report.updated.push(label(connection));
        }
    }

    if input.mode == SyncMode::Full {
        for connection in map
            .connections
            .iter_mut()
            .filter(|c| c.lifecycle == Lifecycle::Active && !c.locked && !matched.contains(&c.id))
        {
            connection.lifecycle = Lifecycle::Removed;
            report.removed.push(label(connection));
        }
    }
}

pub(crate) fn is_stale(shot: &Shot, screen: &Screen) -> bool {
    matches!((&shot.source_hash, &screen.source_hash), (Some(a), Some(b)) if a != b)
}

pub(crate) fn fill_screenshot_status(map: &ProjectMap, report: &mut SyncReport) {
    let shots: HashSet<(&str, &str, &str)> =
        map.shots.iter().map(|s| (s.screen_id.as_str(), s.target_id.as_str(), s.state.as_str())).collect();
    for screen in map.screens.iter().filter(|s| s.lifecycle == Lifecycle::Active) {
        for target in map.targets.iter().filter(|t| !screen.hidden_target_ids.contains(&t.id)) {
            let has = |state: &str| shots.contains(&(screen.id.as_str(), target.id.as_str(), state));
            if !has("default") {
                report.missing_screenshots.push(format!("{}/{}", screen.key, target.key));
            }
            for state in screen.states.iter().filter(|s| s.key != "default" && !has(&s.key)) {
                report.missing_screenshots.push(format!("{}/{}/{}", screen.key, target.key, state.key));
            }
            for shot in map.shots.iter().filter(|s| s.screen_id == screen.id && s.target_id == target.id) {
                if is_stale(shot, screen) {
                    report.stale_screenshots.push(format!("{}/{}/{}", screen.key, target.key, shot.state));
                }
            }
        }
        let unlisted: BTreeSet<&str> = map
            .shots
            .iter()
            .filter(|s| s.screen_id == screen.id && s.state != "default")
            .map(|s| s.state.as_str())
            .filter(|state| !screen.states.iter().any(|s| s.key == *state))
            .collect();
        report.unlisted_states.extend(unlisted.iter().map(|state| format!("{}/{state}", screen.key)));
    }
}

/// The map in the format a sync accepts, sorted so a committed file has small diffs.
pub(crate) fn export(map: &ProjectMap) -> SyncInput {
    let target_key = |id: &String| map.targets.iter().find(|t| t.id == *id).map(|t| t.key.clone());
    // Removed screens are left out, so nothing may refer to them either.
    let screen_key = |id: &String| {
        map.screens.iter().find(|s| s.id == *id && s.lifecycle == Lifecycle::Active).map(|s| s.key.clone())
    };
    let some = |s: &String| (!s.is_empty()).then(|| s.clone());
    let some_list = |v: Vec<String>| (!v.is_empty()).then_some(v);

    let mut screens: Vec<SyncScreen> = map
        .screens
        .iter()
        .filter(|s| s.lifecycle == Lifecycle::Active)
        .map(|s| SyncScreen {
            key: s.key.clone(),
            title: Some(s.title.clone()),
            description: some(&s.description),
            kind: Some(s.kind),
            level: (s.level != ScreenLevel::Auto).then_some(s.level),
            group: s.group_id.as_ref().and_then(|id| map.groups.iter().find(|g| g.id == *id)).map(|g| g.key.clone()),
            parent: s.parent_id.as_ref().and_then(screen_key),
            route: some(&s.route),
            is_entry: s.is_entry.then_some(true),
            source_files: some_list(s.source_files.clone()),
            source_hash: s.source_hash.clone(),
            states: (!s.states.is_empty()).then(|| s.states.clone()),
            hidden_on: some_list(s.hidden_target_ids.iter().filter_map(target_key).collect()),
        })
        .collect();
    screens.sort_by(|a, b| a.key.cmp(&b.key));

    let mut connections: Vec<SyncConnection> = map
        .connections
        .iter()
        .filter(|c| c.lifecycle == Lifecycle::Active)
        .filter_map(|c| {
            Some(SyncConnection {
                from: screen_key(&c.from_id)?,
                to: screen_key(&c.to_id)?,
                trigger: some(&c.trigger),
                kind: Some(c.kind),
                hotspots: {
                    let hotspots: BTreeMap<_, _> =
                        c.hotspots.iter().filter_map(|(id, h)| Some((target_key(id)?, *h))).collect();
                    (!hotspots.is_empty()).then_some(hotspots)
                },
                only_on: some_list(c.target_ids.iter().filter_map(target_key).collect()),
            })
        })
        .collect();
    connections.sort_by(|a, b| (&a.from, &a.to, &a.trigger).cmp(&(&b.from, &b.to, &b.trigger)));

    SyncInput {
        mode: SyncMode::Full,
        dry_run: false,
        targets: map
            .targets
            .iter()
            .map(|t| SyncTarget {
                key: t.key.clone(),
                name: Some(t.name.clone()),
                platform: Some(t.platform),
                form_factor: Some(t.form_factor),
                width: Some(t.width),
                height: Some(t.height),
            })
            .collect(),
        groups: map
            .groups
            .iter()
            .map(|g| SyncGroup { key: g.key.clone(), name: Some(g.name.clone()), color: Some(g.color.clone()) })
            .collect(),
        screens,
        connections,
    }
}
