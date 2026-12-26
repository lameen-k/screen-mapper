//! The sample app people can open before they have a map of their own.
//! `scripts/demo` makes the files in `crates/core/sample`.

use std::borrow::Cow;

use rust_embed::RustEmbed;
use serde::Deserialize;

use crate::error::{Error, Result};
use crate::images::{self, Prepared};
use crate::model::*;

#[derive(RustEmbed)]
#[folder = "sample"]
struct Files;

#[derive(Deserialize)]
pub(crate) struct Sample {
    pub name: String,
    pub description: String,
    /// Screens whose screenshots are older than their code, to show what that looks like.
    pub outdated: Vec<String>,
    pub map: SyncInput,
}

pub(crate) struct SampleShot {
    pub screen: String,
    pub target: String,
    pub state: String,
    pub bytes: Cow<'static, [u8]>,
    pub image: Prepared,
}

pub(crate) fn load() -> Result<Sample> {
    let file = Files::get("sample.json").ok_or_else(|| Error::NotFound("The sample app".into()))?;
    Ok(serde_json::from_slice(&file.data)?)
}

/// Every screenshot there is a file for. A few are left out on purpose, so that something is missing.
pub(crate) fn shots(map: &SyncInput) -> Result<Vec<SampleShot>> {
    let mut wanted = vec![];
    for target in &map.targets {
        for screen in &map.screens {
            let listed = screen.states.iter().flatten().map(|s| s.key.as_str()).filter(|key| *key != "default");
            for state in std::iter::once("default").chain(listed) {
                let suffix = if state == "default" { String::new() } else { format!(".{state}") };
                if let Some(file) = Files::get(&format!("{}/{}{suffix}.webp", target.key, screen.key)) {
                    wanted.push((screen.key.clone(), target.key.clone(), state.to_string(), file.data));
                }
            }
        }
    }
    // Making the thumbnails is most of the work, so it is shared between a few threads.
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get().min(8));
    let size = wanted.len().div_ceil(threads).max(1);
    let mut parts = vec![];
    while !wanted.is_empty() {
        parts.push(wanted.split_off(wanted.len().saturating_sub(size)));
    }
    std::thread::scope(|scope| {
        let work: Vec<_> = parts
            .into_iter()
            .map(|part| {
                scope.spawn(move || {
                    part.into_iter()
                        .map(|(screen, target, state, bytes)| {
                            let image = images::prepare(&bytes)?;
                            Ok(SampleShot { screen, target, state, bytes, image })
                        })
                        .collect::<Result<Vec<_>>>()
                })
            })
            .collect();
        let mut shots = vec![];
        for thread in work {
            shots.extend(thread.join().map_err(|_| Error::Io(std::io::Error::other("The sample could not be read")))??);
        }
        Ok(shots)
    })
}
