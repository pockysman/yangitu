mod app_tracker;
mod config;
mod icon_extractor;
mod media_smtc;
mod spotlight_engine;
mod system_control;
mod tray;
mod wallpaper;
mod win32_shell;

use app_tracker::{
    close_window, discover_installed_apps, focus_window, get_foreground_app_name,
    list_running_apps, InstalledApp, RunningApp,
};
use config::{load_config, save_config, YangituConfig, PinnedApp, ShelfItem};
use icon_extractor::get_file_icon_data_url;
use media_smtc::{get_current_media, media_action, MediaInfo};
use serde::Serialize;
use spotlight_engine::{
    copy_to_clipboard, get_clipboard_history, search_spotlight, spawn_clipboard_watcher,
    SpotlightResult,
};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use system_control::{
    get_about_pc, get_audio_state, get_brightness, get_telemetry, set_brightness,
    set_system_mute, set_system_volume, AboutPcInfo, AudioState, BrightnessState, SystemTelemetry,
};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use wallpaper::get_wallpaper_data_url;
use win32_shell::{
    apply_dwm_rounded_corners, configure_overlay_window, empty_recycle_bin,
    enforce_taskbar_hidden_if_needed, get_recycle_bin_info, install_taskbar_panic_hook,
    is_foreground_fullscreen_or_maximized_near_bottom, restore_taskbar_emergency,
    set_taskbar_hidden, shell_open, system_power_action, RecycleBinInfo, TaskbarGuard,
};

pub struct AppState {
    pub config: Arc<Mutex<YangituConfig>>,
    pub installed_apps: Arc<Mutex<Vec<InstalledApp>>>,
    pub last_tick: Arc<Mutex<StateTick>>,
    pub screen_w: Mutex<f64>,
    pub screen_h: Mutex<f64>,
    pub work_bottom: Mutex<f64>,
    pub notch_expanded: Mutex<bool>,
    pub notch_has_media: Mutex<bool>,
    pub last_dock_items: Mutex<usize>,
}

