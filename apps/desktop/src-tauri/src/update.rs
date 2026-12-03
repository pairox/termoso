//! Signed in-app updates from the fork's release feed.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::Mutex;
use url::Url;

use crate::error::{DesktopError, Result};
use crate::state::AppState;

pub const UPDATE_EVENT: &str = "update";

/// Release feed used when `Settings::update_url` is empty.
pub const DEFAULT_FEED: &str =
    "https://github.com/pairox/termoso/releases/latest/download/latest.json";

/// Pending update found by the last check; kept in Rust so the webview only
/// ever sees metadata.
#[derive(Default)]
pub struct UpdateHub {
    started: AtomicBool,
    state: Mutex<UpdateState>,
}

#[derive(Default)]
struct UpdateState {
    pending: Option<Update>,
    installed: Option<UpdateInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub version: String,
    pub notes: Option<String>,
    pub published_at: Option<String>,
    pub download_url: String,
    pub target: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum UpdateEvent {
    Available { info: UpdateInfo },
    Downloading { info: UpdateInfo },
    Progress { downloaded: u64, total: Option<u64> },
    Installed { version: String },
    Failed { message: String },
}

fn updater_err(e: tauri_plugin_updater::Error) -> DesktopError {
    DesktopError::new("update", e.to_string())
}

fn info(u: &Update) -> UpdateInfo {
    UpdateInfo {
        current_version: u.current_version.clone(),
        version: u.version.clone(),
        notes: u.body.clone(),
        published_at: u.date.and_then(|d| {
            d.format(&time::format_description::well_known::Rfc3339)
                .ok()
        }),
        download_url: u.download_url.to_string(),
        target: u.target.clone(),
    }
}

/// Resolve the feed URL: user setting, else the project default. Only
/// `https://` is accepted; the plugin enforces the same in release builds.
pub fn feed_url(raw: &str) -> Result<Url> {
    let raw = raw.trim();
    let url = Url::parse(if raw.is_empty() { DEFAULT_FEED } else { raw })
        .map_err(|e| DesktopError::invalid(format!("updateUrl: {e}")))?;
    if url.scheme() != "https" {
        return Err(DesktopError::invalid("updateUrl must use https"));
    }
    Ok(url)
}

fn emit<R: Runtime>(app: &AppHandle<R>, ev: UpdateEvent) {
    let _ = app.emit(UPDATE_EVENT, ev);
}

/// Contact the configured feed once and remember the result.
pub async fn check<R: Runtime>(app: &AppHandle<R>) -> Result<Option<UpdateInfo>> {
    let hub = app.state::<UpdateHub>();
    let mut state = hub.state.lock().await;
    check_pending(app, &mut state).await
}

async fn check_pending<R: Runtime>(
    app: &AppHandle<R>,
    state: &mut UpdateState,
) -> Result<Option<UpdateInfo>> {
    if state.installed.is_some() {
        return Ok(None);
    }
    state.pending = None;
    let settings = app.state::<AppState>().settings()?;
    let updater = app
        .updater_builder()
        .endpoints(vec![feed_url(&settings.update_url)?])
        .map_err(updater_err)?
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(updater_err)?;
    state.pending = updater.check().await.map_err(updater_err)?;
    Ok(state.pending.as_ref().map(info))
}

/// Download, verify and install the pending update. The user can restart
/// when ready so an update never interrupts an active terminal.
pub async fn install<R: Runtime>(app: &AppHandle<R>) -> Result<UpdateInfo> {
    let hub = app.state::<UpdateHub>();
    let mut state = hub.state.lock().await;
    install_pending(app, &mut state).await
}

async fn install_pending<R: Runtime>(
    app: &AppHandle<R>,
    state: &mut UpdateState,
) -> Result<UpdateInfo> {
    if let Some(installed) = &state.installed {
        return Ok(installed.clone());
    }
    let update = state
        .pending
        .as_ref()
        .ok_or_else(|| DesktopError::not_found("no pending update; check for updates first"))?;
    let meta = info(update);
    emit(app, UpdateEvent::Downloading { info: meta.clone() });
    let mut downloaded: u64 = 0;
    let result = update
        .download_and_install(
            |chunk, total| {
                downloaded += chunk as u64;
                emit(app, UpdateEvent::Progress { downloaded, total });
            },
            || {},
        )
        .await;
    match result {
        Ok(()) => {
            state.pending = None;
            state.installed = Some(meta.clone());
            emit(
                app,
                UpdateEvent::Installed {
                    version: meta.version.clone(),
                },
            );
            Ok(meta)
        }
        Err(e) => {
            emit(
                app,
                UpdateEvent::Failed {
                    message: e.to_string(),
                },
            );
            Err(updater_err(e))
        }
    }
}

async fn background_check<R: Runtime>(app: &AppHandle<R>, announced: &mut Option<String>) {
    let hub = app.state::<UpdateHub>();
    let mut state = hub.state.lock().await;
    match check_pending(app, &mut state).await {
        Ok(Some(update)) => {
            if app
                .state::<AppState>()
                .settings()
                .is_ok_and(|s| s.update_auto_install)
            {
                if let Err(e) = install_pending(app, &mut state).await {
                    tracing::warn!("automatic update failed: {e}");
                }
            } else if announced.as_deref() != Some(&update.version) {
                *announced = Some(update.version.clone());
                emit(app, UpdateEvent::Available { info: update });
            }
        }
        Ok(None) => tracing::debug!("no update available"),
        Err(e) => tracing::warn!("background update check failed: {e}"),
    }
}

pub fn start_background<R: Runtime>(app: AppHandle<R>) {
    if app
        .state::<UpdateHub>()
        .started
        .swap(true, Ordering::SeqCst)
    {
        return;
    }
    tauri::async_runtime::spawn(scheduler(app));
}

/// How often `updateCheck` asks for a background check after the startup one;
/// `None` for the modes that never poll (`manual`, `startup`).
pub fn poll_interval(setting: &str) -> Option<Duration> {
    let hours = match setting {
        "every_6h" => 6,
        "daily" => 24,
        "weekly" => 24 * 7,
        _ => return None,
    };
    Some(Duration::from_secs(hours * 3600))
}

/// Background checks for the interval modes. The setting is re-read every
/// minute, so changing it (or switching back to "manual") takes effect without
/// a restart. A version is announced once, so a dismissed banner stays gone.
async fn scheduler<R: Runtime>(app: AppHandle<R>) {
    let mut last = Instant::now();
    let mut announced = None;
    if app
        .state::<AppState>()
        .settings()
        .is_ok_and(|settings| settings.update_check != "manual")
    {
        background_check(&app, &mut announced).await;
    }
    loop {
        tokio::time::sleep(Duration::from_secs(60)).await;
        let Ok(settings) = app.state::<AppState>().settings() else {
            continue;
        };
        let Some(every) = poll_interval(&settings.update_check) else {
            last = Instant::now();
            continue;
        };
        if last.elapsed() < every {
            continue;
        }
        last = Instant::now();
        background_check(&app, &mut announced).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_setting_falls_back_to_default_feed() {
        assert_eq!(feed_url("").unwrap().as_str(), DEFAULT_FEED);
        assert_eq!(feed_url("   ").unwrap().as_str(), DEFAULT_FEED);
    }

    #[test]
    fn custom_https_feed_is_kept() {
        let u =
            feed_url("https://updates.example.org/termoso/{{target}}/{{current_version}}").unwrap();
        assert_eq!(u.host_str(), Some("updates.example.org"));
    }

    #[test]
    fn poll_intervals() {
        assert_eq!(poll_interval("manual"), None);
        assert_eq!(poll_interval("startup"), None);
        assert_eq!(
            poll_interval("every_6h"),
            Some(Duration::from_secs(6 * 3600))
        );
        assert_eq!(poll_interval("daily"), Some(Duration::from_secs(24 * 3600)));
        assert_eq!(
            poll_interval("weekly"),
            Some(Duration::from_secs(7 * 24 * 3600))
        );
    }

    #[test]
    fn plain_http_is_rejected() {
        assert!(feed_url("http://updates.example.org/latest.json").is_err());
        assert!(feed_url("ftp://x").is_err());
        assert!(feed_url("not a url").is_err());
    }
}
