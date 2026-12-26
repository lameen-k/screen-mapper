//! Tells people about new versions, and lets the desktop app install them.
//!
//! The check asks GitHub for one small file that a release includes, and sends nothing about the person or
//! their maps. It runs only while someone has the interface open.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime};

use screenmapper_core::Store;
use semver::Version;
use serde::{Deserialize, Serialize};
use ureq::tls::{RootCerts, TlsConfig};

use crate::{AppState, links};

const DAY: Duration = Duration::from_secs(24 * 60 * 60);
const AFTER_A_FAILURE: Duration = Duration::from_secs(60 * 60);
const DAILY: &str = "updates.daily";

/// `off`, or the address of another manifest, which is for testing.
const VARIABLE: &str = "SCREEN_MAPPER_UPDATES";
/// Set in our Docker image, to the name people pull.
const IMAGE: &str = "SCREEN_MAPPER_IMAGE";

/// How this copy gets a new version.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum How {
    /// The desktop app replaces itself.
    Install,
    Download,
    Docker,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Stage {
    #[default]
    Idle,
    Downloading,
    /// Installed, and used from the next start.
    Ready,
}

/// Reply of `GET /api/updates`.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub current: String,
    /// Not in builds for development, or when turned off with `SCREEN_MAPPER_UPDATES`.
    pub can_check: bool,
    pub daily: bool,
    /// The newest version, if it is newer than this one.
    pub available: Option<String>,
    pub how: How,
    pub download: String,
    pub image: Option<String>,
    pub stage: Stage,
    pub percent: u8,
    /// Why the last try to install failed.
    pub problem: Option<String>,
}

#[derive(Default)]
struct Progress {
    latest: Option<Version>,
    next_check: Option<SystemTime>,
    stage: Stage,
    percent: u8,
    problem: Option<String>,
}

pub(crate) struct Updates {
    manifest: Option<String>,
    progress: Mutex<Progress>,
    /// One check at a time, however many windows ask.
    checking: tokio::sync::Mutex<()>,
}

/// The part we need of the file the updater of the desktop app also reads.
#[derive(Deserialize)]
struct Manifest {
    version: Version,
}

impl Updates {
    pub fn from_environment() -> Self {
        Self::new(match std::env::var(VARIABLE).ok().filter(|v| !v.is_empty()) {
            Some(value) if value == "off" => None,
            Some(address) => Some(address),
            None if cfg!(debug_assertions) => None,
            None => Some(format!("{}/latest/download/latest.json", links::releases())),
        })
    }

    pub fn new(manifest: Option<String>) -> Self {
        Self { manifest, progress: Mutex::default(), checking: tokio::sync::Mutex::default() }
    }

    fn progress(&self) -> MutexGuard<'_, Progress> {
        self.progress.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn is_due(&self) -> bool {
        self.progress().next_check.is_none_or(|at| SystemTime::now() >= at)
    }

    async fn ask(&self, address: &str) -> Result<(), String> {
        let address = address.to_string();
        let answer = tokio::task::spawn_blocking(move || newest(&address)).await.map_err(|e| e.to_string())?;
        let mut progress = self.progress();
        progress.next_check = Some(SystemTime::now() + if answer.is_ok() { DAY } else { AFTER_A_FAILURE });
        progress.latest = Some(answer?);
        Ok(())
    }
}

// `ring` needs only a C compiler on every system we build for, and the updater of the desktop app uses it too.
// It is called deprecated for having no post-quantum algorithms, which a public version number can do without.
#[expect(deprecated)]
fn newest(address: &str) -> Result<Version, String> {
    let tls = TlsConfig::builder()
        .root_certs(RootCerts::WebPki)
        .unversioned_rustls_crypto_provider(Arc::new(rustls::crypto::ring::default_provider()))
        .build();
    let agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(10)))
        .user_agent("screen-mapper")
        .tls_config(tls)
        .build()
        .new_agent();
    let mut reply = agent.get(address).call().map_err(|e| match e {
        ureq::Error::StatusCode(404) => "No release was found".to_string(),
        e => e.to_string(),
    })?;
    let text = reply.body_mut().with_config().limit(1024 * 1024).read_to_string().map_err(|e| e.to_string())?;
    serde_json::from_str::<Manifest>(&text)
        .map(|m| m.version)
        .map_err(|_| "The answer was not about a release".to_string())
}

