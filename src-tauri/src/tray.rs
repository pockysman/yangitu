use crate::win32_shell::restore_taskbar_emergency;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

pub fn toggle_window(app: &AppHandle, label: &str) {
    if let Some(win) = app.get_webview_window(label) {
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
        } else {
            let _ = win.show();
            if label == "spotlight" || label == "control-center" || label == "settings" {
                let _ = win.set_focus();
            }
        }
    }
}

pub fn show_and_focus(app: &AppHandle, label: &str) {
    if let Some(win) = app.get_webview_window(label) {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let item_spotlight =
        MenuItem::with_id(app, "spotlight", "Spotlight Search (Alt+Space)", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let item_dock = MenuItem::with_id(app, "toggle-dock", "Show / Hide Dock", true, None::<&str>)?;
    let item_notch =
        MenuItem::with_id(app, "toggle-notch", "Show / Hide Dynamic Island", true, None::<&str>)?;
    let item_menubar =
        MenuItem::with_id(app, "toggle-menubar", "Show / Hide Menu Bar", true, None::<&str>)?;
    let item_widgets =
        MenuItem::with_id(app, "toggle-widgets", "Show / Hide Desktop Widgets", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let item_settings =
        MenuItem::with_id(app, "settings", "Yangitu Settings…", true, None::<&str>)?;
    let item_restore = MenuItem::with_id(
        app,
        "restore-taskbar",
        "Restore Windows Taskbar",
        true,
        None::<&str>,
    )?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let item_quit = MenuItem::with_id(app, "quit", "Quit Yangitu", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &item_spotlight,
            &sep1,
            &item_dock,
            &item_notch,
            &item_menubar,
            &item_widgets,
            &sep2,
            &item_settings,
            &item_restore,
            &sep3,
            &item_quit,
        ],
    )?;

    let icon = app.default_window_icon().cloned();
    let mut builder = TrayIconBuilder::with_id("yangitu-tray")
        .menu(&menu)
        .tooltip("Yangitu — macOS 26 Tahoe Shell")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "spotlight" => toggle_window(app, "spotlight"),
            "toggle-dock" => toggle_window(app, "dock"),
            "toggle-notch" => toggle_window(app, "notch"),
            "toggle-menubar" => toggle_window(app, "menubar"),
            "toggle-widgets" => toggle_window(app, "widgets"),
            "settings" => show_and_focus(app, "settings"),
            "restore-taskbar" => {
                restore_taskbar_emergency();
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
