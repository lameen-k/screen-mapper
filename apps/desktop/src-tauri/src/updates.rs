//! New versions: installing them, and the answer to "Check for updates…" in the menu.

use screenmapper_server::{AppState, How, Stage, links};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind, MessageDialogResult};
use tauri_plugin_updater::UpdaterExt;

use crate::{NAME, open_in_browser, show_page};

const UPDATE: &str = "Update";
const RESTART: &str = "Restart now";
const WHATS_NEW: &str = "What's new";

/// Without the public key in `tauri.conf.json`, nothing could be checked, so nothing is installed.
pub fn can_install(app: &AppHandle) -> bool {
    let key = app.config().plugins.0.get("updater").and_then(|updater| updater["pubkey"].as_str());
    cfg!(target_os = "macos") && key.is_some_and(|key| !key.is_empty())
}

/// Puts the new version in place of this one. This one keeps running until it is closed.
pub fn install(app: &AppHandle, manifest: &str, arrived: &dyn Fn(u8)) -> Result<(), String> {
    let work = async {
        let address = manifest.parse().map_err(|_| "The address of the release is not valid".to_string())?;
        let updater = app.updater_builder().endpoints(vec![address]).and_then(|b| b.build());
        let update = updater.map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
        let update = update.ok_or("There is no new version")?;
        let mut received = 0;
        let bytes = update.download(
            |size, total| {
                received += size as u64;
                if let Some(total) = total.filter(|t| *t > 0) {
                    arrived((received * 100 / total).min(100) as u8);
                }
            },
            || {},
        );
        // Refuses a file that was not signed with our key.
        let bytes = bytes.await.map_err(|e| e.to_string())?;
        update.install(bytes).map_err(|e| e.to_string())
    };
    tauri::async_runtime::block_on(work)
}

/// A person asked, so there is always an answer in a window. Must not run on the main thread.
pub fn check(app: &AppHandle) {
    let Some(state) = app.try_state::<AppState>() else {
        // The server is the program somebody started in a terminal.
        return show_page(app, "/settings");
    };
    let status = match tauri::async_runtime::block_on(state.check_for_updates()) {
        Ok(status) => status,
        Err(message) => {
            app.dialog().message(message).title(NAME).kind(MessageDialogKind::Warning).blocking_show();
            return;
        }
    };
    let Some(version) = status.available else {
        app.dialog()
            .message(format!("{NAME} {} is the newest version.", status.current))
            .title("You are up to date")
            .blocking_show();
        return;
    };
    if status.stage == Stage::Downloading {
        return show_page(app, "/");
    }
    let yes = if status.stage == Stage::Ready { RESTART } else { UPDATE };
    let answer = app
        .dialog()
        .message(format!("You have version {}. Your projects stay as they are.", status.current))
        .title(format!("Version {version} is available"))
        .buttons(MessageDialogButtons::YesNoCancelCustom(yes.into(), WHATS_NEW.into(), "Later".into()))
        .blocking_show_with_result();
    match answer {
        MessageDialogResult::Yes => update(app, &state, status.how, status.stage, &status.download),
        MessageDialogResult::Custom(button) if button == yes => {
            update(app, &state, status.how, status.stage, &status.download);
        }
        MessageDialogResult::No => open_in_browser(app, &links::releases()),
        MessageDialogResult::Custom(button) if button == WHATS_NEW => open_in_browser(app, &links::releases()),
        _ => {}
    }
}

fn update(app: &AppHandle, state: &AppState, how: How, stage: Stage, download: &str) {
    if stage == Stage::Ready {
        return crate::restart(app);
    }
    if how != How::Install {
        return open_in_browser(app, download);
    }
    match tauri::async_runtime::block_on(async { state.install_update() }) {
        // The first page shows how far it is.
        Ok(()) => show_page(app, "/"),
        Err(message) => {
            app.dialog().message(message).title(NAME).kind(MessageDialogKind::Warning).blocking_show();
        }
    }
}
