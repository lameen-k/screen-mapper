use std::io::Cursor;

use tempfile::TempDir;

use crate::Visitor;
use crate::model::*;
use crate::screenshots::ShotFilter;
use crate::{Destination, Error, ImageSize, ShotPlace, Store};

struct Fixture {
    store: Store,
    dir: TempDir,
    slug: String,
}

fn fixture() -> Fixture {
    let dir = tempfile::tempdir().unwrap();
    let store = Store::open(dir.path()).unwrap();
    let input = ProjectInput { name: Some("My App".into()), description: None };
    let slug = store.create_project(&input, vec![]).unwrap().slug;
    Fixture { store, dir, slug }
}

fn screen(key: &str) -> SyncScreen {
    SyncScreen { key: key.into(), ..Default::default() }
}

fn link(from: &str, to: &str, trigger: &str) -> SyncConnection {
    SyncConnection { from: from.into(), to: to.into(), trigger: Some(trigger.into()), ..Default::default() }
}

fn full(screens: Vec<SyncScreen>, connections: Vec<SyncConnection>) -> SyncInput {
    SyncInput { mode: SyncMode::Full, screens, connections, ..Default::default() }
}

/// The default screenshot of a screen on the iPhone.
fn on(screen: &str) -> ShotPlace<'_> {
    ShotPlace { screen, target: "iphone", state: "" }
}

fn png(width: u32, height: u32) -> Vec<u8> {
    let mut out = Cursor::new(vec![]);
    image::DynamicImage::new_rgb8(width, height).write_to(&mut out, image::ImageFormat::Png).unwrap();
    out.into_inner()
}

impl Fixture {
    fn sync(&self, input: &SyncInput) -> SyncReport {
        self.store.sync(&self.slug, input).unwrap()
    }
    fn map(&self) -> ProjectMap {
        self.store.map(&self.slug).unwrap()
    }
    fn screen(&self, key: &str) -> Screen {
        self.map().screens.into_iter().find(|s| s.key == key).unwrap()
    }
    fn image_count(&self) -> usize {
        std::fs::read_dir(self.dir.path().join("images")).unwrap().count()
    }
}

#[test]
fn sync_builds_a_map_and_is_repeatable() {
    let f = fixture();
    let input = full(
        vec![
            SyncScreen { group: Some("auth".into()), ..screen("sign-in") },
            SyncScreen { parent: Some("sign-in".into()), ..screen("home") },
        ],
        vec![link("sign-in", "home", "Tap Sign in")],
    );
    let report = f.sync(&input);
    assert_eq!(report.added.len(), 3);
    assert_eq!(report.missing_screenshots, ["sign-in/iphone", "home/iphone"]);
    let map = f.map();
    assert_eq!(map.groups[0].name, "Auth");
    assert_eq!(f.screen("sign-in").title, "Sign in");
    assert_eq!(f.screen("home").parent_id, Some(f.screen("sign-in").id));

    let again = f.sync(&input);
    assert!(again.added.is_empty() && again.updated.is_empty() && again.removed.is_empty());
}

#[test]
fn sync_keeps_what_people_edited() {
    let f = fixture();
    let input = full(
        vec![SyncScreen { title: Some("Home".into()), ..screen("home") }, screen("detail")],
        vec![link("home", "detail", "Tap row")],
    );
    f.sync(&input);
    let home = f.screen("home");
    let edit = ScreenInput { title: Some("Trail feed".into()), notes: Some("Mine".into()), ..Default::default() };
    f.store.update_screen(&home.id, &edit).unwrap();
    f.store
        .set_positions(
            &f.slug,
            &[ScreenPosition { screen_id: home.id.clone(), x: Some(10.0), y: Some(20.0), simplified: false }],
        )
        .unwrap();
    let connection = f.map().connections[0].clone();
    let edit = ConnectionInput { trigger: Some("Open a trail".into()), ..Default::default() };
    f.store.update_connection(&connection.id, &edit).unwrap();

    let report = f.sync(&input);
    assert_eq!(report.kept_user_edits.len(), 2);
    let home = f.screen("home");
    assert_eq!((home.title.as_str(), home.notes.as_str(), home.x), ("Trail feed", "Mine", Some(10.0)));
    let connections = f.map().connections;
    assert_eq!(connections.len(), 1, "an edited trigger must not create a duplicate");
    assert_eq!(connections[0].trigger, "Open a trail");
}

#[test]
fn full_sync_flags_and_restores_but_never_deletes() {
    let f = fixture();
    let both = full(vec![screen("a"), screen("b")], vec![link("a", "b", "Tap")]);
    f.sync(&both);
    let report = f.sync(&full(vec![screen("a")], vec![]));
    assert_eq!(report.removed, ["b", "a -> b (Tap)"]);
    assert_eq!(f.screen("b").lifecycle, Lifecycle::Removed);

    assert_eq!(f.sync(&both).restored, ["b", "a -> b (Tap)"]);
    let partial = SyncInput { screens: vec![screen("a")], ..Default::default() };
    assert!(f.sync(&partial).removed.is_empty());
    assert_eq!(f.screen("b").lifecycle, Lifecycle::Active);
}

#[test]
fn sync_leaves_screens_people_created_or_restored() {
    let f = fixture();
    f.store.create_screen(&f.slug, &ScreenInput { title: Some("Idea".into()), ..Default::default() }).unwrap();
    f.sync(&full(vec![screen("a"), screen("b")], vec![]));
    f.sync(&full(vec![screen("a")], vec![]));
    let restore = ScreenInput { lifecycle: Some(Lifecycle::Active), ..Default::default() };
    f.store.update_screen(&f.screen("b").id, &restore).unwrap();
    assert!(f.sync(&full(vec![screen("a")], vec![])).removed.is_empty());
}

