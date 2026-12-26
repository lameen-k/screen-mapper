//! Opens what earlier versions made. See `compatibility/README.md`.

use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::model::*;
use crate::store::{DATABASE, MIGRATIONS};
use crate::{ImageSize, ShotPlace, Store};

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn versions() -> Vec<PathBuf> {
    let folders = std::fs::read_dir(root().join("compatibility")).unwrap().map(|entry| entry.unwrap().path());
    let mut folders: Vec<_> = folders.filter(|path| path.is_dir()).collect();
    folders.sort();
    folders
}

fn copy(from: &Path, to: &Path) {
    std::fs::create_dir_all(to).unwrap();
    for entry in std::fs::read_dir(from).unwrap().map(Result::unwrap) {
        let target = to.join(entry.file_name());
        if entry.path().is_dir() { copy(&entry.path(), &target) } else { drop(std::fs::copy(entry.path(), target)) }
    }
}

/// Everything in `old` must be in `new`. New fields may be added.
fn nothing_missing(old: &Value, new: &Value, place: &str) {
    match (old, new) {
        (Value::Object(old), Value::Object(new)) => {
            for (key, value) in old {
                let place = format!("{place}.{key}");
                nothing_missing(value, new.get(key).unwrap_or_else(|| panic!("{place} is missing")), &place);
            }
        }
        (Value::Array(old), Value::Array(new)) => {
            assert_eq!(old.len(), new.len(), "{place} has another length");
            for (n, (old, new)) in old.iter().zip(new).enumerate() {
                nothing_missing(old, new, &format!("{place}[{n}]"));
            }
        }
        // JavaScript wrote the file, where 5 and 5.0 are the same.
        (Value::Number(old), Value::Number(new)) => assert_eq!(old.as_f64(), new.as_f64(), "{place} is different"),
        _ => assert_eq!(old, new, "{place} is different"),
    }
}

/// What people see of a project, without ids, which are new after an import.
fn content(store: &Store, project: &str) -> Value {
    let map = store.map(project).unwrap();
    let screen = |id: &str| map.screens.iter().find(|s| s.id == id).unwrap().key.clone();
    let mut screens: Vec<_> = map
        .screens
        .iter()
        .map(|s| (&s.key, &s.notes, [s.x, s.y, s.simple_x, s.simple_y], &s.locked_fields, s.lifecycle))
        .collect();
    screens.sort_by_key(|s| s.0);
    let mut shots: Vec<_> = map.shots.iter().map(|s| (screen(&s.screen_id), &s.state, &s.hash, s.stale)).collect();
    shots.sort();
    serde_json::json!([store.export(project).unwrap(), screens, shots])
}

fn every_image_opens(store: &Store, map: &ProjectMap) {
    for shot in &map.shots {
        for size in [ImageSize::Full, ImageSize::Thumb] {
            let (path, _) = store.shot_file(&shot.id, size).unwrap();
            image::open(path).unwrap();
        }
    }
}

#[test]
fn data_of_every_version_opens_and_can_be_used() {
    assert!(!versions().is_empty());
    for version in versions() {
        println!("{}", version.display());
        let dir = tempfile::tempdir().unwrap();
        copy(&version.join("data"), dir.path());
        let format: u32 = rusqlite::Connection::open(dir.path().join(DATABASE))
            .unwrap()
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        let store = Store::open(dir.path()).unwrap();
        assert_eq!(
            dir.path().join("backups").exists(),
            (format as usize) < MIGRATIONS.len(),
            "a backup only for a new format"
        );

        let expected: Value = serde_json::from_slice(&std::fs::read(version.join("expected.json")).unwrap()).unwrap();
        let slug = expected["project"]["slug"].as_str().unwrap();
        let map = store.map(slug).unwrap();
        nothing_missing(&expected, &serde_json::to_value(&map).unwrap(), "map");
        assert!(!map.shots.is_empty());
        every_image_opens(&store, &map);

        // The history from before the update still works, in both directions.
        let title = || store.map(slug).unwrap().screens.into_iter().find(|s| s.key == "item").unwrap().title;
        assert_eq!(title(), "Product");
        store.redo(slug, None).unwrap();
        assert_eq!(title(), "A mistake");
        store.undo(slug, None).unwrap();
        store.undo(slug, None).unwrap();
        assert_eq!(title(), "Item");

        // An agent goes on, and what a person did before the update still wins.
        let screen = |key: &str| SyncScreen { key: key.into(), title: Some("New".into()), ..Default::default() };
        let input =
            SyncInput { screens: vec![screen("home"), screen("unwanted"), screen("item")], ..Default::default() };
        store.sync(slug, &input).unwrap();
        let map = store.map(slug).unwrap();
        let titles = |key: &str| map.screens.iter().find(|s| s.key == key).map(|s| s.title.as_str());
        assert_eq!((titles("home"), titles("unwanted"), titles("item")), (Some("Start"), None, Some("New")));
        let mut picture = std::io::Cursor::new(vec![]);
        image::DynamicImage::new_rgb8(9, 20).write_to(&mut picture, image::ImageFormat::Png).unwrap();
        let place = ShotPlace { screen: "item", target: "iphone", state: "" };
        store.put_shot(slug, Actor::Agent, place, None, picture.get_ref()).unwrap();
        every_image_opens(&store, &store.map(slug).unwrap());
    }
}

#[test]
fn projects_exported_by_every_version_can_be_imported() {
    for version in versions() {
        let Ok(bytes) = std::fs::read(version.join("project.screenmapper")) else { continue };
        println!("{}", version.display());
        let dir = tempfile::tempdir().unwrap();
        copy(&version.join("data"), dir.path());
        let store = Store::open(dir.path()).unwrap();
        let original = store.projects().unwrap()[0].project.slug.clone();
        let file = store.incoming_file().unwrap();
        std::fs::write(file.path(), bytes).unwrap();
        let imported = store.import_file(&file).unwrap();
        assert_eq!(content(&store, &imported.slug), content(&store, &original));
        every_image_opens(&store, &store.map(&imported.slug).unwrap());
    }
}

#[test]
fn every_released_version_is_kept() {
    let changelog = std::fs::read_to_string(root().join("CHANGELOG.md")).unwrap();
    for heading in changelog.lines().filter_map(|line| line.strip_prefix("## ")) {
        let version = heading.split_whitespace().next().unwrap_or_default().trim_matches(['[', ']']);
        if version.starts_with(|c: char| c.is_ascii_digit()) {
            let kept = root().join("compatibility").join(version).is_dir();
            assert!(kept, "Run `pnpm keep-version` and commit compatibility/{version}");
        }
    }
}
