//! Where people find the project, for the Settings page and the menus of the desktop app.

pub const PROJECT: &str = env!("CARGO_PKG_REPOSITORY");

pub fn releases() -> String {
    format!("{PROJECT}/releases")
}

/// The file for this system. The names are the same in every release.
pub fn download(for_desktop_app: bool) -> String {
    let file = match (std::env::consts::OS, std::env::consts::ARCH) {
        ("macos", _) if for_desktop_app => "Screen-Mapper.dmg",
        ("linux", "x86_64") => "Screen-Mapper-linux-x64.tar.gz",
        ("linux", "aarch64") => "Screen-Mapper-linux-arm64.tar.gz",
        ("windows", _) => "Screen-Mapper-windows-x64.zip",
        _ => return format!("{}/latest", releases()),
    };
    format!("{}/latest/download/{file}", releases())
}

/// A new issue that already says which version it is about. The person reads and sends it themselves,
/// and nothing about their maps is in it. `where` is a field in `.github/ISSUE_TEMPLATE/bug.yml`.
pub fn report_problem(in_desktop_app: bool) -> String {
    let system = match std::env::consts::OS {
        "macos" => "macOS",
        "windows" => "Windows",
        "linux" => "Linux",
        other => other,
    };
    let kind = if in_desktop_app { "desktop app" } else { "program" };
    let about = format!("{}, {kind} on {system} ({})", env!("CARGO_PKG_VERSION"), std::env::consts::ARCH);
    format!("{PROJECT}/issues/new?template=bug.yml&where={}", encode(&about))
}

/// For one part of a URL.
pub(crate) fn encode(text: &str) -> String {
    text.bytes()
        .map(|b| match b {
            b if b.is_ascii_alphanumeric() || b == b'-' => char::from(b).to_string(),
            b => format!("%{b:02X}"),
        })
        .collect()
}
