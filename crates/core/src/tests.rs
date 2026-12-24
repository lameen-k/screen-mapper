use std::io::Cursor;

use tempfile::TempDir;

use crate::model::*;
use crate::{Error, ImageSize, Store};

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
        .set_positions(&f.slug, &[ScreenPosition { screen_id: home.id.clone(), x: Some(10.0), y: Some(20.0) }])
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
    let shot = f.store.put_shot(&f.slug, "a", "iphone", "default", None, &png(1200, 2600)).unwrap();
    assert_eq!((shot.width, shot.stale), (1200, false));
    assert_eq!(f.sync(&with_hash("two")).stale_screenshots, ["a/iphone/default"]);
    assert!(f.map().shots[0].stale);

    let replaced = f.store.put_shot(&f.slug, "a", "iphone", "default", None, &png(600, 1300)).unwrap();
    assert_eq!((replaced.id.as_str(), replaced.stale), (shot.id.as_str(), false));
    assert_eq!(f.image_count(), 2, "the replaced files are gone");

    let (thumb, mime) = f.store.shot_file(&shot.id, ImageSize::Thumb).unwrap();
    assert_eq!(mime, "image/jpeg");
    assert_eq!(image::open(thumb).unwrap().width(), 480);
    f.store.delete_screen(&f.screen("a").id).unwrap();
    assert_eq!(f.image_count(), 0);
}

#[test]
fn rejects_files_that_are_not_images() {
    let f = fixture();
    f.sync(&full(vec![screen("a")], vec![]));
    let result = f.store.put_shot(&f.slug, "a", "iphone", "default", None, b"<svg></svg>");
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
