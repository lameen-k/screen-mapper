//! The desktop app: runs the server and shows its interface in a window.
//! Closing the window keeps the server running in the menu bar, so agents can still connect.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod data_folder;
mod updates;

use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use screenmapper_server::{AppState, DEFAULT_PORT, links, serve};
use tauri::image::Image;
#[cfg(target_os = "macos")]
use tauri::menu::HELP_SUBMENU_ID;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

use data_folder::Windows;

const WINDOW: &str = "main";
/// The running server, to stop it before the next version starts.
struct Server(tauri::async_runtime::JoinHandle<()>);

/// Until the server answers there is nothing to show.
static READY: AtomicBool = AtomicBool::new(false);
/// `pnpm desktop` has a port, a data folder and a name of its own, so that it never touches the maps
/// of the installed app. `pnpm dev` uses the same port and folder. The identifier is in `tauri.dev.conf.json`.
const DEVELOPMENT: bool = cfg!(debug_assertions);
const NAME: &str = if DEVELOPMENT { "Screen Mapper Dev" } else { "Screen Mapper" };

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_window(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Its own handling of links needs a permission that our page, served over HTTP, does not have.
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .setup(|app| {
            #[cfg(target_os = "macos")]
            complete_menu(app.handle())?;
            // Starting may ask the person something, and waiting for an answer here would block the windows.
            let app = app.handle().clone();
            std::thread::spawn(move || start(&app));
            Ok(())
        })
        // For the menu at the top of the screen and the one in the menu bar.
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_window(app),
            "settings" | "tray-settings" => show_page(app, "/settings"),
            "updates" => {
                // Asks GitHub and then the person, and neither may block the windows.
                let app = app.clone();
                std::thread::spawn(move || updates::check(&app));
            }
            "browser" => open_in_browser(app, &address()),
            "project" => open_in_browser(app, links::PROJECT),
            "problem" => open_in_browser(app, &links::report_problem(true)),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .build(tauri::generate_context!());

    match app {
        Ok(app) => app.run(|app, event| {
            // Clicking the Dock icon brings the window back.
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { .. } = event {
                show_window(app);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event, RunEvent::Ready);
        }),
        Err(error) => eprintln!("Screen Mapper could not start: {error}"),
    }
}

fn start(app: &AppHandle) {
    match tauri::async_runtime::block_on(start_server(app)) {
        Ok(true) => {
            READY.store(true, Ordering::Relaxed);
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                if let Err(error) = add_tray(&handle) {
                    eprintln!("The menu bar icon could not be added: {error}");
                }
                show_window(&handle);
            });
        }
        Ok(false) => app.exit(0),
        Err(message) => {
            data_folder::show_problem(app, message);
            app.exit(1);
        }
    }
}

/// Fixed unless `SCREEN_MAPPER_PORT` says otherwise, so that agents' settings keep working.
fn port() -> u16 {
    let default = if DEVELOPMENT { 4757 } else { DEFAULT_PORT };
    std::env::var("SCREEN_MAPPER_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(default)
}

/// No means that the person chose to quit.
async fn start_server(app: &AppHandle) -> Result<bool, String> {
    let listener = match TcpListener::bind(("127.0.0.1", port())).await {
        Ok(listener) => listener,
        // Someone started `screen-mapper` in a terminal. Show that one.
        Err(e) if e.kind() == ErrorKind::AddrInUse && is_screen_mapper().await => return Ok(true),
        Err(e) => return Err(format!("Port {} is not available: {e}", port())),
    };
    let Some(folder) = data_folder::find(app)? else { return Ok(false) };
    let state = AppState::new(folder, None).map_err(|e| e.to_string())?.with_desktop(Windows(app.clone()));
    app.manage(state.clone());
    let server = tauri::async_runtime::spawn(async move {
        if let Err(e) = serve(listener, state).await {
            eprintln!("The server stopped: {e}");
        }
    });
    app.manage(Server(server));
    Ok(true)
}

/// Asks whatever is using our port what it is.
async fn is_screen_mapper() -> bool {
    let ask = async {
        let mut stream = TcpStream::connect(("127.0.0.1", port())).await.ok()?;
        let request = format!("GET /api/status HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n", port());
        stream.write_all(request.as_bytes()).await.ok()?;
        let mut reply = String::new();
        stream.take(4096).read_to_string(&mut reply).await.ok()?;
        let body: serde_json::Value = serde_json::from_str(reply.split("\r\n\r\n").nth(1)?).ok()?;
        Some(body["app"] == "screen-mapper")
    };
    matches!(tokio::time::timeout(Duration::from_secs(2), ask).await, Ok(Some(true)))
}

fn address() -> String {
    format!("http://127.0.0.1:{}", port())
}

fn show_window(app: &AppHandle) {
    if !READY.load(Ordering::Relaxed) {
        return;
    }
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        return;
    }
    let Ok(url) = address().parse() else { return };
    let (opener, page_opener) = (app.clone(), app.clone());
    let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::External(url))
        .title(NAME)
        .inner_size(1440.0, 900.0)
        .min_inner_size(900.0, 600.0)
        // Lets screenshots be dropped onto the page.
        .disable_drag_drop_handler()
        // `blob:` is how the page hands over a file to save.
        .on_navigation(move |url| {
            let stays = url.scheme() == "blob" || is_ours(url);
            // Links to elsewhere belong in the person's own browser. WebKit asks here first, also for a new window.
            if !stays && url.scheme() == "https" {
                open_in_browser(&opener, url.as_str());
            }
            stays
        })
        // One of our own pages in a new window, such as the licences.
        .on_new_window(move |url, _| {
            if is_ours(&url) {
                open_in_browser(&page_opener, url.as_str());
            }
            NewWindowResponse::Deny
        })
        .on_download(|webview, event| {
            match event {
                DownloadEvent::Requested { destination, .. } => {
                    if let (Ok(folder), Some(name)) = (webview.path().download_dir(), destination.file_name()) {
                        *destination = free_name(&folder, Path::new(name));
                    }
                }
                DownloadEvent::Finished { path: Some(path), success: true, .. } => {
                    let _ = webview.opener().reveal_item_in_dir(path);
                }
                _ => {}
            }
            true
        })
        .build();
    if let Err(error) = window {
        eprintln!("The window could not be opened: {error}");
    }
}