#[test]
fn sync_does_not_bring_back_what_people_deleted() {
    let f = fixture();
    let input = full(vec![screen("a"), screen("b"), screen("c")], vec![link("a", "b", "Tap"), link("a", "c", "Tap")]);
    f.sync(&input);
    f.store.delete_screen(&f.screen("c").id).unwrap();
    f.store.delete_connection(&f.map().connections[0].id).unwrap();
    let report = f.sync(&input);
    assert!(report.added.is_empty());
    assert_eq!(report.kept_user_edits.len(), 2);
    assert_eq!((f.map().screens.len(), f.map().connections.len()), (2, 0));
}

#[test]
fn clearing_out_a_flagged_screen_does_not_block_its_return() {
    let f = fixture();
    f.sync(&full(vec![screen("a"), screen("b")], vec![]));
    f.sync(&full(vec![screen("a")], vec![]));
    f.store.delete_screen(&f.screen("b").id).unwrap();
    assert_eq!(f.sync(&full(vec![screen("a"), screen("b")], vec![])).added, ["b"]);
}

#[test]
fn reworded_trigger_updates_the_same_connection() {
    let f = fixture();
    let screens = || vec![screen("a"), screen("b")];
    f.sync(&full(screens(), vec![link("a", "b", "Tap login")]));
    let id = f.map().connections[0].id.clone();
    let report = f.sync(&full(screens(), vec![link("a", "b", "Tap Log in button")]));
    assert_eq!((report.updated.len(), report.added.len(), report.removed.len()), (1, 0, 0));
    assert_eq!(f.map().connections[0].id, id);
}

#[test]
fn bad_sync_lists_every_problem_and_saves_nothing() {
    let f = fixture();
    let input = full(
        vec![screen("a"), screen("a"), SyncScreen { hidden_on: Some(vec!["watch".into()]), ..screen("b") }],
        vec![link("a", "nowhere", "Tap")],
    );
    let error = f.store.sync(&f.slug, &input).unwrap_err().to_string();
    for part in ["listed twice", "unknown target `watch`", "unknown screen `nowhere`"] {
        assert!(error.contains(part), "{error}");
    }
    assert!(f.map().screens.is_empty());

    let looped = full(
        vec![
            SyncScreen { parent: Some("b".into()), ..screen("a") },
            SyncScreen { parent: Some("a".into()), ..screen("b") },
        ],
        vec![],
    );
    assert!(matches!(f.store.sync(&f.slug, &looped), Err(Error::Invalid(_))));
    assert!(f.map().screens.is_empty());
}

#[test]
fn dry_run_changes_nothing() {
    let f = fixture();
    let report = f.sync(&SyncInput { dry_run: true, screens: vec![screen("a")], ..Default::default() });
    assert_eq!(report.added, ["a"]);
    assert!(f.map().screens.is_empty());
}

#[test]
fn screenshots_go_stale_when_source_changes() {
    let f = fixture();
    let with_hash = |hash: &str| full(vec![SyncScreen { source_hash: Some(hash.into()), ..screen("a") }], vec![]);
    f.sync(&with_hash("one"));
    let shot = f.store.put_shot(&f.slug, Actor::Agent, on("a"), None, &png(1200, 2600)).unwrap();
    assert_eq!((shot.width, shot.stale), (1200, false));
    assert_eq!(f.sync(&with_hash("two")).stale_screenshots, ["a/iphone/default"]);
    assert!(f.map().shots[0].stale);

    let replaced = f.store.put_shot(&f.slug, Actor::Agent, on("a"), None, &png(600, 1300)).unwrap();
    assert_eq!((replaced.id.as_str(), replaced.stale), (shot.id.as_str(), false));
    assert_eq!(f.image_count(), 4, "the replaced files stay while it can be undone");

    let (thumb, mime) = f.store.shot_file(&shot.id, ImageSize::Thumb).unwrap();
    assert_eq!(mime, "image/jpeg");
    assert_eq!(image::open(thumb).unwrap().width(), 480);
    f.store.delete_project(&f.slug).unwrap();
    assert_eq!(f.image_count(), 0);
}

#[test]
fn rejects_files_that_are_not_images() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    let result = f.store.put_shot(&f.slug, Actor::Agent, on("a"), None, b"<svg></svg>");
    assert!(matches!(result, Err(Error::Invalid(_))));
    assert_eq!(f.image_count(), 0);
}

#[test]
fn deleting_a_target_does_not_widen_its_connections() {
    let f = fixture();
    let tablet = SyncTarget { key: "ipad".into(), ..Default::default() };
    let only_ipad = SyncConnection { only_on: Some(vec!["ipad".into()]), ..link("a", "b", "Tap") };
    f.sync(&SyncInput { targets: vec![tablet], ..full(vec![screen("a"), screen("b")], vec![only_ipad]) });
    let ipad = f.map().targets.into_iter().find(|t| t.key == "ipad").unwrap();
    f.store.delete_target(&ipad.id).unwrap();
    assert!(f.map().connections.is_empty());
    let last = f.map().targets[0].id.clone();
    assert!(matches!(f.store.delete_target(&last), Err(Error::Conflict(_))));
}

#[test]
fn export_can_be_synced_into_a_new_project() {
    let f = fixture();
    f.sync(&full(
        vec![SyncScreen { group: Some("main".into()), is_entry: Some(true), ..screen("b") }, screen("a")],
        vec![link("b", "a", "Tap")],
    ));
    let export = f.store.export(&f.slug).unwrap();
    assert_eq!(export.screens[0].key, "a", "sorted by key");
    let copy = f.store.create_project(&ProjectInput { name: Some("My App".into()), ..Default::default() }, vec![]);
    let slug = copy.unwrap().slug;
    assert_eq!(slug, "my-app-2");
    f.store.sync(&slug, &export).unwrap();
    let json = |e: SyncInput| serde_json::to_string(&e).unwrap();
    assert_eq!(json(f.store.export(&slug).unwrap()), json(export));
}

