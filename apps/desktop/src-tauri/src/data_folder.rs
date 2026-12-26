//! Which folder has the maps, and the windows that ask about it.

use std::path::{Path, PathBuf};

use screenmapper_server::{Desktop, Store, default_data_dir};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind, MessageDialogResult};
use tauri_plugin_opener::OpenerExt;

use crate::{DEVELOPMENT, NAME, updates};

const KEY: &str = "dataFolder";
const TRY_AGAIN: &str = "Try again";
const USE_USUAL: &str = "Use the usual folder";

/// The folder when nobody chose one.
fn usual() -> PathBuf {
    if DEVELOPMENT && !is_fixed() {
        let repository = Path::new(env!("CARGO_MANIFEST_DIR")).ancestors().nth(3);
        return repository.unwrap_or(Path::new(".")).join("data");
    }
    default_data_dir()
}

fn is_fixed() -> bool {
    std::env::var_os("SCREEN_MAPPER_DATA").is_some_and(|v| !v.is_empty())
}

/// Not in the data folder, because it says where that is.
fn settings_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_config_dir().map_err(|e| e.to_string())?.join("settings.json"))
}

fn read_settings(file: &Path) -> Result<Value, String> {
    match std::fs::read(file) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| format!("{} cannot be read: {e}", file.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(json!({})),
        Err(e) => Err(format!("{} cannot be read: {e}", file.display())),
    }
}

fn save(app: &AppHandle, folder: Option<&Path>) -> Result<(), String> {
    let file = settings_file(app)?;
    let mut settings = read_settings(&file)?;
    let folder = folder.map(|f| f.to_str().ok_or("The name of that folder cannot be used")).transpose()?;
    settings[KEY] = json!(folder);
    let write = || {
        std::fs::create_dir_all(file.parent().unwrap_or(Path::new(".")))?;
        // Written beside it first, so that a crash cannot leave half a file.
        let draft = file.with_extension("json.new");
        std::fs::write(&draft, format!("{settings:#}\n"))?;
        std::fs::rename(&draft, &file)
    };
    write().map_err(|e: std::io::Error| e.to_string())
}

/// The folder to start with. A chosen one that is not there is never replaced by an empty one:
/// the person decides. `None` means quit. Must not run on the main thread, because it waits for an answer.
pub fn find(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    if is_fixed() {
        return Ok(Some(usual()));
    }
    loop {
        let settings = read_settings(&settings_file(app)?)?;
        let Some(chosen) = settings[KEY].as_str().map(PathBuf::from) else { return Ok(Some(usual())) };
        if Store::is_in(&chosen) {
            return Ok(Some(chosen));
        }
        let answer = app
            .dialog()
            .message(format!(
                "Screen Mapper keeps your projects in:\n\n{}\n\nThat folder is not there now. If it is on another \
                 disk, connect it and try again.\n\nThe usual folder may be empty or have older projects:\n\n{}",
                chosen.display(),
                usual().display()
            ))
            .title("Your projects were not found")
            .kind(MessageDialogKind::Warning)
            .buttons(MessageDialogButtons::YesNoCancelCustom(TRY_AGAIN.into(), USE_USUAL.into(), "Quit".into()))
            .blocking_show_with_result();
        match answer {
            MessageDialogResult::Yes => {}
            MessageDialogResult::Custom(button) if button == TRY_AGAIN => {}
            MessageDialogResult::No => save(app, None)?,
            MessageDialogResult::Custom(button) if button == USE_USUAL => save(app, None)?,
            _ => return Ok(None),
        }
    }
}

/// How the server reaches the person.
pub struct Windows(pub AppHandle);

impl Desktop for Windows {
    fn open_folder(&self, folder: &Path) -> Result<(), String> {
        self.0.opener().open_path(folder.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
    }

    fn can_change_data_folder(&self) -> bool {
        !is_fixed()
    }

    fn pick_folder(&self) -> Option<PathBuf> {
        // The question may come from a browser on this computer.
        let app = self.0.clone();
        let _ = self.0.run_on_main_thread(move || crate::show_window(&app));
        let picked = self.0.dialog().file().set_title("Choose a folder for your projects").blocking_pick_folder()?;
        picked.into_path().ok()
    }

    fn confirm(&self, question: &str, details: &str, yes: &str) -> bool {
        self.0
            .dialog()
            .message(details)
            .title(question)
            .buttons(MessageDialogButtons::OkCancelCustom(yes.into(), "Cancel".into()))
            .blocking_show()
    }

    fn remember_data_folder(&self, folder: &Path) -> Result<(), String> {
        save(&self.0, Some(folder))
    }

    fn can_install_updates(&self) -> bool {
        updates::can_install(&self.0)
    }

    fn install_update(&self, manifest: &str, arrived: &dyn Fn(u8)) -> Result<(), String> {
        updates::install(&self.0, manifest, arrived)
    }

    fn restart(&self) {
        crate::restart(&self.0);
    }
}

pub fn show_problem(app: &AppHandle, message: String) {
    app.dialog()
        .message(message)
        .title(format!("{NAME} could not start"))
        .kind(MessageDialogKind::Error)
        .blocking_show();
}
