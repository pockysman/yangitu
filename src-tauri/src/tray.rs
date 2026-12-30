use crate::win32_shell::restore_taskbar_emergency;
use crate::{schedule_open_window, schedule_toggle_window};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::AppHandle;

pub fn toggle_window(app: &AppHandle, label: &str) {
    schedule_toggle_window(app.clone(), label.to_string());
}

pub fn show_and_focus(app: &AppHandle, label: &str) {
    schedule_open_window(app.clone(), label.to_string(), None);
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let item_settings =
        MenuItem::with_id(app, "settings", "Yangitu Settings", true, None::<&str>)?;
    let item_quit = MenuItem::with_id(app, "quit", "Quit Yangitu", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&item_settings, &item_quit])?;

    let icon = app.default_window_icon().cloned();
    let mut builder = TrayIconBuilder::with_id("yangitu-tray")
        .menu(&menu)
        .tooltip("Yangitu")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "settings" => {
                show_and_focus(app, "settings");
            }
            "quit" => {
                restore_taskbar_emergency();
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_and_focus(tray.app_handle(), "settings");
            }
        });

    if let Some(ic) = icon {
        builder = builder.icon(ic);
    }

    let _ = builder.build(app)?;
    Ok(())
}