#[test]
fn data_survives_reopening() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    let reopened = Store::open(f.dir.path()).unwrap();
    assert_eq!(reopened.map(&f.slug).unwrap().screens.len(), 1);
}

#[test]
fn a_target_key_is_enough_to_describe_a_device() {
    let f = fixture();
    let targets = ["ipad", "android-phone"].map(|key| SyncTarget { key: key.into(), ..Default::default() });
    f.sync(&SyncInput { targets: targets.into(), ..Default::default() });
    let map = f.map();
    let ipad = &map.targets[1];
    assert_eq!((ipad.name.as_str(), ipad.platform, ipad.form_factor), ("iPad", Platform::Ios, FormFactor::Tablet));
    assert_eq!((map.targets[2].platform, map.targets[2].width), (Platform::Android, 412));
}

#[test]
fn hotspots_are_kept_per_target() {
    let f = fixture();
    let area = |x: f64| Hotspot { x, y: 0.1, w: 0.2, h: 0.1 };
    let with = |target: &str, x: f64| SyncInput {
        targets: vec![SyncTarget { key: "ipad".into(), ..Default::default() }],
        connections: vec![SyncConnection {
            hotspots: Some([(target.into(), area(x))].into()),
            ..link("a", "b", "Tap")
        }],
        screens: vec![screen("a"), screen("b")],
        ..Default::default()
    };
    f.sync(&with("iphone", 0.1));
    f.sync(&with("ipad", 0.7));
    let map = f.map();
    let [iphone, ipad] = [&map.targets[0].id, &map.targets[1].id];
    let connection = &map.connections[0];
    assert_eq!((connection.hotspots[iphone].x, connection.hotspots[ipad].x), (0.1, 0.7));

    let clear = ConnectionInput { hotspots: Some([(iphone.clone(), None)].into()), ..Default::default() };
    let hotspots = f.store.update_connection(&connection.id, &clear).unwrap().hotspots;
    assert_eq!(hotspots.keys().collect::<Vec<_>>(), [ipad]);
    assert!(f.store.sync(&f.slug, &with("ipad", 0.95)).is_err(), "it would pass the edge");
}

fn title(text: &str) -> ScreenInput {
    ScreenInput { title: Some(text.into()), ..Default::default() }
}

#[test]
fn undo_and_redo_walk_through_a_persons_edits() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    let id = f.screen("a").id;
    f.store.update_screen(&id, &title("One")).unwrap();
    f.store.update_screen(&id, &title("Two")).unwrap();

    f.store.undo(&f.slug, None).unwrap();
    assert_eq!(f.screen("a").title, "One");
    f.store.undo(&f.slug, None).unwrap();
    assert_eq!((f.screen("a").title.as_str(), f.screen("a").locked_fields.len()), ("A", 0));
    assert!(f.store.undo(&f.slug, None).is_err(), "the agent's sync is not undone by accident");

    f.store.redo(&f.slug, None).unwrap();
    assert_eq!(f.screen("a").title, "One");
    f.store.update_screen(&id, &title("Three")).unwrap();
    assert!(f.store.redo(&f.slug, None).is_err(), "a new edit ends redo");
}

#[test]
fn undoing_a_deletion_brings_everything_back() {
    let f = fixture();
    let input = full(vec![screen("a"), screen("b")], vec![link("a", "b", "Tap")]);
    f.sync(&input);
    let shot = f.store.put_shot(&f.slug, Actor::Agent, on("b"), None, &png(100, 200)).unwrap();
    f.store.delete_screen(&f.screen("b").id).unwrap();
    assert_eq!((f.map().screens.len(), f.map().connections.len(), f.map().shots.len()), (1, 0, 0));

    let undone = f.store.undo(&f.slug, None).unwrap();
    assert_eq!(undone.entries.len(), 3);
    assert_eq!((f.map().screens.len(), f.map().connections.len()), (2, 1));
    assert!(f.store.shot_file(&shot.id, ImageSize::Full).is_ok());
    assert!(f.sync(&input).kept_user_edits.is_empty(), "syncs may touch it again");
}

#[test]
fn undo_keeps_later_changes_to_other_fields() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    f.store.update_screen(&f.screen("a").id, &title("Mine")).unwrap();
    f.sync(&full(vec![SyncScreen { route: Some("/a".into()), ..screen("a") }], vec![]));
    f.store.undo(&f.slug, None).unwrap();
    assert_eq!((f.screen("a").title.as_str(), f.screen("a").route.as_str()), ("A", "/a"));
}

#[test]
fn undo_refuses_to_break_the_map() {
    let f = fixture();
    let group = f.store.create_group(&f.slug, &GroupInput { name: Some("G".into()), ..Default::default() }).unwrap();
    let added = f.store.changes(&f.slug).unwrap()[0].id.clone();
    let input = ScreenInput { group_id: Some(group.id), ..title("In group") };
    f.store.create_screen(&f.slug, &input).unwrap();
    assert!(matches!(f.store.undo(&f.slug, Some(&added)), Err(Error::Conflict(_))));
    assert_eq!(f.map().groups.len(), 1, "nothing was half undone");
}

#[test]
fn history_says_what_a_sync_did() {
    let f = fixture();
    f.sync(&full(vec![screen("a"), screen("b")], vec![link("a", "b", "Tap")]));
    let next = full(vec![SyncScreen { route: Some("/a".into()), ..screen("a") }, screen("c")], vec![]);
    f.sync(&next);
    let change = f.store.changes(&f.slug).unwrap().remove(0);
    assert_eq!((change.actor, change.kind), (Actor::Agent, ChangeKind::Sync));
    let found = |name: &str| change.entries.iter().find(|e| e.name == name).map(|e| (e.action, e.fields.clone()));
    assert_eq!(found("A"), Some((ChangeAction::Changed, vec!["route".into()])));
    assert_eq!(found("B"), Some((ChangeAction::Removed, vec![])));
    assert_eq!(found("C"), Some((ChangeAction::Added, vec![])));
    assert_eq!(found("A → B"), Some((ChangeAction::Removed, vec![])));

    f.sync(&next);
    assert_eq!(f.store.changes(&f.slug).unwrap().len(), 2, "a sync that changes nothing is not a step");
    f.store.undo(&f.slug, Some(&change.id)).unwrap();
    assert_eq!((f.screen("b").lifecycle, f.map().screens.len()), (Lifecycle::Active, 2));
}

