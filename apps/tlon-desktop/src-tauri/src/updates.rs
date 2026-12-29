use std::{fs, path::Path, sync::Mutex, time::Duration};

use rfd::{AsyncMessageDialog, MessageButtons, MessageDialogResult};
use tauri::{
    AppHandle, Manager, Runtime,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
};
use tauri_plugin_updater::{Update, Updater, UpdaterExt};
use tokio::{sync::mpsc, time::timeout};

const RELEASES: &str = "https://github.com/tloncorp/tlon-apps/releases/download";
const CHECK_INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);
const CHECK_LABEL: &str = "Check for Updates…";
// Both live in the app's cache directory.
const PACKAGE: &str = "update-package";
const ATTEMPT: &str = "update-attempt";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Track {
    Stable,
    Testing,
}

impl Track {
    // An install-wide preference survives ship changes. No file means Stable.
    fn load(marker: &Path) -> std::io::Result<Self> {
        Ok(if marker.try_exists()? {
            Self::Testing
        } else {
            Self::Stable
        })
    }

    fn save(self, marker: &Path) -> std::io::Result<()> {
        match self {
            Self::Testing => {
                fs::create_dir_all(marker.parent().unwrap())?;
                fs::write(marker, [])
            }
            Self::Stable => fs::remove_file(marker),
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Stable => "Stable",
            Self::Testing => "Testing",
        }
    }

    fn updater<R: Runtime>(self, app: &AppHandle<R>) -> tauri_plugin_updater::Result<Updater> {
        let feed = format!(
            "{RELEASES}/desktop-{}/latest.json",
            self.label().to_lowercase()
        );
        app.updater_builder()
            .endpoints(vec![feed.parse()?])?
            .timeout(Duration::from_secs(20))
            .version_comparator(move |installed, release| {
                // A preview may be ahead of Stable. Wait for Stable to catch up.
                release.version > installed
                    && (release.version.pre.is_empty() || self == Self::Testing)
            })
            .build()
    }
}

fn dialog(message: &str) -> AsyncMessageDialog {
    AsyncMessageDialog::new()
        .set_title("Sato Updates")
        .set_description(message)
}

type Error = Box<dyn std::error::Error + Send + Sync>;

// The downloaded update that will install when the app exits. Its package waits
// on disk because the app can stay open for days.
#[derive(Default)]
struct Ready(Mutex<Option<Update>>);

impl Ready {
    fn version(&self) -> Option<String> {
        self.0.lock().unwrap().as_ref().map(|u| u.version.clone())
    }

    fn clear(&self) {
        *self.0.lock().unwrap() = None;
    }
}

async fn download(
    app: &AppHandle,
    mut update: Update,
    menu: &Submenu<tauri::Wry>,
) -> Result<(), Error> {
    let ready = app.state::<Ready>();
    if ready.version().as_ref() == Some(&update.version) {
        return Ok(());
    }
    let url = format!("{RELEASES}/desktop-v{}/", update.version);
    if !update.download_url.as_str().starts_with(&url) {
        return Err("Unexpected desktop update URL".into());
    }
    menu.set_text("Downloading update…")?;
    // An AppImage can take much longer to download than the manifest.
    update.timeout = Some(Duration::from_secs(20 * 60));
    let package = update.download(|_, _| {}, || {}).await?;
    let dir = app.path().app_cache_dir()?;
    fs::create_dir_all(&dir)?;
    // Exiting waits for this lock, so it never sees a half-written package.
    let mut ready = ready.0.lock().unwrap();
    *ready = None;
    fs::write(dir.join(PACKAGE), package)?;
    *ready = Some(update);
    Ok(())
}

pub fn install_on_exit(app: &AppHandle, restarting: bool) {
    // Updates can be unavailable in this build.
    let Some(ready) = app.try_state::<Ready>() else {
        return;
    };
    let Some(update) = ready.0.lock().unwrap().take() else {
        return;
    };
    let install = || -> Result<(), Error> {
        let dir = app.path().app_cache_dir()?;
        let package = fs::read(dir.join(PACKAGE))?;
        fs::write(dir.join(ATTEMPT), &update.version)?;
        // Checks the signature again. On Windows this exits the process and
        // leaves the installer to reopen the app.
        update.restart_after_install(restarting).install(package)?;
        Ok(())
    };
    // The next launch reports the failure, when a dialog can be seen.
    if let Err(error) = install() {
        eprintln!("Could not install desktop update: {error}");
    }
}

