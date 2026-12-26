//! A project as one file, to back it up, move it to another computer or give it to someone.
//!
//! The file is a zip with `project.json` and the original screenshots in `images/`. It can come from
//! anyone, so everything in it is checked, and no name in it is ever used as a path on this computer.

use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, Write};
use std::sync::{Mutex, PoisonError};

use rusqlite::params;
use serde::{Deserialize, Serialize};
use tempfile::NamedTempFile;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::error::{Result, invalid};
use crate::images::{self, ImageSize};
use crate::model::*;
use crate::store::{self, CONNECTION, GROUP, SCREEN, SHOT, Store, TARGET};
use crate::{MAX_IMAGE_BYTES, history, sync, work};

/// Raise it when an older Screen Mapper could not read the file any more.
const FORMAT: u32 = 1;
const PROJECT_FILE: &str = "project.json";
const MAX_PROJECT_BYTES: usize = 100 * 1024 * 1024;
const EXTENSIONS: [&str; 3] = ["png", "jpg", "webp"];

#[derive(Serialize, Deserialize)]
struct Contents {
    format: u32,
    map: ProjectMap,
    /// What a person deleted, which a sync must not bring back.
    deleted: Vec<DeletedItem>,
}

#[derive(Serialize, Deserialize)]
struct DeletedItem {
    kind: String,
    key: String,
}

/// Read first, because the rest may look different in a newer format.
#[derive(Deserialize)]
struct Header {
    format: u32,
}

type Archive = ZipArchive<BufReader<File>>;

impl Store {
    /// The project as a file that is gone once it is closed. Leaves out the history.
    pub fn export_file(&self, project: &str) -> Result<(Project, File)> {
        let (mut map, deleted) = {
            let db = self.db();
            let map = store::load_map(&db, project)?;
            let mut query =
                db.prepare("SELECT kind, key FROM deleted_items WHERE project_id = ?1 ORDER BY kind, key")?;
            let rows = query.query_map([&map.project.id], |r| Ok(DeletedItem { kind: r.get(0)?, key: r.get(1)? }))?;
            let deleted = rows.collect::<rusqlite::Result<Vec<_>>>()?;
            (map, deleted)
        };
        let mut zip = ZipWriter::new(BufWriter::new(tempfile::tempfile_in(self.folder())?));
        // Screenshots are compressed already.
        let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        let mut kept = vec![];
        for shot in std::mem::take(&mut map.shots) {
            // One whose file is gone cannot be shown here either, and must not stand in the way of a backup.
            let Ok((path, _)) = self.shot_file(&shot.id, ImageSize::Full) else { continue };
            let extension = path.extension().unwrap_or_default().to_string_lossy();
            zip.start_file(format!("images/{}.{extension}", shot.id), stored).map_err(std::io::Error::from)?;
            std::io::copy(&mut File::open(&path)?, &mut zip)?;
            kept.push(shot);
        }
        map.shots = kept;
        let project = map.project.clone();
        let deflated = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        zip.start_file(PROJECT_FILE, deflated).map_err(std::io::Error::from)?;
        zip.write_all(&serde_json::to_vec_pretty(&Contents { format: FORMAT, map, deleted })?)?;
        let mut file =
            zip.finish().map_err(std::io::Error::from)?.into_inner().map_err(std::io::IntoInnerError::into_error)?;
        file.rewind()?;
        Ok((project, file))
    }

    /// An empty file beside the data, to receive a project in. It is deleted when dropped.
    pub fn incoming_file(&self) -> Result<NamedTempFile> {
        Ok(tempfile::Builder::new().prefix("incoming-").tempfile_in(self.folder())?)
    }