#[test]
fn an_agents_uploads_are_one_step() {
    let f = fixture();
    f.sync(&full(vec![screen("a"), screen("b")], vec![]));
    for key in ["a", "b", "a"] {
        f.store.put_shot(&f.slug, Actor::Agent, on(key), None, &png(10, 20)).unwrap();
    }
    let changes = f.store.changes(&f.slug).unwrap();
    assert_eq!((changes.len(), changes[0].entries.len()), (2, 2));
    f.store.undo(&f.slug, Some(&changes[0].id)).unwrap();
    assert!(f.map().shots.is_empty());
}

#[test]
fn old_history_is_forgotten_with_its_files() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    let shot = f.store.put_shot(&f.slug, Actor::User, on("a"), None, &png(10, 20)).unwrap();
    f.store.delete_shot(&shot.id).unwrap();
    assert_eq!(f.image_count(), 2);
    let id = f.screen("a").id;
    for n in 0..301 {
        f.store.update_screen(&id, &title(&format!("Title {n}"))).unwrap();
    }
    assert_eq!((f.store.changes(&f.slug).unwrap().len(), f.image_count()), (300, 0));
}

#[test]
fn data_from_the_first_version_still_opens() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    let Fixture { store, dir, slug } = f;
    drop(store);
    let db = rusqlite::Connection::open(dir.path().join("screen-mapper.db")).unwrap();
    db.execute_batch(
        "DROP TABLE agents; DROP TABLE settings; DROP TABLE change_items; DROP TABLE changes; PRAGMA user_version = 1;",
    )
    .unwrap();
    drop(db);

    let store = Store::open(dir.path()).unwrap();
    let id = store.map(&slug).unwrap().screens[0].id.clone();
    store.update_screen(&id, &title("New")).unwrap();
    store.undo(&slug, None).unwrap();
    assert_eq!(store.map(&slug).unwrap().screens[0].title, "A");
}

#[test]
fn a_persons_level_and_each_flows_positions_are_kept() {
    let f = fixture();
    let input = full(vec![SyncScreen { level: Some(ScreenLevel::Main), ..screen("scan") }], vec![]);
    f.sync(&input);
    assert_eq!(f.screen("scan").level, ScreenLevel::Main);
    let id = f.screen("scan").id;
    f.store.update_screen(&id, &ScreenInput { level: Some(ScreenLevel::Detail), ..Default::default() }).unwrap();
    assert_eq!(f.sync(&input).kept_user_edits, ["scan: level"]);
    assert_eq!(f.store.export(&f.slug).unwrap().screens[0].level, Some(ScreenLevel::Detail));

    let place =
        |x: f64, simplified: bool| ScreenPosition { screen_id: id.clone(), x: Some(x), y: Some(0.0), simplified };
    f.store.set_positions(&f.slug, &[place(1.0, false), place(2.0, true)]).unwrap();
    assert_eq!((f.screen("scan").x, f.screen("scan").simple_x), (Some(1.0), Some(2.0)));
}

fn state(key: &str) -> ScreenState {
    ScreenState { key: key.into(), ..Default::default() }
}

#[test]
fn states_keep_their_order_and_ask_for_screenshots() {
    let f = fixture();
    let tour = |states: Option<Vec<ScreenState>>| full(vec![SyncScreen { states, ..screen("tour") }], vec![]);
    let next = ScreenState { title: "Loans".into(), trigger: "Tap Next".into(), ..state("loans") };
    let report = f.sync(&tour(Some(vec![state("default"), next.clone(), state("book")])));
    assert_eq!(report.missing_screenshots, ["tour/iphone", "tour/iphone/loans", "tour/iphone/book"]);
    assert_eq!(f.screen("tour").states[1], next);

    for state in ["loans", "extra"] {
        let place = ShotPlace { state, ..on("tour") };
        f.store.put_shot(&f.slug, Actor::Agent, place, None, &png(10, 20)).unwrap();
    }
    let report = f.sync(&tour(None));
    assert!(report.updated.is_empty(), "leaving states out keeps them");
    assert_eq!(report.missing_screenshots, ["tour/iphone", "tour/iphone/book"]);
    assert_eq!(report.unlisted_states, ["tour/extra"]);
    assert_eq!(f.store.export(&f.slug).unwrap().screens[0].states.as_ref().unwrap().len(), 3);

    assert_eq!(f.sync(&tour(Some(vec![]))).updated, ["tour"]);
    assert_eq!(f.map().shots.len(), 2, "a sync never deletes screenshots");
}

#[test]
fn bad_states_are_refused() {
    let f = fixture();
    let states = Some(vec![state("Step 1"), state("a"), state("a")]);
    let error = f.store.sync(&f.slug, &full(vec![SyncScreen { states, ..screen("tour") }], vec![])).unwrap_err();
    assert!(error.to_string().contains("state `Step 1`") && error.to_string().contains("`a` twice"), "{error}");
}

#[test]
fn screens_saved_before_states_still_open() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    let mut saved = serde_json::to_value(f.screen("a")).unwrap();
    saved.as_object_mut().unwrap().remove("states");
    assert!(serde_json::from_value::<Screen>(saved).unwrap().states.is_empty());
}

fn target(key: &str) -> SyncTarget {
    SyncTarget { key: key.into(), ..Default::default() }
}