// Returns the version that the last exit failed to install.
fn failed_attempt(dir: &Path, current: &str) -> Option<String> {
    let marker = dir.join(ATTEMPT);
    let version = fs::read_to_string(&marker).ok()?;
    for file in [marker, dir.join(PACKAGE)] {
        if let Err(error) = fs::remove_file(&file)
            && error.kind() != std::io::ErrorKind::NotFound
        {
            eprintln!("Could not remove {}: {error}", file.display());
        }
    }
    (version != current).then_some(version)
}

async fn check(
    app: &AppHandle,
    track: Track,
    manual: bool,
    failed: Option<&String>,
    menu: &Submenu<tauri::Wry>,
) {
    let label = track.label();
    let result = async { track.updater(app)?.check().await }.await;
    let update = match result {
        Err(error) => {
            eprintln!("Could not check for desktop updates: {error}");
            if manual {
                dialog(&format!(
                    "Could not check for updates on {label}. Try again later."
                ))
                .show()
                .await;
            }
            return;
        }
        Ok(None) => {
            if manual {
                dialog(&format!(
                    "No newer release is available on {label}.\n\nInstalled version {}",
                    app.package_info().version
                ))
                .show()
                .await;
            }
            return;
        }
        Ok(Some(update)) => update,
    };
    let version = update.version.clone();
    if !manual && failed == Some(&version) {
        return;
    }
    if let Err(error) = download(app, update, menu).await {
        eprintln!("Could not download desktop update: {error}");
        if manual {
            dialog("The update could not be downloaded. Try again later.")
                .show()
                .await;
        }
        return;
    }
    const RESTART: &str = "Restart now";
    if manual
        && dialog(&format!(
            "Sato {version} is ready. It will install when you quit the app."
        ))
        .set_buttons(MessageButtons::OkCancelCustom(
            RESTART.into(),
            "Later".into(),
        ))
        .show()
        .await
            == MessageDialogResult::Custom(RESTART.into())
    {
        app.request_restart();
    }
}

#[derive(Clone, Copy)]
enum Action {
    Check,
    Select(Track),
}

struct UpdatesMenu(Submenu<tauri::Wry>);

#[tauri::command]
pub async fn show_updates_menu(window: tauri::WebviewWindow, x: f64, y: f64) -> tauri::Result<()> {
    // GTK holds a mutable borrow of the popup while it's open. Keep the
    // submenu itself free for the update worker to change its status.
    let popup = Menu::new(&window)?;
    match window.try_state::<UpdatesMenu>().as_deref() {
        Some(UpdatesMenu(menu)) if menu.is_enabled()? => {
            for item in menu.items()? {
                popup.append(&item)?;
            }
        }
        other => {
            let status = match other {
                Some(UpdatesMenu(menu)) => menu.text()?,
                None => "Updates unavailable in this build".into(),
            };
            popup.append(&MenuItem::new(&window, status, false, None::<&str>)?)?;
        }
    }
    window.popup_menu_at(&popup, tauri::LogicalPosition::new(x, y))
}