    /// Adds the project in the file as a new one. Never touches a project that is already here.
    pub fn import_file(&self, file: &NamedTempFile) -> Result<Project> {
        let mut archive = open(file)?;
        let Contents { map, deleted, .. } = read_contents(&mut archive)?;
        check(&map)?;
        drop(archive);

        let (mut map, ids) = with_new_ids(map)?;
        let time = store::now();
        map.project.updated_at = time.clone();
        if chrono::DateTime::parse_from_rfc3339(&map.project.created_at).is_err() {
            map.project.created_at = time;
        }

        // The slow part, done before taking the database lock.
        let old_ids: HashMap<&String, &String> = ids.iter().map(|(old, new)| (new, old)).collect();
        let shots: Vec<(String, Shot)> =
            std::mem::take(&mut map.shots).into_iter().map(|s| (old_ids[&s.id].clone(), s)).collect();
        let written = Mutex::new(vec![]);
        let saved = work::share(shots, |part| {
            let mut archive = open(file)?;
            part.into_iter()
                .map(|(old_id, mut shot)| {
                    let bytes = read_image(&mut archive, &old_id)?;
                    let image = images::prepare(&bytes)?;
                    (shot.width, shot.height, shot.hash) = (image.width, image.height, image.hash.clone());
                    written.lock().unwrap_or_else(PoisonError::into_inner).push(shot.clone());
                    self.write_files(&shot, &image, &bytes)?;
                    Ok(shot)
                })
                .collect()
        })
        .and_then(|shots| self.add_imported(map, &shots, &deleted, &ids));
        if saved.is_err() {
            self.delete_files(written.into_inner().unwrap_or_else(PoisonError::into_inner).iter());
        }
        saved
    }

    fn add_imported(
        &self,
        mut map: ProjectMap,
        shots: &[Shot],
        deleted: &[DeletedItem],
        ids: &HashMap<String, String>,
    ) -> Result<Project> {
        let mut db = self.db();
        let tx = db.transaction()?;
        map.project.slug = store::free_slug(&tx, &map.project.name)?;
        store::save_project(&tx, &map.project)?;
        store::save_map(&tx, &map)?;
        for shot in shots {
            store::save(&tx, &map.project.id, SHOT, &shot.id, shot)?;
        }
        for DeletedItem { kind, key } in deleted {
            let key = match kind.as_str() {
                TARGET | GROUP | SCREEN => Some(key.clone()),
                // Between screens that are gone, there is nothing left to keep away.
                CONNECTION => translate_key(key, ids),
                _ => None,
            };
            if let Some(key) = key {
                let row = params![map.project.id, kind, key];
                tx.execute("INSERT OR IGNORE INTO deleted_items VALUES (?1, ?2, ?3)", row)?;
            }
        }
        tx.commit()?;
        Ok(map.project)
    }
}

fn open(file: &NamedTempFile) -> Result<Archive> {
    match ZipArchive::new(BufReader::new(file.reopen()?)) {
        Ok(archive) => Ok(archive),
        Err(_) => invalid("This is not a Screen Mapper project, or the file is incomplete"),
    }
}

/// The bytes of one entry, or `None` if there is no such entry. What an entry says about its size is not trusted.
fn read(archive: &mut Archive, name: &str, most: usize) -> Result<Option<Vec<u8>>> {
    let Some(index) = archive.index_for_name(name) else { return Ok(None) };
    let mut bytes = vec![];
    let result = match archive.by_index(index) {
        Ok(entry) => entry.take(most as u64 + 1).read_to_end(&mut bytes),
        Err(e) => return invalid(format!("The file is damaged: `{name}` could not be read ({e})")),
    };
    match result {
        Ok(_) if bytes.len() > most => invalid(format!("`{name}` in this file is too large")),
        Ok(_) => Ok(Some(bytes)),
        Err(e) => invalid(format!("The file is damaged: `{name}` could not be read ({e})")),
    }
}

fn read_contents(archive: &mut Archive) -> Result<Contents> {
    let Some(bytes) = read(archive, PROJECT_FILE, MAX_PROJECT_BYTES)? else {
        return invalid("This is not a Screen Mapper project");
    };
    let damaged = |e: serde_json::Error| invalid(format!("The project in this file could not be read: {e}"));
    match serde_json::from_slice::<Header>(&bytes) {
        Ok(Header { format }) if format > FORMAT => {
            invalid("This file was made by a newer version of Screen Mapper. Update the app to import it")
        }
        Ok(_) => serde_json::from_slice(&bytes).or_else(damaged),
        Err(e) => damaged(e),
    }
}

