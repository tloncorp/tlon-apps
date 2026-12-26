use std::sync::atomic::{AtomicI64, Ordering};
use tauri::{Emitter, WebviewWindow, WindowEvent};
use tauri_plugin_notification::NotificationExt;

static UNREAD: AtomicI64 = AtomicI64::new(0);

pub fn setup(window: &WebviewWindow) -> tauri_plugin_notification::Result<()> {
    let main = window.clone();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Focused(true))
            && UNREAD.swap(0, Ordering::Relaxed) > 0
            && let Err(error) = main.set_badge_count(None)
        {
            eprintln!("Failed to clear the notification badge: {error}");
        }
    });

    let main = window.clone();
    window.notification().on_action(move |action| {
        let Some(data) = action.notification().and_then(|n| n.extra().get("data")) else {
            return;
        };
        if let Err(error) = main
            .unminimize()
            .and_then(|()| main.show())
            .and_then(|()| main.set_focus())
            .and_then(|()| main.emit_to(main.label(), "notification-clicked", data))
        {
            eprintln!("Failed to handle notification click: {error}");
        }
    })
}

#[tauri::command]
pub fn show_notification(
    window: WebviewWindow,
    title: String,
    body: String,
    data: serde_json::Value,
) -> Result<(), String> {
    if window.is_focused().map_err(|e| e.to_string())?
        && window.is_visible().map_err(|e| e.to_string())?
    {
        return Ok(());
    }

    window
        .notification()
        .builder()
        .title(title)
        .body(body)
        .extra("data", data)
        .show()
        .map_err(|e| e.to_string())?;

    // Windows only supports overlay icons, not numeric badges.
    #[cfg(not(windows))]
    window
        .set_badge_count(Some(UNREAD.fetch_add(1, Ordering::Relaxed) + 1))
        .map_err(|e| e.to_string())?;
    Ok(())
}