impl Default for StateTick {
    fn default() -> Self {
        Self {
            foreground_app: "Finder".into(),
            running_apps: Vec::new(),
            media: MediaInfo::default(),
            telemetry: SystemTelemetry {
                cpu_percent: 0.0,
                mem_used_gb: 0.0,
                mem_total_gb: 16.0,
                mem_percent: 0.0,
                disk_used_gb: 0.0,
                disk_total_gb: 256.0,
                disk_percent: 0.0,
                battery: system_control::BatteryState {
                    has_battery: false,
                    percent: 100,
                    is_charging: false,
                },
                audio: AudioState {
                    volume: 0.5,
                    muted: false,
                    supported: false,
                },
            },
            recycle_bin: RecycleBinInfo {
                item_count: 0,
                size_bytes: 0,
            },
            dock_should_autohide: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct StateTick {
    pub foreground_app: String,
    pub running_apps: Vec<RunningApp>,
    pub media: MediaInfo,
    pub telemetry: SystemTelemetry,
    pub recycle_bin: RecycleBinInfo,
    pub dock_should_autohide: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct WindowContextInfo {
    pub label: String,
    pub win_x: f64,
    pub win_y: f64,
    pub win_w: f64,
    pub win_h: f64,
    pub screen_w: f64,
    pub screen_h: f64,
    pub wallpaper_data_url: Option<String>,
}

fn get_hwnd(win: &WebviewWindow) -> isize {
    #[cfg(windows)]
    {
        win.hwnd().map(|h| h.0 as isize).unwrap_or(0)
    }
    #[cfg(not(windows))]
    {
        0
    }
}

fn primary_logical_size(app: &AppHandle) -> (f64, f64, f64, f64, f64) {
    if let Ok(Some(mon)) = app.primary_monitor() {
        let scale = mon.scale_factor();
        let pos = mon.position().to_logical::<f64>(scale);
        let size = mon.size().to_logical::<f64>(scale);
        let work = mon.work_area();
        let work_bottom = (work.position.y + work.size.height as i32) as f64 / scale;
        if size.width > 400.0 && size.height > 300.0 {
            return (pos.x, pos.y, size.width, size.height, work_bottom.min(pos.y + size.height));
        }
    }
    (0.0, 0.0, 1536.0, 864.0, 816.0)
}

fn build_shell_window(
    app: &AppHandle,
    label: &str,
    title: &str,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    always_on_top: bool,
    visible: bool,
    no_activate: bool,
    desktop_level: bool,
    rounded_dwm: bool,
) -> tauri::Result<WebviewWindow> {
    let win = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(w, h)
        .position(x, y)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(always_on_top)
        .visible(visible)
        .build()?;

    let hwnd = get_hwnd(&win);
    configure_overlay_window(hwnd, no_activate, desktop_level);
    if rounded_dwm {
        apply_dwm_rounded_corners(hwnd);
    }
    let _ = win.set_position(LogicalPosition::new(x, y));
    let _ = win.set_size(LogicalSize::new(w, h));
    Ok(win)
}

fn compute_dock_geometry(
    sw: f64,
    sh: f64,
    work_bottom: f64,
    cfg: &YangituConfig,
    total_items: usize,
) -> (f64, f64, f64, f64) {
    let item_count = total_items.max(4) as f64;
    let max_avail_w = (sw - 24.0).max(360.0);
    // Dynamically shrink effective icon size when many apps are open so the Dock never overflows
    let fit_icon = ((max_avail_w - 84.0) / item_count - 10.0).clamp(28.0, 72.0);
    let eff_icon = (cfg.dock.icon_size as f64).clamp(32.0, 72.0).min(fit_icon);
    let slot = eff_icon + 12.0;
    let raw_w = item_count * slot + 96.0;
    let w = raw_w.clamp(340.0, max_avail_w);
    let margin = (cfg.dock.bottom_margin as f64).clamp(0.0, 36.0);
    let h = (eff_icon * cfg.dock.magnification.clamp(1.0, 2.0) as f64 + 44.0 + margin)
        .clamp(92.0, 176.0);
    let x = ((sw - w) / 2.0).max(0.0);
    let bottom_anchor = if cfg.dock.hide_windows_taskbar {
        sh
    } else {
        work_bottom.min(sh)
    };
    let y = (bottom_anchor - h).max(0.0);
    (x, y, w, h)
}

pub fn reposition_dock(app: &AppHandle, state: &AppState) {
    let (sx, sy, sw, sh, wb) = primary_logical_size(app);
    *state.screen_w.lock().unwrap() = sw;
    *state.screen_h.lock().unwrap() = sh;
    *state.work_bottom.lock().unwrap() = wb;
    let cfg = state.config.lock().unwrap().clone();
    let total = *state.last_dock_items.lock().unwrap();
    let (dx, dy, dw, dh) = compute_dock_geometry(sw, sh, wb, &cfg, total);
    if let Some(win) = app.get_webview_window("dock") {
        let _ = win.set_size(LogicalSize::new(dw, dh));
        let _ = win.set_position(LogicalPosition::new(sx + dx, sy + dy));
    }
}

pub fn reposition_notch(app: &AppHandle, state: &AppState) {
    let (sx, sy, sw, sh, _) = primary_logical_size(app);
    *state.screen_w.lock().unwrap() = sw;
    *state.screen_h.lock().unwrap() = sh;
    let cfg = state.config.lock().unwrap().clone();
    let scale = (cfg.notch.scale as f64).clamp(0.8, 1.35);
    let expanded = *state.notch_expanded.lock().unwrap();
    let has_media = *state.notch_has_media.lock().unwrap();
    let (base_w, base_h) = if expanded {
        (392.0, 178.0)
    } else if has_media {
        (232.0, 32.0)
    } else {
        (136.0, 30.0)
    };
    let w = (base_w * scale).min((sw - 24.0).max(120.0));
    let h = (base_h * scale).min((sh * 0.4).max(30.0));
    let x = sx + ((sw - w) / 2.0).max(0.0);
    if let Some(win) = app.get_webview_window("notch") {
        let _ = win.set_size(LogicalSize::new(w, h));
        let _ = win.set_position(LogicalPosition::new(x, sy));
    }
}

pub fn apply_config_side_effects(app: &AppHandle, cfg: &YangituConfig) {
    let _ = set_taskbar_hidden(cfg.dock.hide_windows_taskbar);

    if let Some(w) = app.get_webview_window("menubar") {
        if cfg.menubar_enabled {
            let _ = w.show();
        } else {
            let _ = w.hide();
        }
    }
    if let Some(w) = app.get_webview_window("notch") {
        if cfg.notch.enabled {
            let _ = w.show();
        } else {
            let _ = w.hide();
        }
    }
    if let Some(w) = app.get_webview_window("dock") {
        if cfg.dock.enabled {
            let _ = w.show();
        } else {
            let _ = w.hide();
        }
    }
    if let Some(w) = app.get_webview_window("widgets") {
        if cfg.widgets.enabled {
            let _ = w.show();
            configure_overlay_window(get_hwnd(&w), false, true);
        } else {
            let _ = w.hide();
        }
    }

    let state = app.state::<AppState>();
    reposition_dock(app, &state);
    reposition_notch(app, &state);

    let _ = app.emit("yangitu:config-updated", cfg.clone());
}

// --- Tauri Commands ---

#[tauri::command]
fn get_config(state: tauri::State<'_, AppState>) -> YangituConfig {
    state.config.lock().unwrap().clone()
}

#[tauri::command]
fn update_config(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    new_config: YangituConfig,
) -> Result<YangituConfig, String> {
    save_config(&new_config)?;
    {
        let mut g = state.config.lock().unwrap();
        *g = new_config.clone();
    }
    apply_config_side_effects(&app, &new_config);
    Ok(new_config)
}

#[tauri::command]
fn get_window_context(
    win: WebviewWindow,
    state: tauri::State<'_, AppState>,
) -> WindowContextInfo {
    let sw = *state.screen_w.lock().unwrap();
    let sh = *state.screen_h.lock().unwrap();
    let scale = win.scale_factor().unwrap_or(1.0);
    let pos = win
        .outer_position()
        .unwrap_or(PhysicalPosition::new(0, 0))
        .to_logical::<f64>(scale);
    let size = win
        .inner_size()
        .map(|s| s.to_logical::<f64>(scale))
        .unwrap_or(LogicalSize::new(sw, sh));

    WindowContextInfo {
        label: win.label().to_string(),
        win_x: pos.x,
        win_y: pos.y,
        win_w: size.width,
        win_h: size.height,
        screen_w: sw,
        screen_h: sh,
        wallpaper_data_url: get_wallpaper_data_url(),
    }
}

#[tauri::command]
fn get_wallpaper() -> Option<String> {
    get_wallpaper_data_url()
}

#[tauri::command]
fn get_app_icon(path: String) -> Option<String> {
    get_file_icon_data_url(&path)
}

#[tauri::command]
fn launch_app(path: String, args: Vec<String>) -> Result<(), String> {
    shell_open(&path, &args)
}

#[tauri::command]
fn focus_or_launch_app(hwnd: Option<isize>, path: String, args: Vec<String>) -> Result<(), String> {
    if let Some(h) = hwnd {
        if h != 0 && focus_window(h).is_ok() {
            return Ok(());
        }
    }
    shell_open(&path, &args)
}

#[tauri::command]
fn close_app_window(hwnd: isize) -> Result<(), String> {
    close_window(hwnd)
}

#[tauri::command]
fn get_installed_apps(state: tauri::State<'_, AppState>) -> Vec<InstalledApp> {
    state.installed_apps.lock().unwrap().clone()
}

#[tauri::command]
fn rescan_installed_apps(state: tauri::State<'_, AppState>) -> Vec<InstalledApp> {
    let apps = discover_installed_apps();
    *state.installed_apps.lock().unwrap() = apps.clone();
    apps
}

#[tauri::command]
fn pin_app_to_dock(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    name: String,
    path: String,
    args: Vec<String>,
) -> Result<YangituConfig, String> {
    let mut cfg = state.config.lock().unwrap().clone();
    let exists = cfg
        .dock
        .pinned_apps
        .iter()
        .any(|p| p.path.eq_ignore_ascii_case(&path));
    if !exists {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        cfg.dock.pinned_apps.push(PinnedApp {
            id: format!("pin-{}", ts),
            name,
            path,
            args,
            kind: "app".into(),
        });
        save_config(&cfg)?;
        *state.config.lock().unwrap() = cfg.clone();
        apply_config_side_effects(&app, &cfg);
    }
    Ok(cfg)
}

#[tauri::command]
fn unpin_app_from_dock(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    path: String,
) -> Result<YangituConfig, String> {
    let mut cfg = state.config.lock().unwrap().clone();
    cfg.dock
        .pinned_apps
        .retain(|p| !p.path.eq_ignore_ascii_case(&path));
    save_config(&cfg)?;
    *state.config.lock().unwrap() = cfg.clone();
    apply_config_side_effects(&app, &cfg);
    Ok(cfg)
}

#[tauri::command]
fn resize_notch(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    expanded: bool,
    has_media: Option<bool>,
) -> Result<(), String> {
    *state.notch_expanded.lock().unwrap() = expanded;
    if let Some(hm) = has_media {
        *state.notch_has_media.lock().unwrap() = hm;
    }
    reposition_notch(&app, &state);
    Ok(())
}

#[tauri::command]
fn add_shelf_items(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    paths: Vec<String>,
) -> Result<YangituConfig, String> {
    let mut cfg = state.config.lock().unwrap().clone();
    for raw in paths {
        let p = std::path::Path::new(&raw);
        if !p.exists() {
            continue;
        }
        if cfg
            .notch
            .drop_shelf
            .iter()
            .any(|it| it.path.eq_ignore_ascii_case(&raw))
        {
            continue;
        }
        let name = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("File")
            .to_string();
        let size_bytes = std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        cfg.notch.drop_shelf.insert(
            0,
            ShelfItem {
                id: format!("shelf-{}", ts),
                name,
                path: raw,
                size_bytes,
            },
        );
    }
    cfg.notch.drop_shelf.truncate(20);
    save_config(&cfg)?;
    *state.config.lock().unwrap() = cfg.clone();
    let _ = app.emit("yangitu:config-updated", cfg.clone());
    Ok(cfg)
}

#[tauri::command]
fn remove_shelf_item(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<YangituConfig, String> {
    let mut cfg = state.config.lock().unwrap().clone();
    cfg.notch.drop_shelf.retain(|it| it.id != id);
    save_config(&cfg)?;
    *state.config.lock().unwrap() = cfg.clone();
    let _ = app.emit("yangitu:config-updated", cfg.clone());
    Ok(cfg)
}

#[tauri::command]
fn clear_shelf(app: AppHandle, state: tauri::State<'_, AppState>) -> Result<YangituConfig, String> {
    let mut cfg = state.config.lock().unwrap().clone();
    cfg.notch.drop_shelf.clear();
    save_config(&cfg)?;
    *state.config.lock().unwrap() = cfg.clone();
    let _ = app.emit("yangitu:config-updated", cfg.clone());
    Ok(cfg)
}

#[tauri::command]
fn resize_dock_to_fit(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    total_items: usize,
) -> Result<(), String> {
    *state.last_dock_items.lock().unwrap() = total_items.max(4);
    reposition_dock(&app, &state);
    Ok(())
}

#[tauri::command]
fn get_audio() -> AudioState {
    get_audio_state()
}

#[tauri::command]
fn set_volume(level: f32) -> Result<AudioState, String> {
    set_system_volume(level)
}

#[tauri::command]
fn set_mute(muted: bool) -> Result<AudioState, String> {
    set_system_mute(muted)
}

#[tauri::command]
fn get_display_brightness() -> BrightnessState {
    get_brightness()
}

#[tauri::command]
fn set_display_brightness(level: u32) -> BrightnessState {
    set_brightness(level)
}

#[tauri::command]
fn trigger_media(action: String) -> Result<bool, String> {
    media_action(&action)
}

#[tauri::command]
fn query_spotlight(
    state: tauri::State<'_, AppState>,
    query: String,
    category: String,
) -> Vec<SpotlightResult> {
    let apps = state.installed_apps.lock().unwrap().clone();
    search_spotlight(&query, &category, &apps)
}

#[tauri::command]
fn get_clipboard_items() -> Vec<spotlight_engine::ClipboardEntry> {
    get_clipboard_history()
}

#[tauri::command]
fn copy_text(text: String) -> Result<(), String> {
    copy_to_clipboard(&text)
}

#[tauri::command]
fn run_system_action(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    action: String,
) -> Result<(), String> {
    if action == "settings" {
        tray::show_and_focus(&app, "settings");
        return Ok(());
    }
    if action == "toggle-spotlight" || action == "spotlight" {
        tray::toggle_window(&app, "spotlight");
        return Ok(());
    }
    if action == "spotlight:apps" {
        if let Some(win) = app.get_webview_window("spotlight") {
            let _ = win.show();
            let _ = win.set_focus();
            let _ = app.emit("yangitu:spotlight-category", "apps");
        }
        return Ok(());
    }
    if action == "toggle-control-center" {
        tray::toggle_window(&app, "control-center");
        return Ok(());
    }
    if let Some(theme) = action.strip_prefix("theme:") {
        let mut cfg = state.config.lock().unwrap().clone();
        cfg.theme = theme.to_string();
        let _ = save_config(&cfg);
        *state.config.lock().unwrap() = cfg.clone();
        apply_config_side_effects(&app, &cfg);
        return Ok(());
    }
    match action.as_str() {
        "toggle-autohide" => {
            let mut cfg = state.config.lock().unwrap().clone();
            cfg.dock.auto_hide = !cfg.dock.auto_hide;
            let _ = save_config(&cfg);
            *state.config.lock().unwrap() = cfg.clone();
            apply_config_side_effects(&app, &cfg);
            Ok(())
        }
        "toggle-taskbar" => {
            let mut cfg = state.config.lock().unwrap().clone();
            cfg.dock.hide_windows_taskbar = !cfg.dock.hide_windows_taskbar;
            let _ = save_config(&cfg);
            *state.config.lock().unwrap() = cfg.clone();
            apply_config_side_effects(&app, &cfg);
            Ok(())
        }
        "toggle-widgets" => {
            let mut cfg = state.config.lock().unwrap().clone();
            cfg.widgets.enabled = !cfg.widgets.enabled;
            let _ = save_config(&cfg);
            *state.config.lock().unwrap() = cfg.clone();
            apply_config_side_effects(&app, &cfg);
            Ok(())
        }
        "toggle-mute" => {
            let cur = get_audio_state();
            let _ = set_system_mute(!cur.muted);
            Ok(())
        }
        "empty-trash" => empty_recycle_bin(),
        "restore-taskbar" => {
            restore_taskbar_emergency();
            let mut cfg = state.config.lock().unwrap().clone();
            cfg.dock.hide_windows_taskbar = false;
            let _ = save_config(&cfg);
            *state.config.lock().unwrap() = cfg.clone();
            apply_config_side_effects(&app, &cfg);
            Ok(())
        }
        "quit" => {
            restore_taskbar_emergency();
            app.exit(0);
            Ok(())
        }
        _ => system_power_action(&action),
    }
}

#[tauri::command]
fn get_about_info() -> AboutPcInfo {
    get_about_pc()
}

#[tauri::command]
fn get_state_snapshot(state: tauri::State<'_, AppState>) -> StateTick {
    state.last_tick.lock().unwrap().clone()
}

#[tauri::command]
fn hide_window_by_label(app: AppHandle, label: String) {
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.hide();
    }
}

#[tauri::command]
fn open_settings_tab(app: AppHandle, tab: String) {
    tray::show_and_focus(&app, "settings");
    let _ = app.emit("yangitu:settings-tab", tab);
}

#[tauri::command]
fn open_spotlight_category(app: AppHandle, category: String) {
    tray::show_and_focus(&app, "spotlight");
    let _ = app.emit("yangitu:spotlight-category", category);
}

fn spawn_state_publisher(
    app: AppHandle,
    cfg_arc: Arc<Mutex<YangituConfig>>,
    tick_arc: Arc<Mutex<StateTick>>,
) {
    std::thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }

        let mut tick_count: u64 = 0;
        let mut last_telemetry = get_telemetry();
        let mut last_media = get_current_media();
        let mut last_bin = get_recycle_bin_info();

        loop {
            let foreground_app = get_foreground_app_name();
            let running_apps = list_running_apps();
            let (auto_hide, hide_tb) = cfg_arc
                .lock()
                .map(|c| (c.dock.auto_hide, c.dock.hide_windows_taskbar))
                .unwrap_or((false, false));
            let dock_should_autohide =
                auto_hide && is_foreground_fullscreen_or_maximized_near_bottom();

            if tick_count % 3 == 0 && hide_tb {
                enforce_taskbar_hidden_if_needed(true);
            }

            if tick_count % 2 == 0 {
                last_media = get_current_media();
            }
            if tick_count % 3 == 0 {
                last_telemetry = get_telemetry();
            }
            if tick_count % 6 == 0 {
                last_bin = get_recycle_bin_info();
            }

            let tick = StateTick {
                foreground_app,
                running_apps,
                media: last_media.clone(),
                telemetry: last_telemetry.clone(),
                recycle_bin: last_bin.clone(),
                dock_should_autohide,
            };

            if let Ok(mut g) = tick_arc.lock() {
                *g = tick.clone();
            }
            let _ = app.emit("yangitu:state-tick", tick);
            tick_count = tick_count.wrapping_add(1);
            std::thread::sleep(Duration::from_millis(850));
        }
    });
}

pub fn run() {
    install_taskbar_panic_hook();
    let _taskbar_guard = TaskbarGuard;

    let cfg = load_config();
    let cfg_arc = Arc::new(Mutex::new(cfg.clone()));
    let installed_arc = Arc::new(Mutex::new(Vec::<InstalledApp>::new()));
    let tick_arc = Arc::new(Mutex::new(StateTick::default()));

    // Pre-warm wallpaper cache & Start Menu apps on background threads for instant startup
    std::thread::spawn(|| {
        let _ = get_wallpaper_data_url();
    });
    let installed_bg = installed_arc.clone();
    std::thread::spawn(move || {
        let found = discover_installed_apps();
        if let Ok(mut g) = installed_bg.lock() {
            *g = found;
        }
    });

    spawn_clipboard_watcher();

    let tick_for_setup = tick_arc.clone();
    tauri::Builder::default()
        .manage(AppState {
            config: cfg_arc.clone(),
            installed_apps: installed_arc,
            last_tick: tick_arc,
            screen_w: Mutex::new(1536.0),
            screen_h: Mutex::new(864.0),
            work_bottom: Mutex::new(816.0),
            notch_expanded: Mutex::new(false),
            notch_has_media: Mutex::new(false),
            last_dock_items: Mutex::new((cfg.dock.pinned_apps.len() + 4).max(6)),
        })
        .on_window_event(|window, event| {
            // Minimize to tray instead of closing/quitting — only Tray "Quit Yangitu" exits
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed
                        && shortcut.matches(Modifiers::ALT, Code::Space)
                    {
                        tray::toggle_window(app, "spotlight");
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let handle = app.handle().clone();
            let (sx, sy, sw, sh, wb) = primary_logical_size(&handle);
            {
                let st = app.state::<AppState>();
                *st.screen_w.lock().unwrap() = sw;
                *st.screen_h.lock().unwrap() = sh;
                *st.work_bottom.lock().unwrap() = wb;
            }

            let cur_cfg = cfg_arc.lock().unwrap().clone();

            // 1. Menu Bar (top edge, full width, macOS 26 Tahoe transparent)
            let _ = build_shell_window(
                &handle,
                "menubar",
                "Yangitu Menu Bar",
                sx,
                sy,
                sw,
                32.0,
                true,
                cur_cfg.menubar_enabled,
                true,
                false,
                false,
            );

            // 2. Dynamic Island / Notch (top center, OLED matte black, dynamically scaled)
            let notch_scale = (cur_cfg.notch.scale as f64).clamp(0.8, 1.35);
            let notch_w = (136.0 * notch_scale).min((sw - 24.0).max(120.0));
            let notch_h = (30.0 * notch_scale).min((sh * 0.4).max(30.0));
            let _ = build_shell_window(
                &handle,
                "notch",
                "Yangitu Dynamic Island",
                sx + (sw - notch_w) / 2.0,
                sy,
                notch_w,
                notch_h,
                true,
                cur_cfg.notch.enabled,
                false,
                false,
                false,
            );

            // 3. Liquid Glass Dock (bottom center, dynamically sized)
            let initial_items = (cur_cfg.dock.pinned_apps.len() + 4).max(6);
            let (dx, dy, dw, dh) = compute_dock_geometry(sw, sh, wb, &cur_cfg, initial_items);
            let _ = build_shell_window(
                &handle,
                "dock",
                "Yangitu Dock",
                sx + dx,
                sy + dy,
                dw,
                dh,
                true,
                cur_cfg.dock.enabled,
                false,
                false,
                false,
            );

            // 4. Desktop Widgets (top-right, desktop level behind regular windows)
            let wid_w = 304.0;
            let wid_h = (sh - 168.0).clamp(480.0, 620.0);
            let _ = build_shell_window(
                &handle,
                "widgets",
                "Yangitu Widgets",
                sx + sw - wid_w - 16.0,
                sy + 44.0,
                wid_w,
                wid_h,
                false,
                cur_cfg.widgets.enabled,
                false,
                true,
                false,
            );

            // 5. Spotlight Search (centered overlay, dynamically bounded, hidden until Alt+Space)
            let sp_w = 660.0f64.min(sw * 0.86);
            let sp_h = 468.0f64.min(sh * 0.72);
            let _ = build_shell_window(
                &handle,
                "spotlight",
                "Yangitu Spotlight",
                sx + (sw - sp_w) / 2.0,
                sy + (sh - sp_h) * 0.28,
                sp_w,
                sp_h,
                true,
                false,
                false,
                false,
                true,
            );

            // 6. Control Center (top-right dropdown, dynamically bounded, hidden until opened)
            let cc_w = 344.0f64.min(sw * 0.8);
            let cc_h = 520.0f64.min(sh * 0.78);
            let _ = build_shell_window(
                &handle,
                "control-center",
                "Yangitu Control Center",
                sx + sw - cc_w - 12.0,
                sy + 38.0,
                cc_w,
                cc_h,
                true,
                false,
                false,
                false,
                true,
            );

            // 7. System Settings (centered macOS Tahoe 2-pane window, dynamically bounded)
            let st_w = 840.0f64.min(sw * 0.88);
            let st_h = 580.0f64.min(sh * 0.84);
            let _ = build_shell_window(
                &handle,
                "settings",
                "Yangitu Settings",
                sx + (sw - st_w) / 2.0,
                sy + (sh - st_h) / 2.0,
                st_w,
                st_h,
                false,
                false,
                false,
                false,
                true,
            );

            // Register Alt+Space global hotkey (non-fatal if another app owns it)
            let shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);
            let _ = app.global_shortcut().register(shortcut);

            // Setup tray menu
            let _ = tray::setup_tray(&handle);

            // Apply initial taskbar setting (default false)
            if cur_cfg.dock.hide_windows_taskbar {
                let _ = set_taskbar_hidden(true);
            }

            // Start real-time state emitter
            spawn_state_publisher(handle, cfg_arc.clone(), tick_for_setup);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            update_config,
            get_window_context,
            get_wallpaper,
            get_app_icon,
            launch_app,
            focus_or_launch_app,
            close_app_window,
            get_installed_apps,
            rescan_installed_apps,
            pin_app_to_dock,
            unpin_app_from_dock,
            resize_notch,
            add_shelf_items,
            remove_shelf_item,
            clear_shelf,
            resize_dock_to_fit,
            get_audio,
            set_volume,
            set_mute,
            get_display_brightness,
            set_display_brightness,
            trigger_media,
            query_spotlight,
            get_clipboard_items,
            copy_text,
            run_system_action,
            get_about_info,
            get_state_snapshot,
            hide_window_by_label,
            open_settings_tab,
            open_spotlight_category,
        ])
        .build(tauri::generate_context!())
        .expect("error while building yangitu")
        .run(|_app, event| match event {
            tauri::RunEvent::ExitRequested { api, code, .. } => {
                // Keep living in System Tray when windows close; only explicit app.exit(0) quits
                if code.is_none() {
                    api.prevent_exit();
                }
            }
            tauri::RunEvent::Exit => {
                restore_taskbar_emergency();
            }
            _ => {}
        });
}