/// Goes to a page the way the interface itself does, so that nothing reloads and going back works.
fn show_page(app: &AppHandle, path: &'static str) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        show_window(&handle);
        if let Some(window) = handle.get_webview_window(WINDOW) {
            let _ = window.eval(format!(
                r#"if (location.pathname !== "{path}") {{
                    history.pushState({{ inApp: true }}, "", "{path}");
                    dispatchEvent(new PopStateEvent("popstate"));
                }}"#
            ));
        }
    });
}

/// Starts the version that is installed now. The port has to be free by then, because the new one would
/// otherwise take this one for a server somebody started in a terminal.
fn restart(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        // Lets the page that asked get its answer.
        std::thread::sleep(Duration::from_millis(300));
        if let Some(server) = app.try_state::<Server>() {
            server.0.abort();
            std::thread::sleep(Duration::from_millis(100));
        }
        app.request_restart();
    });
}

fn is_ours(url: &Url) -> bool {
    url.as_str().starts_with(&format!("{}/", address()))
}

fn open_in_browser(app: &AppHandle, url: &str) {
    if let Err(error) = app.opener().open_url(url, None::<&str>) {
        eprintln!("{url} could not be opened: {error}");
    }
}

/// Adds updates and Settings where Mac apps have them, in the app's own menu below About, and fills the Help menu.
#[cfg(target_os = "macos")]
fn complete_menu(app: &AppHandle) -> tauri::Result<()> {
    let Some(menu) = app.menu() else { return Ok(()) };
    if let Some(own) = menu.items()?.first().and_then(|item| item.as_submenu()) {
        own.insert(&MenuItem::with_id(app, "updates", "Check for updates…", true, None::<&str>)?, 1)?;
        let settings = MenuItem::with_id(app, "settings", "Settings…", true, Some("Cmd+,"))?;
        own.insert_items(&[&settings, &PredefinedMenuItem::separator(app)?], 3)?;
    }
    if let Some(help) = menu.get(HELP_SUBMENU_ID).as_ref().and_then(|item| item.as_submenu()) {
        help.append_items(&[
            &MenuItem::with_id(app, "project", "Screen Mapper on GitHub", true, None::<&str>)?,
            &MenuItem::with_id(app, "problem", "Report a problem", true, None::<&str>)?,
        ])?;
    }
    Ok(())
}

/// Never overwrites an earlier download.
fn free_name(folder: &Path, name: &Path) -> PathBuf {
    let stem = name.file_stem().unwrap_or_default().to_string_lossy();
    let extension = name.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let numbered = (2..).map(|n| folder.join(format!("{stem} {n}{extension}")));
    std::iter::once(folder.join(name)).chain(numbered).find(|p| !p.exists()).unwrap_or_else(|| folder.join(name))
}

fn add_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "show", format!("Open {NAME}"), true, None::<&str>)?,
            &MenuItem::with_id(app, "browser", "Open in browser", true, None::<&str>)?,
            &MenuItem::with_id(app, "tray-settings", "Settings…", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "status", format!("Agents connect to {}/mcp", address()), false, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", format!("Quit {NAME}"), true, None::<&str>)?,
        ],
    )?;
    TrayIconBuilder::new()
        .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
        .tooltip(NAME)
        .menu(&menu)
        .build(app)?;
    Ok(())
}