#[test]
fn sync_keeps_a_persons_edits_to_targets() {
    let f = fixture();
    let sent = SyncTarget { name: Some("iPhone".into()), width: Some(393), height: Some(852), ..target("iphone") };
    let input = SyncInput { targets: vec![sent], ..Default::default() };
    f.sync(&input);
    let edit = TargetInput { name: Some("My phone".into()), width: Some(400), ..Default::default() };
    f.store.update_target(&f.map().targets[0].id, &edit).unwrap();

    let report = f.sync(&input);
    assert_eq!(report.kept_user_edits, ["target iphone: name", "target iphone: width"]);
    let kept = f.map().targets.remove(0);
    assert_eq!((kept.name.as_str(), kept.width, kept.height), ("My phone", 400, 852));

    let taller = SyncTarget { height: Some(900), ..target("iphone") };
    f.sync(&SyncInput { targets: vec![taller], ..Default::default() });
    assert_eq!(f.map().targets[0].height, 900, "fields nobody edited still follow the agent");
}

#[test]
fn sync_does_not_bring_back_deleted_targets_and_groups() {
    let f = fixture();
    let only_ipad = SyncConnection { only_on: Some(vec!["ipad".into()]), ..link("a", "b", "Drag") };
    let input = SyncInput {
        targets: vec![target("iphone"), target("ipad")],
        groups: vec![SyncGroup { key: "main".into(), name: None, color: None }],
        ..full(
            vec![
                SyncScreen { group: Some("main".into()), ..screen("a") },
                SyncScreen { group: Some("main".into()), hidden_on: Some(vec!["ipad".into()]), ..screen("b") },
            ],
            vec![only_ipad],
        )
    };
    f.sync(&input);
    let map = f.map();
    f.store.delete_target(&map.targets.iter().find(|t| t.key == "ipad").unwrap().id).unwrap();
    f.store.delete_group(&map.groups[0].id).unwrap();

    let report = f.sync(&input);
    let map = f.map();
    assert_eq!((map.targets.len(), map.groups.len()), (1, 0));
    assert!(map.connections.is_empty(), "a connection only the deleted target had must not appear everywhere");
    for note in ["target ipad: deleted by a person", "group main: deleted by a person"] {
        assert_eq!(report.kept_user_edits.iter().filter(|k| *k == note).count(), 1, "{note}");
    }

    let again = TargetInput { name: Some("iPad".into()), key: Some("ipad".into()), ..Default::default() };
    f.store.create_target(&f.slug, &again).unwrap();
    f.sync(&input);
    assert_eq!(f.map().connections.len(), 1, "a person who adds it again wants it back");
}

#[test]
fn undoing_a_deleted_group_lets_a_sync_use_it_again() {
    let f = fixture();
    let input = full(vec![SyncScreen { group: Some("main".into()), ..screen("a") }], vec![]);
    f.sync(&input);
    f.store.delete_group(&f.map().groups[0].id).unwrap();
    f.sync(&input);
    f.store.undo(&f.slug, None).unwrap();
    let report = f.sync(&input);
    assert!(report.kept_user_edits.is_empty(), "{:?}", report.kept_user_edits);
    assert_eq!(f.map().groups.len(), 1);
}

#[test]
fn undo_never_leaves_two_items_with_one_key() {
    let f = fixture();
    let input = GroupInput { name: Some("Main".into()), ..Default::default() };
    let first = f.store.create_group(&f.slug, &input).unwrap();
    f.store.delete_group(&first.id).unwrap();
    let deletion = f.store.changes(&f.slug).unwrap()[0].id.clone();
    f.store.create_group(&f.slug, &input).unwrap();
    assert!(matches!(f.store.undo(&f.slug, Some(&deletion)), Err(Error::Conflict(_))));

    let input = TargetInput { name: Some("Fold".into()), ..Default::default() };
    let first = f.store.create_target(&f.slug, &input).unwrap();
    f.store.delete_target(&first.id).unwrap();
    let deletion = f.store.changes(&f.slug).unwrap()[0].id.clone();
    f.store.create_target(&f.slug, &input).unwrap();
    assert!(matches!(f.store.undo(&f.slug, Some(&deletion)), Err(Error::Conflict(_))));
}

#[test]
fn renaming_a_project_can_be_undone() {
    let f = fixture();
    f.store.create_group(&f.slug, &GroupInput { name: Some("Main".into()), ..Default::default() }).unwrap();
    let edit = ProjectInput { name: Some("Better name".into()), description: Some("What it does".into()) };
    f.store.update_project(&f.slug, &edit).unwrap();

    let undone = f.store.undo(&f.slug, None).unwrap();
    assert_eq!((undone.entries[0].item, undone.entries[0].name.as_str()), (ItemKind::Project, "Better name"));
    let map = f.map();
    assert_eq!((map.project.name.as_str(), map.project.description.as_str()), ("My App", ""));
    assert_eq!(map.groups.len(), 1, "the edit before it stays");
    f.store.redo(&f.slug, None).unwrap();
    assert_eq!(f.map().project.name, "Better name");
}

#[test]
fn an_export_never_refers_to_a_removed_screen() {
    let f = fixture();
    let child = SyncScreen { parent: Some("a".into()), ..screen("b") };
    f.sync(&full(vec![screen("a"), child], vec![]));
    f.sync(&full(vec![screen("b")], vec![]));
    let export = f.store.export(&f.slug).unwrap();
    let copy = ProjectInput { name: Some("Copy".into()), description: None };
    let copy = f.store.create_project(&copy, vec![]).unwrap();
    f.store.sync(&copy.slug, &export).unwrap();
    assert_eq!(f.store.map(&copy.slug).unwrap().screens.len(), 1);
}

