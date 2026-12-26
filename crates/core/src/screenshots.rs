//! Finding screenshots by the names people and agents use, and handing them out as files.

use std::collections::HashSet;
use std::fs::File;
use std::io::{BufWriter, Seek};
use std::path::PathBuf;
use std::time::UNIX_EPOCH;

use serde::Serialize;

use crate::error::{Error, Result};
use crate::images::ImageSize;
use crate::model::*;
use crate::store::Store;

/// Which screenshots. Every list narrows it down, and an empty one means all.
#[derive(Debug, Clone, Default)]
pub struct ShotFilter {
    /// Keys. Together with `groups`: the named screens and everything in the groups.
    pub screens: Vec<String>,
    /// Keys or names.
    pub groups: Vec<String>,
    /// Keys.
    pub targets: Vec<String>,
    /// Keys, such as `default`.
    pub states: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundShot {
    /// Where it is once unpacked: `screenshots/screen/target/state.png`.
    pub file: String,
    pub screen: String,
    pub target: String,
    pub state: String,
    /// Of the original.
    pub width: u32,
    pub height: u32,
    /// The screen's code changed after this was taken.
    pub outdated: bool,
    #[serde(skip)]
    path: PathBuf,
}

impl Store {
    /// In the order of the map. Leaves out screens that are gone from the app, unless they are named.
    pub fn find_shots(&self, project: &str, filter: &ShotFilter, size: ImageSize) -> Result<(Project, Vec<FoundShot>)> {
        let map = self.map(project)?;
        known("Screen", &filter.screens, |key| map.screens.iter().any(|s| s.key == key))?;
        known("Group", &filter.groups, |name| map.groups.iter().any(|g| is_group(g, name)))?;
        known("Target", &filter.targets, |key| map.targets.iter().any(|t| t.key == key))?;
        let groups: HashSet<&str> =
            map.groups.iter().filter(|g| filter.groups.iter().any(|n| is_group(g, n))).map(|g| g.id.as_str()).collect();
        let everything = filter.screens.is_empty() && filter.groups.is_empty();

        let mut found = vec![];
        let mut names = HashSet::new();
        for screen in &map.screens {
            let named = filter.screens.contains(&screen.key);
            let in_group = screen.group_id.as_deref().is_some_and(|id| groups.contains(id));
            if !(named || (everything || in_group) && screen.lifecycle == Lifecycle::Active) {
                continue;
            }
            let wanted = |t: &&Target| filter.targets.is_empty() || filter.targets.contains(&t.key);
            for target in map.targets.iter().filter(|t| !screen.hidden_target_ids.contains(&t.id)).filter(wanted) {
                let mut shots: Vec<&Shot> = map
                    .shots
                    .iter()
                    .filter(|s| s.screen_id == screen.id && s.target_id == target.id)
                    .filter(|s| filter.states.is_empty() || filter.states.contains(&s.state))
                    .collect();
                let place = |shot: &Shot| screen.states.iter().position(|s| s.key == shot.state).unwrap_or(usize::MAX);
                shots.sort_by_key(|s| (s.state != "default", place(s), s.state.clone()));
                for shot in shots {
                    // One whose file is gone cannot be handed out.
                    let Ok((path, _)) = self.shot_file(&shot.id, size) else { continue };
                    let extension = path.extension().unwrap_or_default().to_string_lossy();
                    let place = [&screen.key, &target.key, &shot.state].map(|key| file_name(key)).join("/");
                    let base = format!("screenshots/{place}");
                    let file = (1..)
                        .map(|n| if n == 1 { format!("{base}.{extension}") } else { format!("{base}-{n}.{extension}") })
                        // Most computers see no difference between `Home` and `home`.
                        .find(|name| names.insert(name.to_lowercase()))
                        .unwrap_or_default();
                    found.push(FoundShot {
                        file,
                        screen: screen.key.clone(),
                        target: target.key.clone(),
                        state: shot.state.clone(),
                        width: shot.width,
                        height: shot.height,
                        outdated: shot.stale,
                        path,
                    });
                }
            }
        }
        Ok((map.project, found))
    }

    /// The same screenshots as a tar archive that is gone once it is closed. Not a zip, because every
    /// system can unpack this with `tar`, while many have no `unzip`.
    pub fn shots_file(&self, project: &str, filter: &ShotFilter, size: ImageSize) -> Result<(Project, File)> {
        let (project, shots) = self.find_shots(project, filter, size)?;
        if shots.is_empty() {
            return Err(Error::NotFound("A screenshot like this".into()));
        }
        let mut archive = tar::Builder::new(BufWriter::new(tempfile::tempfile_in(self.folder())?));
        for shot in shots {
            let image = File::open(&shot.path)?;
            let about = image.metadata()?;
            let taken = about.modified().ok().and_then(|time| time.duration_since(UNIX_EPOCH).ok());
            let mut header = tar::Header::new_gnu();
            header.set_size(about.len());
            header.set_mode(0o644);
            header.set_mtime(taken.unwrap_or_default().as_secs());
            archive.append_data(&mut header, &shot.file, image)?;
        }
        let mut file = archive.into_inner()?.into_inner().map_err(std::io::IntoInnerError::into_error)?;
        file.rewind()?;
        Ok((project, file))
    }
}

fn is_group(group: &Group, name: &str) -> bool {
    group.key == name || group.name.to_lowercase() == name.to_lowercase()
}

fn known(what: &str, names: &[String], exists: impl Fn(&str) -> bool) -> Result<()> {
    match names.iter().find(|name| !exists(name)) {
        Some(name) => Err(Error::NotFound(format!("{what} `{name}`"))),
        None => Ok(()),
    }
}

/// A key can hold anything, and this becomes a path on someone's computer.
fn file_name(key: &str) -> String {
    let safe: String =
        key.chars().map(|c| if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '-' }).collect();
    let safe = safe.trim_matches('.');
    if safe.is_empty() { "unnamed".into() } else { safe.into() }
}
