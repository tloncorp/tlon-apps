#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod notifications;
mod ship;
mod updates;

use std::sync::{Arc, Mutex};
use tauri::{
    Manager, RESTART_EXIT_CODE, RunEvent, Url, WebviewWindowBuilder, webview::NewWindowResponse,
};

fn app_url(url: &Url, dev_url: Option<&Url>) -> bool {
    if let Some(dev_url) = dev_url {
        return url.origin() == dev_url.origin();
    }
    // Custom schemes have opaque origins. WebView2 maps them to HTTP.
    let (scheme, host) = if cfg!(windows) {
        ("http", "tauri.localhost")
    } else {
        ("tauri", "localhost")
    };
    url.scheme() == scheme && url.host_str() == Some(host) && url.port().is_none()
}

fn open_external(url: &Url) {
    if matches!(url.scheme(), "https" | "http" | "mailto" | "tel")
        && let Err(error) = tauri_plugin_opener::open_url(url.as_str(), None::<&str>)
    {
        eprintln!("Failed to open link: {error}");
    }
}

// WebKit sends iframe loads to the same navigation handler as top-level
// links. Admit only the exact URL validated for the active browser viewer.
#[derive(Clone, Default)]
struct Viewer(Arc<Mutex<Option<Url>>>);

#[tauri::command]
fn set_viewer(viewer: tauri::State<'_, Viewer>, url: Option<Url>) -> Result<(), String> {
    if url
        .as_ref()
        .is_some_and(|url| !matches!(url.scheme(), "https" | "http"))
    {
        return Err("Invalid browser viewer URL".into());
    }
    *viewer.0.lock().unwrap() = url;
    Ok(())
}

#[tauri::command]
async fn confirm_dialog(message: String) -> bool {
    use rfd::{AsyncMessageDialog, MessageButtons, MessageDialogResult};
    AsyncMessageDialog::new()
        .set_title("Sato")
        .set_description(message)
        .set_buttons(MessageButtons::OkCancel)
        .show()
        .await
        == MessageDialogResult::Ok
}

fn main() {
    let mut restarting = false;
    tauri::Builder::default()
        // Two processes must never write the same cache under different logins.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main")
                && let Err(error) = window.unminimize().and_then(|_| window.set_focus())
            {
                eprintln!("Failed to focus window: {error}");
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(db::Database::default())
        .invoke_handler(tauri::generate_handler![
            confirm_dialog,
            set_viewer,
            ship::login,
            ship::restore_session,
            ship::logout,
            ship::ship_request,
            ship::cancel_request,
            db::db_init,
            db::db_execute,
            db::db_migrate,
            db::db_purge,
            notifications::show_notification,
            updates::show_updates_menu,
        ])
        .setup(|app| {
            app.manage(ship::Ship::new()?);
            let viewer = Viewer::default();
            app.manage(viewer.clone());
            let config = app.config();
            let dev_url = config.build.dev_url.clone().filter(|_| tauri::is_dev());
            let window = WebviewWindowBuilder::from_config(app, &config.app.windows[0])?
                // The macOS overlay keeps the native window controls.
                .decorations(cfg!(target_os = "macos"))
                .on_navigation(move |url| {
                    if app_url(url, dev_url.as_ref())
                        || matches!(url.as_str(), "about:srcdoc" | "about:blank")
                        || viewer.0.lock().unwrap().as_ref() == Some(url)
                    {
                        return true;
                    }
                    open_external(url);
                    false
                })
                .on_new_window(|url, _| {
                    open_external(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
            notifications::setup(&window)?;
            if !tauri::is_dev()
                && let Err(error) = updates::setup(app.handle())
            {
                eprintln!("Could not enable desktop updates: {error}");
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Failed to run Sato")
        .run(move |app, event| match event {
            RunEvent::ExitRequested { code, .. } => {
                restarting = code == Some(RESTART_EXIT_CODE);
            }
            RunEvent::Exit => updates::install_on_exit(app, restarting),
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_app_can_navigate_inside_the_window() {
        let dev = Url::parse("http://localhost:1420").unwrap();
        assert!(app_url(&dev, Some(&dev)));
        assert!(!app_url(&dev, None));
        assert_eq!(
            app_url(&Url::parse("tauri://localhost/").unwrap(), None),
            !cfg!(windows)
        );
        assert_eq!(
            app_url(
                &Url::parse("http://tauri.localhost/apps/groups/").unwrap(),
                None
            ),
            cfg!(windows)
        );
        for url in [
            "http://localhost:14200",
            "tauri://localhost.example",
            "https://tauri.localhost.example",
            "file:///tmp/file",
        ] {
            let url = Url::parse(url).unwrap();
            assert!(!app_url(&url, None));
            assert!(!app_url(&url, Some(&dev)));
        }
    }
}