#[cfg(any(target_os = "macos", test))]
fn in_mac_bundle(exe: &Path) -> bool {
    exe.parent()
        .is_some_and(|dir| dir.ends_with("Contents/MacOS"))
        && exe.ancestors().nth(3).and_then(Path::extension) == Some("app".as_ref())
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    // Outside an app bundle the macOS installer replaces the executable's parent directory.
    #[cfg(target_os = "macos")]
    if !in_mac_bundle(&std::env::current_exe()?) {
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    if app.env().appimage.is_none() {
        return Ok(());
    }
    let marker = app.path().app_config_dir()?.join("testing-updates");
    let mut track = Track::load(&marker)?;
    let check_item = MenuItem::new(app, CHECK_LABEL, true, None::<&str>)?;
    let stable = CheckMenuItem::new(app, "Stable", true, track == Track::Stable, None::<&str>)?;
    let testing = CheckMenuItem::new(
        app,
        "Testing (previews)",
        true,
        track == Track::Testing,
        None::<&str>,
    )?;
    let updates = Submenu::with_items(
        app,
        "Updates",
        true,
        &[
            &check_item,
            &PredefinedMenuItem::separator(app)?,
            &stable,
            &testing,
        ],
    )?;
    #[cfg(target_os = "macos")]
    if let Some(menu) = app.menu() {
        menu.append(&updates)?;
    }
    app.manage(UpdatesMenu(updates.clone()));
    app.manage(Ready::default());
    let failed = failed_attempt(
        &app.path().app_cache_dir()?,
        &app.package_info().version.to_string(),
    );

    // Keep timer checks, manual checks and track changes on one worker.
    let (send, mut actions) = mpsc::unbounded_channel();
    let ids = [
        (check_item.id().clone(), Action::Check),
        (stable.id().clone(), Action::Select(Track::Stable)),
        (testing.id().clone(), Action::Select(Track::Testing)),
    ];
    app.on_menu_event(move |_, event| {
        if let Some((_, action)) = ids.iter().find(|(id, _)| id == event.id())
            && let Err(error) = send.send(*action)
        {
            eprintln!("Failed to queue desktop update check: {error}");
        }
    });
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Some(version) = &failed {
            dialog(&format!(
                "Sato {version} could not be installed. Check for updates to try again or download a new installer from GitHub Releases."
            ))
            .show()
            .await;
        }
        let ready = app.state::<Ready>();
        let mut wait = Duration::from_secs(10);
        loop {
            let action = timeout(wait, actions.recv()).await;
            wait = CHECK_INTERVAL;
            let manual = action.is_ok();
            let should_check = match action {
                Ok(None) => break,
                Ok(Some(Action::Select(next))) if next == track => false,
                Ok(Some(Action::Select(next))) => {
                    match next.save(&marker) {
                        Ok(()) => {
                            track = next;
                            // Don't install a preview after leaving Testing.
                            ready.clear();
                            true
                        }
                        Err(error) => {
                            eprintln!("Failed to save update track: {error}");
                            dialog("Could not save the update track. Check the app’s file permissions.").show().await;
                            false
                        }
                    }
                }
                Ok(Some(Action::Check)) if ready.version().is_some() => {
                    app.request_restart();
                    false
                }
                Ok(Some(Action::Check)) | Err(_) => true,
            };
            if let Err(error) = stable
                .set_checked(track == Track::Stable)
                .and_then(|_| testing.set_checked(track == Track::Testing))
            {
                eprintln!("Failed to display update track: {error}");
            }
            if !should_check {
                continue;
            }
            if let Err(error) = updates
                .set_enabled(false)
                .and_then(|_| updates.set_text("Checking for updates…"))
            {
                eprintln!("Failed to display update status: {error}");
            }
            check(&app, track, manual, failed.as_ref(), &updates).await;
            let label = ready.version().map_or(CHECK_LABEL.into(), |version| {
                format!("Restart to Update to {version}")
            });
            if let Err(error) = updates
                .set_enabled(true)
                .and_then(|_| updates.set_text("Updates"))
                .and_then(|_| check_item.set_text(label))
            {
                eprintln!("Failed to restore update menu: {error}");
            }
        }
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tauri::test::{mock_builder, mock_context, noop_assets};

    #[test]
    fn only_replace_an_app_bundle_on_macos() {
        assert!(in_mac_bundle(Path::new(
            "/Applications/Sato.app/Contents/MacOS/Sato"
        )));
        assert!(!in_mac_bundle(Path::new("target/release/Sato")));
        assert!(!in_mac_bundle(Path::new(
            "target/release/Contents/MacOS/Sato"
        )));
    }

    #[test]
    fn an_update_that_did_not_install_is_reported_once() {
        let dir = std::env::temp_dir().join(format!("sato-attempt-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(failed_attempt(&dir, "0.3.0"), None);
        for (current, failed) in [("0.3.0", Some("0.3.1".into())), ("0.3.1", None)] {
            fs::write(dir.join(ATTEMPT), "0.3.1").unwrap();
            fs::write(dir.join(PACKAGE), "package").unwrap();
            assert_eq!(failed_attempt(&dir, current), failed);
            assert_eq!(fs::read_dir(&dir).unwrap().count(), 0);
        }
        fs::remove_dir(&dir).unwrap();
    }

    #[test]
    fn switching_back_to_stable_waits_for_a_newer_stable_build() {
        let mut context = mock_context(noop_assets());
        context.package_info_mut().version = "0.4.0-testing.2".parse().unwrap();
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        context.config_mut().plugins = serde_json::from_value(config["plugins"].clone()).unwrap();
        let app = mock_builder()
            .plugin(tauri_plugin_updater::Builder::new().build())
            .build(context)
            .unwrap();
        for track in [Track::Stable, Track::Testing] {
            let updater = track.updater(app.handle()).unwrap();
            let offers = |version: &str| {
                let release = json!({
                    "version": version,
                    "url": "https://example.org/update",
                    "signature": "test"
                });
                updater.restore_update(release).unwrap().is_some()
            };
            assert!(!offers("0.3.9"));
            assert!(!offers("0.4.0-testing.2"));
            assert_eq!(offers("0.4.0-testing.3"), track == Track::Testing);
            assert!(offers("0.4.0"));
        }
    }
}