#[test]
fn the_sample_app_opens_complete() {
    let f = fixture();
    let sample = f.store.create_sample().unwrap();
    let map = f.store.map(&sample.slug).unwrap();
    assert_eq!((map.screens.len(), map.targets.len(), map.shots.len()), (48, 3, 147));
    let status = f.store.screenshot_status(&sample.slug).unwrap();
    assert!(!status.missing_screenshots.is_empty() && !status.stale_screenshots.is_empty());
    assert!(map.shots.iter().all(|s| f.store.shot_file(&s.id, ImageSize::Thumb).is_ok()));
    assert!(f.store.changes(&sample.slug).unwrap().is_empty(), "it starts without a history");
    assert_eq!(f.store.create_sample().unwrap().slug, "trailhead-2");
}

/// A project that uses everything an export has to carry.
fn rich_project(f: &Fixture) {
    f.sync(&SyncInput {
        targets: vec![target("iphone"), target("ipad")],
        ..full(
            vec![
                SyncScreen { group: Some("main".into()), states: Some(vec![state("empty")]), ..screen("home") },
                SyncScreen { parent: Some("home".into()), hidden_on: Some(vec!["ipad".into()]), ..screen("detail") },
                screen("gone"),
            ],
            vec![
                SyncConnection {
                    hotspots: Some([("iphone".to_string(), Hotspot { x: 0.1, y: 0.2, w: 0.3, h: 0.1 })].into()),
                    only_on: Some(vec!["iphone".into()]),
                    ..link("home", "detail", "Tap a row")
                },
                link("detail", "home", "Swipe"),
            ],
        )
    });
    let edit = ScreenInput { notes: Some("Ask Ana".into()), ..title("Start") };
    f.store.update_screen(&f.screen("home").id, &edit).unwrap();
    let place = ScreenPosition { screen_id: f.screen("home").id, x: Some(5.0), y: Some(6.0), simplified: false };
    f.store.set_positions(&f.slug, &[place]).unwrap();
    f.store.delete_screen(&f.screen("gone").id).unwrap();
    let swipe = f.map().connections.into_iter().find(|c| c.trigger == "Swipe").unwrap();
    f.store.delete_connection(&swipe.id).unwrap();
    f.store.put_shot(&f.slug, Actor::User, on("home"), None, &png(30, 60)).unwrap();
    f.store.put_shot(&f.slug, Actor::User, ShotPlace { state: "empty", ..on("home") }, None, &png(31, 60)).unwrap();
}

fn export_to(from: &Fixture, to: &Store) -> tempfile::NamedTempFile {
    let mut incoming = to.incoming_file().unwrap();
    std::io::copy(&mut from.store.export_file(&from.slug).unwrap().1, &mut incoming).unwrap();
    incoming
}

#[test]
fn a_project_moves_to_another_computer_complete() {
    let (old, new) = (fixture(), fixture());
    rich_project(&old);
    let project = new.store.import_file(&export_to(&old, &new.store)).unwrap();
    assert_eq!((project.name.as_str(), project.slug.as_str()), ("My App", "my-app-2"), "beside the one that was there");
    assert_eq!(new.map().screens.len(), 0, "which stays as it was");

    let moved = Fixture { slug: project.slug, ..new };
    let as_json = |f: &Fixture| serde_json::to_value(f.store.export(&f.slug).unwrap()).unwrap();
    assert_eq!(as_json(&moved), as_json(&old));
    let home = moved.screen("home");
    assert_eq!((home.notes.as_str(), home.x, home.locked_fields), ("Ask Ana", Some(5.0), vec!["title".to_string()]));
    let shots = moved.map().shots;
    assert_eq!(shots.len(), 2);
    for (shot, before) in shots.iter().zip(old.map().shots) {
        assert_ne!(shot.id, before.id);
        assert!(moved.store.shot_file(&shot.id, ImageSize::Thumb).is_ok());
    }
    let (path, _) = moved.store.shot_file(&shots[0].id, ImageSize::Full).unwrap();
    assert_eq!(std::fs::read(path).unwrap(), png(30, 60), "the original file, byte for byte");

    // A sync knows every item again, and what a person deleted stays deleted.
    let again = full(
        vec![SyncScreen { title: Some("Home".into()), ..screen("home") }, screen("detail"), screen("gone")],
        vec![link("home", "detail", "Tap a row"), link("detail", "home", "Swipe")],
    );
    let report = moved.sync(&again);
    assert!(report.added.is_empty(), "{:?}", report.added);
    assert_eq!(report.kept_user_edits.len(), 3, "{:?}", report.kept_user_edits);
}

#[test]
fn a_file_can_be_imported_twice() {
    let f = fixture();
    rich_project(&f);
    let file = export_to(&f, &f.store);
    let slugs = [f.store.import_file(&file).unwrap().slug, f.store.import_file(&file).unwrap().slug];
    assert_eq!(slugs, ["my-app-2", "my-app-3"]);
    assert_eq!(f.image_count(), 12, "each has files of its own");
    f.store.delete_project("my-app-2").unwrap();
    assert!(f.store.map("my-app-3").unwrap().shots.iter().all(|s| f.store.shot_file(&s.id, ImageSize::Full).is_ok()));
}

/// Writes a zip with these entries, as someone who wants to cause trouble might.
fn crafted(f: &Fixture, entries: &[(&str, &[u8])]) -> tempfile::NamedTempFile {
    use std::io::Write;
    let incoming = f.store.incoming_file().unwrap();
    let mut zip = zip::ZipWriter::new(incoming.reopen().unwrap());
    for (name, bytes) in entries {
        zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(bytes).unwrap();
    }
    zip.finish().unwrap();
    incoming
}

