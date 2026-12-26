//! What only the desktop app can do, because the server then runs on the computer of the person using it.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use screenmapper_core::model::Actor;
use screenmapper_core::{Destination, Error, FoundProject, Result, Store};

use crate::{AppState, Data};

type Outcome<T> = std::result::Result<T, String>;

/// Every question goes to the person in a window of the system, so a request alone can never change the folder.
pub trait Desktop: Send + Sync {
    fn open_folder(&self, folder: &Path) -> Outcome<()>;
    /// No when the folder was set in another way, such as `SCREEN_MAPPER_DATA`.
    fn can_change_data_folder(&self) -> bool;
    /// `None` when the person cancels.
    fn pick_folder(&self) -> Option<PathBuf>;
    fn confirm(&self, question: &str, details: &str, yes: &str) -> bool;
    /// Used from the next start on. Kept outside the data folder.
    fn remember_data_folder(&self, folder: &Path) -> Outcome<()>;
    fn can_install_updates(&self) -> bool;
    /// Downloads the version in the manifest, checks that it comes from us and puts it in place of this one.
    /// Tells how much has arrived, in percent.
    fn install_update(&self, manifest: &str, arrived: &dyn Fn(u8)) -> Outcome<()>;
    fn restart(&self);
}

/// The folder used until now, for the person to delete when they want.
pub struct Changed {
    pub previous: PathBuf,
}

impl AppState {
    pub fn with_desktop(mut self, desktop: impl Desktop + 'static) -> Self {
        self.desktop = Some(Arc::new(desktop));
        self
    }

    /// Lets the person pick another data folder and switches to it. `None` when they cancel.
    /// Runs to the end even if the page that asked is closed.
    pub(crate) async fn change_data_folder(&self) -> Result<Option<Changed>> {
        let state = self.clone();
        match tokio::task::spawn_blocking(move || state.choose_and_switch()).await {
            Ok(result) => result,
            Err(e) => Err(Error::Io(std::io::Error::other(e))),
        }
    }

    fn choose_and_switch(&self) -> Result<Option<Changed>> {
        let Some(desktop) = self.desktop.as_ref().filter(|d| d.can_change_data_folder()) else {
            return Err(Error::Conflict("The data folder cannot be changed here".into()));
        };
        let Ok(_only_one) = self.changing_folder.try_lock() else {
            return Err(Error::Conflict("The data folder is already being changed".into()));
        };
        let Some(picked) = desktop.pick_folder() else { return Ok(None) };
        let (destination, current) = {
            let data = self.data.blocking_read();
            (data.store.destination(&picked)?, data.folder.clone())
        };
        let (question, details, yes) = question(&destination, &current);
        if !desktop.confirm(&question, &details, yes) {
            return Ok(None);
        }

        // Waits for running work, and makes new work wait until the switch is done.
        let mut data = self.data.blocking_write();
        let (store, folder) = match destination {
            Destination::New { folder } => (data.store.copy_to(&folder)?, folder),
            Destination::Existing { folder, .. } => (Store::open(&folder)?, folder),
        };
        desktop.remember_data_folder(&folder).map_err(|e| {
            Error::Conflict(format!("The choice could not be saved, so the folder was not changed: {e}"))
        })?;
        *data = Data { store: Arc::new(store), folder };
        drop(data);
        // No project: everything may be different.
        self.changed(String::new(), Actor::User);
        Ok(Some(Changed { previous: current }))
    }
}

fn question(destination: &Destination, current: &Path) -> (String, String, &'static str) {
    let current = current.display();
    match destination {
        Destination::New { folder } => (
            "Move your projects to this folder?".into(),
            format!(
                "{}\n\nEverything is copied and checked before Screen Mapper switches to it. {}The folder used until \
                 now stays as it is, and you can delete it later:\n\n{current}",
                folder.display(),
                warning(folder)
            ),
            "Move",
        ),
        Destination::Existing { folder, projects } => (
            "Use the projects that are already in this folder?".into(),
            format!(
                "{}\n\n{}\n\n{}Your current projects are not added to them. They stay in:\n\n{current}",
                folder.display(),
                list(projects),
                warning(folder)
            ),
            "Use this folder",
        ),
    }
}

fn list(projects: &[FoundProject]) -> String {
    const SHOWN: usize = 5;
    if projects.is_empty() {
        return "It has no projects yet.".into();
    }
    let mut lines: Vec<String> = projects
        .iter()
        .take(SHOWN)
        .map(|p| format!("{}, last changed {}", p.name, p.updated_at.get(..10).unwrap_or(&p.updated_at)))
        .collect();
    if projects.len() > SHOWN {
        lines.push(format!("and {} more", projects.len() - SHOWN));
    }
    lines.join("\n")
}

/// Programs that sync files can copy a database halfway through a change.
fn warning(folder: &Path) -> &'static str {
    const SYNCED: [&str; 6] =
        ["Mobile Documents", "CloudStorage", "Dropbox", "Google Drive", "OneDrive", "iCloud Drive"];
    let synced = folder.components().any(|part| {
        let part = part.as_os_str().to_string_lossy();
        SYNCED.iter().any(|name| part.starts_with(name))
    });
    if synced { "This folder is synced with other computers, which can damage your projects. " } else { "" }
}