fn this_version() -> Version {
    // Cargo only accepts valid versions.
    Version::parse(env!("CARGO_PKG_VERSION")).unwrap_or(Version::new(0, 0, 0))
}

fn is_daily(store: &Store) -> screenmapper_core::Result<bool> {
    Ok(store.setting(DAILY)?.as_deref() != Some("off"))
}

impl AppState {
    /// What is known now. Checks first if that was more than a day ago; if it fails, nobody is bothered with it.
    pub async fn updates(&self) -> screenmapper_core::Result<UpdateStatus> {
        let daily = self.run(is_daily).await?;
        if let Some(address) = self.updates.manifest.as_deref().filter(|_| daily && self.updates.is_due()) {
            let _one = self.updates.checking.lock().await;
            if self.updates.is_due()
                && let Err(e) = self.updates.ask(address).await
            {
                tracing::info!("Could not check for a new version: {e}");
            }
        }
        Ok(self.update_status(daily))
    }

    /// Checks now, because a person asked.
    pub async fn check_for_updates(&self) -> Result<UpdateStatus, String> {
        let Some(address) = &self.updates.manifest else {
            return Err("This copy of Screen Mapper does not check for new versions".into());
        };
        let _one = self.updates.checking.lock().await;
        self.updates.ask(address).await.map_err(|e| format!("Could not check for a new version: {e}"))?;
        let daily = self.run(is_daily).await.map_err(|e| e.to_string())?;
        Ok(self.update_status(daily))
    }

    pub(crate) async fn check_daily(&self, on: bool) -> screenmapper_core::Result<UpdateStatus> {
        self.run(move |store| store.set_setting(DAILY, if on { "on" } else { "off" })).await?;
        Ok(self.update_status(on))
    }

    fn update_status(&self, daily: bool) -> UpdateStatus {
        let image = std::env::var(IMAGE).ok().filter(|v| !v.is_empty());
        let how = match &self.desktop {
            Some(desktop) if desktop.can_install_updates() => How::Install,
            _ if image.is_some() => How::Docker,
            _ => How::Download,
        };
        let progress = self.updates.progress();
        UpdateStatus {
            current: this_version().to_string(),
            can_check: self.updates.manifest.is_some(),
            daily,
            available: progress.latest.as_ref().filter(|v| **v > this_version()).map(Version::to_string),
            how,
            download: links::download(self.desktop.is_some()),
            image,
            stage: progress.stage,
            percent: progress.percent,
            problem: progress.problem.clone(),
        }
    }

    /// Starts to download and install. `updates` tells how far it is.
    pub fn install_update(&self) -> Result<(), String> {
        let desktop = self.desktop.clone().filter(|d| d.can_install_updates());
        let (Some(desktop), Some(manifest)) = (desktop, self.updates.manifest.clone()) else {
            return Err("This copy of Screen Mapper cannot update itself".into());
        };
        {
            let mut progress = self.updates.progress();
            if progress.stage != Stage::Idle {
                return Ok(());
            }
            if progress.latest.as_ref().is_none_or(|v| *v <= this_version()) {
                return Err("There is no new version".into());
            }
            *progress = Progress {
                latest: progress.latest.take(),
                next_check: progress.next_check,
                stage: Stage::Downloading,
                ..Default::default()
            };
        }
        let updates = self.updates.clone();
        tokio::task::spawn_blocking(move || {
            let result = desktop.install_update(&manifest, &|percent| updates.progress().percent = percent.min(100));
            let mut progress = updates.progress();
            match result {
                Ok(()) => progress.stage = Stage::Ready,
                Err(e) => {
                    tracing::error!("The update could not be installed: {e}");
                    progress.stage = Stage::Idle;
                    progress.problem = Some(e);
                }
            }
        });
        Ok(())
    }

    /// Starts the installed version in place of this one.
    pub(crate) fn restart_after_update(&self) -> Result<(), String> {
        match &self.desktop {
            Some(desktop) if self.updates.progress().stage == Stage::Ready => {
                desktop.restart();
                Ok(())
            }
            _ => Err("There is no update to finish".into()),
        }
    }
}