#[test]
fn bad_files_are_refused_and_leave_nothing_behind() {
    let f = fixture();
    rich_project(&f);
    let images = f.image_count();
    let good = |change: &dyn Fn(&mut serde_json::Value)| {
        let mut map = serde_json::to_value(f.map()).unwrap();
        change(&mut map);
        serde_json::to_vec(&serde_json::json!({ "format": 1, "map": map, "deleted": [] })).unwrap()
    };
    let refused = |entries: &[(&str, &[u8])], reason: &str| {
        let message = f.store.import_file(&crafted(&f, entries)).unwrap_err().to_string();
        assert!(message.contains(reason), "{message}");
    };
    refused(&[("readme.txt", b"hello")], "not a Screen Mapper project");
    refused(&[("project.json", br#"{"format": 2, "other": true}"#)], "newer version");
    refused(&[("project.json", br#"{"format": 1}"#)], "could not be read");
    refused(&[("project.json", &good(&|_| {}))], "a screenshot is missing");
    refused(&[("project.json", &good(&|m| m["screens"][0]["groupId"] = "nowhere".into()))], "do not fit together");
    refused(&[("project.json", &good(&|m| m["targets"][0]["width"] = 0.into()))], "a target is not valid");
    refused(&[("project.json", &good(&|m| m["shots"][0]["id"] = m["project"]["id"].clone()))], "the same id");

    // The first screenshot is fine and the second is not an image.
    let ids: Vec<String> = f.map().shots.iter().map(|s| format!("images/{}.png", s.id)).collect();
    let project = good(&|_| {});
    refused(&[("project.json", &project), (&ids[0], &png(9, 9)), (&ids[1], b"<svg/>")], "PNG, JPEG or WebP");

    let mut text = f.store.incoming_file().unwrap();
    std::io::Write::write_all(&mut text, b"not a zip").unwrap();
    assert!(matches!(f.store.import_file(&text), Err(Error::Invalid(_))));
    drop(text);
    assert_eq!((f.store.projects().unwrap().len(), f.image_count()), (1, images));
    let left = std::fs::read_dir(f.dir.path())
        .unwrap()
        .filter(|e| e.as_ref().unwrap().file_name().to_string_lossy().starts_with("incoming-"));
    assert_eq!(left.count(), 0);
}

#[test]
fn everything_is_copied_to_another_folder() {
    let app = fixture();
    app.sync(&full(vec![screen("home"), screen("trail")], vec![link("home", "trail", "Tap")]));
    let shot = app.store.put_shot(&app.slug, Actor::User, on("home"), None, &png(30, 60)).unwrap();
    let place = tempfile::tempdir().unwrap();
    // Finder's own file does not count as something in it.
    std::fs::write(place.path().join(".DS_Store"), "x").unwrap();
    let folder = place.path().canonicalize().unwrap();
    assert_eq!(app.store.destination(place.path()).unwrap(), Destination::New { folder: folder.clone() });

    let copy = app.store.copy_to(&folder).unwrap();
    assert_eq!(serde_json::to_value(copy.map(&app.slug).unwrap()).unwrap(), serde_json::to_value(app.map()).unwrap());
    assert_eq!(copy.changes(&app.slug).unwrap().len(), app.store.changes(&app.slug).unwrap().len());
    let (copied, _) = copy.shot_file(&shot.id, ImageSize::Full).unwrap();
    assert!(copied.starts_with(&folder));
    assert_eq!(std::fs::read(copied).unwrap(), png(30, 60));
    // The two are separate from now on.
    copy.delete_project(&app.slug).unwrap();
    assert_eq!(app.map().screens.len(), 2);
    assert!(app.image_count() > 0);
}

#[test]
fn a_picked_folder_is_never_overwritten() {
    let app = fixture();
    let place = tempfile::tempdir().unwrap();
    let root = place.path().canonicalize().unwrap();
    std::fs::write(root.join("letter.txt"), "mine").unwrap();
    let own = root.join("Screen Mapper");
    assert_eq!(app.store.destination(&root).unwrap(), Destination::New { folder: own.clone() });
    assert!(!own.exists(), "looking must not change anything");
    assert!(matches!(app.store.copy_to(&root), Err(Error::Invalid(_))));
    assert_eq!(std::fs::read_dir(&root).unwrap().count(), 1);

    drop(app.store.copy_to(&own).unwrap());
    // Both the folder itself and the one around it lead to the projects there.
    for picked in [&root, &own] {
        let Destination::Existing { folder, projects } = app.store.destination(picked).unwrap() else { panic!() };
        assert_eq!((folder, projects.len(), projects[0].name.as_str()), (own.clone(), 1, "My App"));
    }

    // The folder in use, one inside it, and one whose own folder has something else.
    assert!(app.store.destination(app.dir.path()).is_err());
    assert!(app.store.destination(&app.dir.path().join("images")).is_err());
    let other = tempfile::tempdir().unwrap();
    std::fs::create_dir(other.path().join("Screen Mapper")).unwrap();
    std::fs::write(other.path().join("Screen Mapper/notes.txt"), "mine").unwrap();
    assert!(app.store.destination(other.path()).is_err());
}

#[test]
fn a_copy_that_fails_leaves_nothing_behind() {
    let app = fixture();
    app.sync(&full(vec![screen("home")], vec![]));
    app.store.put_shot(&app.slug, Actor::User, on("home"), None, &png(30, 60)).unwrap();
    let images = app.dir.path().join("images");
    let hidden = app.dir.path().join("hidden");
    std::fs::rename(&images, &hidden).unwrap();
    let place = tempfile::tempdir().unwrap();
    let folder = place.path().join("new");
    assert!(app.store.copy_to(&folder).is_err());
    assert!(!folder.exists());
    assert!(app.store.copy_to(place.path()).is_err());
    assert_eq!(std::fs::read_dir(place.path()).unwrap().count(), 0);
    std::fs::rename(&hidden, &images).unwrap();
    assert_eq!(app.map().shots.len(), 1);
}

#[test]
fn a_new_format_keeps_a_backup_first() {
    let app = fixture();
    assert_eq!(app.store.setting("a").unwrap(), None);
    app.store.set_setting("a", "1").unwrap();
    app.store.set_setting("a", "2").unwrap();
    assert_eq!(app.store.setting("a").unwrap().as_deref(), Some("2"));
    let backups = app.dir.path().join("backups");
    assert!(!backups.exists(), "a new folder has nothing to back up");

    // As the version before this one left it.
    let folder = app.dir.path().to_path_buf();
    let before = app.map();
    app.store.db().execute_batch("DROP TABLE agents; DROP TABLE settings; PRAGMA user_version = 2;").unwrap();
    drop(app.store);
    let store = Store::open(&folder).unwrap();
    assert_eq!(serde_json::to_value(store.map(&app.slug).unwrap()).unwrap(), serde_json::to_value(before).unwrap());
    let files: Vec<_> = std::fs::read_dir(&backups).unwrap().map(|e| e.unwrap().path()).collect();
    assert_eq!(files.len(), 1);
    let backup = rusqlite::Connection::open(&files[0]).unwrap();
    let count = |sql: &str| backup.query_row(sql, [], |r| r.get::<_, u32>(0)).unwrap();
    assert_eq!((count("PRAGMA user_version"), count("SELECT count(*) FROM projects")), (2, 1));

    drop(store);
    Store::open(&folder).unwrap();
    assert_eq!(std::fs::read_dir(&backups).unwrap().count(), 1);
}

#[test]
fn agents_are_remembered_by_name() {
    let app = fixture();
    let visit = |name: Option<&str>, user_agent: &str, connected| {
        let visitor = Visitor { name: name.map(Into::into), user_agent: user_agent.into(), ..Default::default() };
        app.store.agent_seen(&visitor, connected).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(3));
        app.store.agents().unwrap()
    };
    let titles = |agents: &[Agent]| agents.iter().map(|a| a.title.clone()).collect::<Vec<_>>();
    // Not known, and no name.
    assert!(visit(None, "claude/1", false).is_empty());
    assert!(visit(Some(" \n"), "", true).is_empty());

    let first = visit(Some("claude-code"), "claude/1", true);
    assert_eq!(titles(&first), ["Claude Code"]);
    assert_eq!(titles(&visit(Some("codex-mcp-client"), "node", true)), ["Codex", "Claude Code"]);

    // A later request without a name is still from the same agent, which did not connect again.
    let later = visit(None, "claude/1", false);
    assert_eq!(titles(&later), ["Claude Code", "Codex"]);
    assert_eq!(later[0].connected_at, first[0].connected_at);
    assert!(later[0].last_seen_at > first[0].last_seen_at);
    assert!(visit(Some("claude-code"), "claude/2", true)[0].connected_at > first[0].connected_at);

    assert_eq!(visit(Some("opencode"), "opencode/2", true)[0].title, "OpenCode");

    // Two agents that look the same: nobody is guessed.
    let same = visit(Some("Other Agent"), "node", true);
    assert_eq!(visit(None, "node", false), same);
    for n in 0..30 {
        visit(Some(&format!("agent-{n}")), "", true);
    }
    assert_eq!(app.store.agents().unwrap().len(), 20);
}

#[test]
fn screenshots_are_found_by_name() {
    let f = fixture();
    let grouped = SyncScreen { group: Some("main".into()), ..screen("home") };
    let mut input = full(vec![grouped, screen("a/../b"), screen("a-..-b"), screen("old")], vec![]);
    input.groups = vec![SyncGroup { key: "main".into(), name: Some("Main area".into()), ..Default::default() }];
    f.sync(&input);
    for place in [ShotPlace { state: "empty", ..on("home") }, on("home"), on("a/../b"), on("a-..-b"), on("old")] {
        f.store.put_shot(&f.slug, Actor::Agent, place, None, &png(600, 1200)).unwrap();
    }
    f.store.mark_removed(&f.slug, &["old".into()]).unwrap();

    let files = |filter: ShotFilter, size| -> Vec<String> {
        f.store.find_shots(&f.slug, &filter, size).unwrap().1.into_iter().map(|s| s.file).collect()
    };
    let all = files(ShotFilter::default(), ImageSize::Full);
    assert_eq!(all[..2], ["screenshots/home/iphone/default.png", "screenshots/home/iphone/empty.png"]);
    // Never outside the folder, never one over the other, and no screen that is gone.
    assert_eq!(all[2..], ["screenshots/a-..-b/iphone/default.png", "screenshots/a-..-b/iphone/default-2.png"]);
    let main = ShotFilter { groups: vec!["main AREA".into()], states: vec!["default".into()], ..Default::default() };
    assert_eq!(files(main, ImageSize::Thumb), ["screenshots/home/iphone/default.jpg"]);
    let old = ShotFilter { screens: vec!["old".into()], ..Default::default() };
    assert_eq!(files(old, ImageSize::Full), ["screenshots/old/iphone/default.png"]);

    let (_, file) = f.store.shots_file(&f.slug, &ShotFilter::default(), ImageSize::Full).unwrap();
    // With the program of this system, as an agent does.
    let folder = tempfile::tempdir().unwrap();
    std::io::copy(&mut { file }, &mut std::fs::File::create(folder.path().join("shots.tar")).unwrap()).unwrap();
    let unpacked = std::process::Command::new("tar").args(["-xf", "shots.tar"]).current_dir(&folder).status().unwrap();
    assert!(unpacked.success());
    assert!(all.iter().all(|file| folder.path().join(file).is_file()));
    assert_eq!(std::fs::read(folder.path().join("screenshots/home/iphone/empty.png")).unwrap(), png(600, 1200));

    let typo = ShotFilter { screens: vec!["hoem".into()], ..Default::default() };
    let error = f.store.find_shots(&f.slug, &typo, ImageSize::Full).unwrap_err();
    assert_eq!(error.to_string(), "Screen `hoem` was not found");
}