fn read_image(archive: &mut Archive, id: &str) -> Result<Vec<u8>> {
    for extension in EXTENSIONS {
        if let Some(bytes) = read(archive, &format!("images/{id}.{extension}"), MAX_IMAGE_BYTES)? {
            return Ok(bytes);
        }
    }
    invalid("The file is incomplete: a screenshot is missing")
}

/// The same rules that edits and syncs go through, for a map that did not come through either.
fn check(map: &ProjectMap) -> Result<()> {
    let blank = |text: &String| text.trim().is_empty();
    let mut places = HashSet::new();
    let problem = if blank(&map.project.name) {
        "the project has no name"
    } else if !history::is_sound(map) {
        "some of its parts do not fit together"
    } else if map.targets.iter().any(|t| blank(&t.key) || blank(&t.name) || t.width == 0 || t.height == 0) {
        "a target is not valid"
    } else if map.groups.iter().any(|g| blank(&g.key) || blank(&g.name) || !sync::GROUP_COLORS.contains(&&*g.color)) {
        "a group is not valid"
    } else if map.screens.iter().any(|s| blank(&s.key) || blank(&s.title) || !sync::valid_states(&s.states)) {
        "a screen is not valid"
    } else if !map.connections.iter().flat_map(|c| c.hotspots.values()).all(sync::valid_hotspot) {
        "a hotspot is outside its screenshot"
    } else if !map.shots.iter().all(|s| {
        !s.state.is_empty()
            && store::slugify(&s.state) == s.state
            && places.insert((&s.screen_id, &s.target_id, &s.state))
    }) {
        "a screenshot is not valid"
    } else {
        return Ok(());
    };
    invalid(format!("This project cannot be imported: {problem}"))
}

/// Gives everything a new id, so that the same file can be imported twice. Returns the new id for each old one.
fn with_new_ids(mut map: ProjectMap) -> Result<(ProjectMap, HashMap<String, String>)> {
    let mut ids = HashMap::new();
    let mut unique = true;
    let mut renew = |id: &mut String| {
        let new = sync::new_id();
        unique &= ids.insert(std::mem::replace(id, new.clone()), new).is_none();
    };
    renew(&mut map.project.id);
    map.targets.iter_mut().for_each(|t| renew(&mut t.id));
    map.groups.iter_mut().for_each(|g| renew(&mut g.id));
    map.screens.iter_mut().for_each(|s| renew(&mut s.id));
    map.connections.iter_mut().for_each(|c| renew(&mut c.id));
    map.shots.iter_mut().for_each(|s| renew(&mut s.id));
    if !unique {
        return invalid("This project cannot be imported: two of its parts have the same id");
    }

    // `check` made sure that everything referred to is there.
    let new = |id: &String| ids.get(id).cloned().unwrap_or_default();
    for s in &mut map.screens {
        s.group_id = s.group_id.as_ref().map(new);
        s.parent_id = s.parent_id.as_ref().map(new);
        s.hidden_target_ids = s.hidden_target_ids.iter().map(new).collect();
    }
    for c in &mut map.connections {
        (c.from_id, c.to_id) = (new(&c.from_id), new(&c.to_id));
        c.target_ids = c.target_ids.iter().map(new).collect();
        c.hotspots = c.hotspots.iter().map(|(target, h)| (new(target), *h)).collect();
        c.sync_key =
            translate_key(&c.sync_key, &ids).unwrap_or_else(|| sync::connection_key(&c.from_id, &c.to_id, &c.trigger));
    }
    for s in &mut map.shots {
        (s.screen_id, s.target_id) = (new(&s.screen_id), new(&s.target_id));
    }
    Ok((map, ids))
}

/// The key a sync finds a connection by contains the ids of both screens. See `sync::connection_key`.
fn translate_key(key: &str, ids: &HashMap<String, String>) -> Option<String> {
    let (from, rest) = key.split_once('>')?;
    let (to, trigger) = rest.split_once(':')?;
    Some(sync::connection_key(ids.get(from)?, ids.get(to)?, trigger))
}
