mod app_tracker;
mod audio_mixer;
mod config;
mod crash_reporter;
mod gaming_mode;
mod gcal_sync;
mod icon_extractor;
mod lyrics;
mod media_smtc;
mod quick_share;
mod screenshot_watcher;
mod social_notif;
mod spotlight_engine;
mod system_control;
mod tray;
mod tray_items;
mod transliterate;
mod updater;
mod usb_drives;
mod wallpaper;
mod wifi_manager;
mod win32_shell;

use app_tracker::{
    close_window, discover_installed_apps, focus_window, get_foreground_app_name,
    list_app_window_previews, list_running_apps, AppWindowPreview, InstalledApp, RunningApp,
};
use config::{
    load_config, save_config, AppointmentItem, PinnedApp, ShelfItem, StickyNoteItem, YangituConfig,
};
use icon_extractor::get_file_icon_data_url;
use media_smtc::{get_current_media, media_action, seek_media, MediaInfo};
use social_notif::NotifHistoryItem;
use usb_drives::RemovableDriveInfo;
use serde::Serialize;
use spotlight_engine::{
    copy_to_clipboard, get_clipboard_history, search_spotlight, spawn_clipboard_watcher,
    SpotlightResult,
};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use system_control::{
    get_about_pc, get_audio_state, get_battery_state, get_brightness, get_telemetry,
    set_brightness, set_system_mute, set_system_volume, AboutPcInfo, AudioState, BrightnessState,
    SystemTelemetry,
};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use wallpaper::get_wallpaper_info;
use win32_shell::{
    animate_close_window, animate_minimize_window, animate_restore_window,
    apply_messaging_banner_suppression, build_monitor_metrics, configure_overlay_window,
    disable_dwm_window_frame, empty_recycle_bin,
    enable_native_minimize_animation, enforce_taskbar_hidden_if_needed, get_autostart_enabled,
    get_cursor_pos_phys, get_primary_screen_phys, get_recycle_bin_info, hide_window_native,
    is_foreground_covering_edge, is_foreground_fullscreen_or_maximized_near_bottom,
    is_foreground_yangitu, is_window_foreground, is_window_minimized,
    open_windows_start_menu, pick_file_dialog,
    restore_taskbar_emergency, restore_taskbar_on_quit, set_autostart_enabled, set_focus_dnd, set_osd_suppress_active,
    set_power_banner_suppressed, set_taskbar_hidden, set_volume_hook_active,
    set_screenshot_banner_suppressed, set_windows_taskbar_autohide,
    shell_open,
    show_window_no_activate,
    start_osd_win_event_hook, start_volume_key_hook, suppress_native_volume_brightness_osd,
    system_power_action, trim_process_tree_memory, MonitorMetrics, RecycleBinInfo, TaskbarGuard,
};

const NOTCH_CANVAS_W: f64 = 620.0;
const NOTCH_CANVAS_H: f64 = 244.0;

fn compute_status_pills_rect(
    sx: f64,
    sy: f64,
    sw: f64,
    sh: f64,
    wb: f64,
    hide_tb: bool,
    position: &str,
    desired_w: f64,
) -> (f64, f64, f64, f64) {
    let pw = desired_w.min((sw - 20.0).max(200.0));
    let ph = 64.0;
    let is_left = position.ends_with("left");
    let is_bottom = position.starts_with("bottom");
    let x = if is_left {
        sx + 10.0
    } else {
        sx + sw - pw - 10.0
    };
    let y = if is_bottom {
        let anchor = if hide_tb { sy + sh } else { sy + wb.min(sh) };
        (anchor - ph).max(sy)
    } else {
        sy
    };
    (x, y, pw, ph)
}

fn effective_primary_pills_pos(cfg: &YangituConfig) -> String {
    if cfg.status_pills_split {
        if cfg.status_pills_split_edge == "bottom" {
            "bottom-right".to_string()
        } else {
            "top-right".to_string()
        }
    } else {
        cfg.status_pills_position.clone()
    }
}

fn effective_left_pills_pos(cfg: &YangituConfig) -> String {
    if cfg.status_pills_split_edge == "bottom" {
        "bottom-left".to_string()
    } else {
        "top-left".to_string()
    }
}

fn pill_owner_pos(cfg: &YangituConfig, pill_id: &str) -> String {
    if cfg.status_pills_split {
        if cfg.status_pills_left_items.iter().any(|x| x == pill_id) {
            return effective_left_pills_pos(cfg);
        }
        return effective_primary_pills_pos(cfg);
    }
    cfg.status_pills_position.clone()
}

#[derive(Debug, Clone, Serialize)]
pub struct HudEvent {
    pub kind: String, // "volume" | "brightness" | "charging" | "unplugged" | "low-battery" | "focus-*" | "quick-share"
    pub value: u32,   // 0..=100 (or minutes for focus)
    pub muted: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

// Keep safe low-memory flags WITHOUT --renderer-process-limit=1 (which crashes WebView2 on destroy/recreate)
const WEBVIEW_LOW_MEM_ARGS: &str = "--disable-extensions --disable-background-networking --disable-sync --disable-default-apps --disable-component-update --disable-features=Translate,BackForwardCache,MediaRouter --js-flags=--max-old-space-size=64";

pub struct AppState {
    pub config: Arc<Mutex<YangituConfig>>,
    pub installed_apps: Arc<Mutex<Vec<InstalledApp>>>,
    pub last_tick: Arc<Mutex<StateTick>>,
    pub screen_w: Mutex<f64>,
    pub screen_h: Mutex<f64>,
    pub work_bottom: Mutex<f64>,
    pub notch_expanded: Mutex<bool>,
    pub notch_has_media: Mutex<bool>,
    pub notch_mode: Mutex<String>,
    pub notch_width_hint: Mutex<Option<f64>>,
    pub notch_hitbox: Arc<Mutex<(f64, f64, f64)>>, // (active_w, active_h, active_y_offset)
    pub last_dock_items: Mutex<usize>,
    pub dock_revealed: Arc<Mutex<bool>>,
    pub settings_maximized: Mutex<bool>,
    pub window_gen: Arc<Mutex<std::collections::HashMap<String, u64>>>,
    pub gcal_events: Arc<Mutex<Vec<AppointmentItem>>>,
    pub notif_history: Arc<Mutex<Vec<NotifHistoryItem>>>,
    pub update_info: Arc<Mutex<updater::UpdateInfo>>,
    pub gaming_status: Arc<Mutex<gaming_mode::GamingStatus>>,
    pub dock_hitbox: Arc<Mutex<(f64, f64, f64)>>, // (shelf_w, shelf_h, bottom_margin)
    pub dock_popup_hitbox: Arc<Mutex<Option<(f64, f64, f64, f64)>>>, // (x, y, w, h) relative to dock window
    pub monitor_metrics: Arc<Mutex<MonitorMetrics>>,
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
                gpu_percent: 0.0,
                gpu_name: String::new(),
                disk_used_gb: 0.0,
                disk_total_gb: 256.0,
                disk_percent: 0.0,
                battery: system_control::BatteryState {
                    has_battery: false,
                    percent: 100,
                    is_charging: false,
                    energy_saver: false,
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
            removable_drives: Vec::new(),
            wifi_radio_on: true,
            wifi_connected: false,
            wifi_signal: 0,
            dock_should_autohide: false,
            fullscreen_active: false,
            gaming_active: false,
            active_game_name: None,
            monitor: MonitorMetrics::default(),
            dominant_rgb: [10, 132, 255],
            dominant_hex: "#0A84FF".into(),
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
    pub removable_drives: Vec<RemovableDriveInfo>,
    pub wifi_radio_on: bool,
    pub wifi_connected: bool,
    pub wifi_signal: u8,
    pub dock_should_autohide: bool,
    pub fullscreen_active: bool,
    pub gaming_active: bool,
    pub active_game_name: Option<String>,
    pub monitor: MonitorMetrics,
    pub dominant_rgb: [u8; 3],
    pub dominant_hex: String,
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
    pub clear_wallpaper_data_url: Option<String>,
    pub dominant_rgb: [u8; 3],
    pub dominant_hex: String,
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
    let is_settings = label == "settings";
    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(w, h)
        .position(x, y)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(is_settings)
        .skip_taskbar(true)
        .always_on_top(always_on_top)
        .visible(visible)
        .additional_browser_args(WEBVIEW_LOW_MEM_ARGS);
    if is_settings {
        builder = builder.min_inner_size(680.0, 480.0);
    }
    let win = builder.build()?;

    let hwnd = get_hwnd(&win);
    configure_overlay_window(hwnd, no_activate, desktop_level);
    let _ = rounded_dwm;
    // Always disable DWM frame/corners/border so transparent WebView2 corners show zero square box
    disable_dwm_window_frame(hwnd);
    let _ = win.set_position(LogicalPosition::new(x, y));
    let _ = win.set_size(LogicalSize::new(w, h));
    Ok(win)
}

pub fn ensure_window(app: &AppHandle, label: &str) -> Option<WebviewWindow> {
    if let Some(w) = app.get_webview_window(label) {
        return Some(w);
    }
    let (sx, sy, sw, sh, wb) = primary_logical_size(app);
    let state = app.state::<AppState>();
    let cur_cfg = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    let total_dock = (*state.last_dock_items.lock().unwrap_or_else(|e| e.into_inner()))
        .max(cur_cfg.dock.pinned_apps.len() + 2);
    let res = match label {
        "menubar" => build_shell_window(
            app,
            "menubar",
            "Yangitu Menu Bar",
            sx,
            sy,
            sw,
            32.0,
            true,
            true,
            true,
            false,
            false,
        ),
        "notch" => {
            // Fixed-size transparent canvas eliminates Win32 resize jitter during spring morphs!
            let nw = NOTCH_CANVAS_W.min((sw - 12.0).max(240.0));
            let nh = NOTCH_CANVAS_H.min((sh * 0.45).max(120.0));
            build_shell_window(
                app,
                "notch",
                "Yangitu Dynamic Island",
                sx + (sw - nw) / 2.0,
                sy,
                nw,
                nh,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "status-pills" => {
            let pos = effective_primary_pills_pos(&cur_cfg);
            let target_w = if cur_cfg.status_pills_split { 460.0 } else { 570.0 };
            let (px, py, pw, ph) = compute_status_pills_rect(
                sx,
                sy,
                sw,
                sh,
                wb,
                cur_cfg.dock.hide_windows_taskbar,
                &pos,
                target_w,
            );
            build_shell_window(
                app,
                "status-pills",
                "Yangitu Status Pills",
                px,
                py,
                pw,
                ph,
                true,
                true,
                true,
                false,
                false,
            )
        }
        "status-pills-left" => {
            let pos = effective_left_pills_pos(&cur_cfg);
            let (px, py, pw, ph) = compute_status_pills_rect(
                sx,
                sy,
                sw,
                sh,
                wb,
                cur_cfg.dock.hide_windows_taskbar,
                &pos,
                420.0,
            );
            build_shell_window(
                app,
                "status-pills-left",
                "Yangitu Status Pills Left",
                px,
                py,
                pw,
                ph,
                true,
                true,
                true,
                false,
                false,
            )
        }
        "power-popover" => {
            let is_classic = cur_cfg.power_menu_style == "classic";
            let (pw, ph) = if is_classic {
                (154.0f64.min((sw - 20.0).max(140.0)), 96.0f64.min((sh - 80.0).max(86.0)))
            } else {
                (186.0f64.min((sw - 20.0).max(160.0)), 138.0f64.min((sh - 80.0).max(120.0)))
            };
            let top_offset = (cur_cfg.notch.top_offset as f64).clamp(0.0, 24.0);
            build_shell_window(
                app,
                "power-popover",
                "Yangitu Power",
                sx + sw - pw - 10.0,
                sy + top_offset + 38.0,
                pw,
                ph,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "volume-popover" => {
            let vw = 316.0f64.min((sw - 20.0).max(240.0));
            let vh = 320.0f64.min((sh - 80.0).max(220.0));
            let top_offset = (cur_cfg.notch.top_offset as f64).clamp(0.0, 24.0);
            let vx = (sx + sw - vw - 120.0).max(sx + 10.0);
            build_shell_window(
                app,
                "volume-popover",
                "Yangitu Volume Mixer",
                vx,
                sy + top_offset + 38.0,
                vw,
                vh,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "system-popover" => {
            let sw_pop = 286.0f64.min((sw - 20.0).max(240.0));
            let sh_pop = 264.0f64.min((sh - 80.0).max(220.0));
            let top_offset = (cur_cfg.notch.top_offset as f64).clamp(0.0, 24.0);
            let px = (sx + sw - sw_pop - 140.0).max(sx + 10.0);
            build_shell_window(
                app,
                "system-popover",
                "Yangitu System Monitor",
                px,
                sy + top_offset + 38.0,
                sw_pop,
                sh_pop,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "wifi-popover" => {
            let ww = 304.0f64.min((sw - 20.0).max(240.0));
            let wh = 376.0f64.min((sh - 80.0).max(260.0));
            let top_offset = (cur_cfg.notch.top_offset as f64).clamp(0.0, 24.0);
            let wx = (sx + sw - ww - 160.0).max(sx + 10.0);
            build_shell_window(
                app,
                "wifi-popover",
                "Yangitu Wi-Fi",
                wx,
                sy + top_offset + 38.0,
                ww,
                wh,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "tray-popover" => {
            let tw = 320.0f64.min((sw - 20.0).max(240.0));
            let th = 420.0f64.min((sh - 80.0).max(260.0));
            let top_offset = (cur_cfg.notch.top_offset as f64).clamp(0.0, 24.0);
            build_shell_window(
                app,
                "tray-popover",
                "Yangitu System Tray",
                sx + sw - tw - 10.0,
                sy + top_offset + 38.0,
                tw,
                th,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "usb-popover" => {
            let uw = 296.0f64.min((sw - 20.0).max(240.0));
            let uh = 236.0f64.min((sh - 80.0).max(180.0));
            let top_offset = (cur_cfg.notch.top_offset as f64).clamp(0.0, 24.0);
            let ux = (sx + sw - uw - 140.0).max(sx + 10.0);
            build_shell_window(
                app,
                "usb-popover",
                "Yangitu USB Drives",
                ux,
                sy + top_offset + 38.0,
                uw,
                uh,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "dock" => {
            let (dx, dy, dw, dh) = compute_dock_geometry(sw, sh, wb, &cur_cfg, total_dock);
            build_shell_window(
                app,
                "dock",
                "Yangitu Dock",
                sx + dx,
                sy + dy,
                dw,
                dh,
                true,
                true,
                false,
                false,
                false,
            )
        }
        "widgets" => {
            let wid_w = 304.0;
            let wid_h = (sh - 168.0).clamp(480.0, 620.0);
            build_shell_window(
                app,
                "widgets",
                "Yangitu Widgets",
                sx + sw - wid_w - 16.0,
                sy + 44.0,
                wid_w,
                wid_h,
                false,
                true,
                false,
                true,
                false,
            )
        }
        "spotlight" => {
            let sp_w = 660.0f64.min(sw * 0.86);
            let sp_h = 468.0f64.min(sh * 0.72);
            build_shell_window(
                app,
                "spotlight",
                "Yangitu Spotlight",
                sx + (sw - sp_w) / 2.0,
                sy + (sh - sp_h) * 0.28,
                sp_w,
                sp_h,
                true,
                true,
                false,
                false,
                true,
            )
        }
        "control-center" => {
            let cc_w = 344.0f64.min(sw * 0.8);
            let cc_h = 520.0f64.min(sh * 0.78);
            build_shell_window(
                app,
                "control-center",
                "Yangitu Control Center",
                sx + sw - cc_w - 12.0,
                sy + 38.0,
                cc_w,
                cc_h,
                true,
                true,
                false,
                false,
                true,
            )
        }
        "settings" => {
            let st_w = 820.0f64.min(sw * 0.88);
            let st_h = 576.0f64.min(sh * 0.84);
            build_shell_window(
                app,
                "settings",
                "Yangitu Settings",
                sx + (sw - st_w) / 2.0,
                sy + (sh - st_h) / 2.0,
                st_w,
                st_h,
                false,
                true,
                false,
                false,
                true,
            )
        }
        _ => return None,
    };
    res.ok()
}

fn primary_monitor_metrics(app: &AppHandle) -> MonitorMetrics {
    if let Ok(Some(mon)) = app.primary_monitor() {
        let scale = mon.scale_factor();
        let sz = mon.size();
        return build_monitor_metrics(sz.width, sz.height, scale);
    }
    let (pw, ph) = get_primary_screen_phys();
    build_monitor_metrics(pw.max(640) as u32, ph.max(480) as u32, 1.0)
}

fn compute_dock_geometry(
    sw: f64,
    sh: f64,
    work_bottom: f64,
    cfg: &YangituConfig,
    total_items: usize,
) -> (f64, f64, f64, f64) {
    let ui_scale = if cfg.auto_scale_monitor {
        win32_shell::compute_auto_ui_scale(sw, sh).clamp(0.90, 1.32)
    } else {
        1.0
    };
    let item_count = total_items.max(4) as f64;
    let max_avail_w = (sw - 24.0).max(250.0);
    // Dynamically shrink effective icon size when many apps are open so the Dock never overflows
    let fit_icon = ((max_avail_w - 128.0) / item_count - 8.0).clamp(24.0, 68.0);
    let eff_icon = ((cfg.dock.icon_size as f64) * ui_scale)
        .clamp(28.0, 68.0)
        .min(fit_icon);
    let slot = eff_icon + 8.0;
    let raw_w = item_count * slot + 160.0;
    let w = raw_w.clamp(320.0, max_avail_w);
    let margin = (cfg.dock.bottom_margin as f64).clamp(0.0, 32.0);
    // Headroom for hover magnification + live window preview strip (actual hit-test uses strict dock_hitbox!)
    let mag = cfg.dock.magnification.clamp(1.0, 2.0) as f64;
    let preview_headroom = 232.0;
    let h = (eff_icon * mag + (mag - 1.0) * 18.0 + preview_headroom + margin)
        .clamp(152.0, (sh * 0.48).clamp(260.0, 360.0));
    let x = ((sw - w) / 2.0).max(0.0);
    let bottom_anchor = if cfg.dock.hide_windows_taskbar {
        sh
    } else {
        work_bottom.min(sh)
    };
    let y = (bottom_anchor - h).max(0.0);
    (x, y, w, h)
}

pub fn bump_window_gen(app: &AppHandle, label: &str) -> u64 {
    let state = app.state::<AppState>();
    let mut map = state.window_gen.lock().unwrap_or_else(|e| e.into_inner());
    let next = map.get(label).copied().unwrap_or(0).wrapping_add(1);
    map.insert(label.to_string(), next);
    next
}

pub fn schedule_open_window(
    app: AppHandle,
    label: String,
    post_event: Option<(String, String)>,
) {
    let my_gen = bump_window_gen(&app, &label);
    crash_reporter::record_breadcrumb(&format!("open:{label} (gen={my_gen})"));
    std::thread::spawn(move || {
        // Brief settle lets any prior WebView2 teardown finish cleanly
        std::thread::sleep(Duration::from_millis(25));
        let app_mt = app.clone();
        let lbl = label.clone();
        let _ = app.run_on_main_thread(move || {
            let cur_gen = app_mt
                .state::<AppState>()
                .window_gen
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .get(&lbl)
                .copied()
                .unwrap_or(0);
            if cur_gen != my_gen {
                return;
            }
            if let Some(win) = ensure_window(&app_mt, &lbl) {
                if lbl == "widgets" {
                    configure_overlay_window(get_hwnd(&win), false, true);
                }
                let _ = win.unminimize();
                let _ = win.show();
                if lbl == "tray-popover" {
                    let _ = app_mt.emit("yangitu:tray-popover-state", true);
                }
                if lbl == "usb-popover" {
                    let _ = app_mt.emit("yangitu:usb-popover-state", true);
                }
                if lbl == "power-popover" {
                    let _ = app_mt.emit("yangitu:power-popover-state", true);
                }
                if lbl == "volume-popover" {
                    let _ = app_mt.emit("yangitu:volume-popover-state", true);
                }
                if lbl == "wifi-popover" {
                    let _ = app_mt.emit("yangitu:wifi-popover-state", true);
                }
                if lbl == "system-popover" {
                    let _ = app_mt.emit("yangitu:system-popover-state", true);
                }
                if matches!(
                    lbl.as_str(),
                    "settings" | "spotlight" | "control-center" | "tray-popover" | "usb-popover" | "power-popover" | "volume-popover" | "wifi-popover" | "system-popover"
                ) {
                    let _ = win.set_focus();
                }
            }
        });
        if let Some((ev, payload)) = post_event {
            std::thread::sleep(Duration::from_millis(220));
            let _ = app.emit(&ev, payload);
        }
    });
}

pub fn schedule_destroy_window(app: AppHandle, label: String) {
    let my_gen = bump_window_gen(&app, &label);
    crash_reporter::record_breadcrumb(&format!("destroy:{label} (gen={my_gen})"));
    // Hide immediately for instant visual feedback before unwinding callbacks
    if label == "tray-popover" {
        let _ = app.emit("yangitu:tray-popover-state", false);
    }
    if label == "usb-popover" {
        let _ = app.emit("yangitu:usb-popover-state", false);
    }
    if label == "power-popover" {
        let _ = app.emit("yangitu:power-popover-state", false);
    }
    if label == "volume-popover" {
        let _ = app.emit("yangitu:volume-popover-state", false);
    }
    if label == "wifi-popover" {
        let _ = app.emit("yangitu:wifi-popover-state", false);
    }
    if label == "system-popover" {
        let _ = app.emit("yangitu:system-popover-state", false);
    }
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.hide();
    }
    std::thread::spawn(move || {
        // Wait for WebView2 WebMessageReceived / WM_CLOSE WndProc stack to unwind completely
        std::thread::sleep(Duration::from_millis(120));
        let app_mt = app.clone();
        let lbl = label.clone();
        let _ = app.run_on_main_thread(move || {
            let cur_gen = app_mt
                .state::<AppState>()
                .window_gen
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .get(&lbl)
                .copied()
                .unwrap_or(0);
            if cur_gen != my_gen {
                return;
            }
            if let Some(win) = app_mt.get_webview_window(&lbl) {
                let _ = win.destroy();
                trim_process_tree_memory();
            }
        });
    });
}

pub fn schedule_toggle_window(app: AppHandle, label: String) {
    if let Some(win) = app.get_webview_window(&label) {
        if win.is_visible().unwrap_or(false) {
            if matches!(
                label.as_str(),
                "settings"
                    | "spotlight"
                    | "control-center"
                    | "menubar"
                    | "widgets"
                    | "status-pills"
                    | "status-pills-left"
                    | "tray-popover"
                    | "usb-popover"
                    | "power-popover"
                    | "volume-popover"
                    | "wifi-popover"
                    | "system-popover"
            ) {
                schedule_destroy_window(app, label);
            } else {
                crash_reporter::record_breadcrumb(&format!("hide:{label}"));
                let _ = win.hide();
            }
            return;
        }
    }
    schedule_open_window(app, label, None);
}

pub fn reposition_dock(app: &AppHandle, state: &AppState) {
    let (sx, sy, sw, sh, wb) = primary_logical_size(app);
    *state.screen_w.lock().unwrap_or_else(|e| e.into_inner()) = sw;
    *state.screen_h.lock().unwrap_or_else(|e| e.into_inner()) = sh;
    *state.work_bottom.lock().unwrap_or_else(|e| e.into_inner()) = wb;
    let cfg = state.config.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let total = *state.last_dock_items.lock().unwrap_or_else(|e| e.into_inner());
    let (dx, dy, dw, dh) = compute_dock_geometry(sw, sh, wb, &cfg, total);
    if let Some(win) = app.get_webview_window("dock") {
        let _ = win.set_size(LogicalSize::new(dw, dh));
        let _ = win.set_position(LogicalPosition::new(sx + dx, sy + dy));
    }
}

pub fn reposition_notch(app: &AppHandle, state: &AppState) {
    let (sx, sy, sw, sh, _) = primary_logical_size(app);
    *state.screen_w.lock().unwrap_or_else(|e| e.into_inner()) = sw;
    *state.screen_h.lock().unwrap_or_else(|e| e.into_inner()) = sh;
    let cfg = state.config.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let scale = (cfg.notch.scale as f64).clamp(0.8, 1.35);
    // Damped scale for expanded island so 1.2x stays sleek and never oversized
    let exp_scale = (0.88 + (scale - 1.0) * 0.45).clamp(0.82, 1.08);
    let expanded = *state.notch_expanded.lock().unwrap_or_else(|e| e.into_inner());
    let has_media = *state.notch_has_media.lock().unwrap_or_else(|e| e.into_inner());
    let mode = state.notch_mode.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let width_hint = *state.notch_width_hint.lock().unwrap_or_else(|e| e.into_inner());

    let top_offset = (cfg.notch.top_offset as f64).clamp(0.0, 24.0);
    let is_auto_hidden_sensor =
        !expanded && !has_media && mode != "hud" && mode != "clock-pill" && cfg.notch.auto_hide;

    let (w, h) = if mode == "screenshot" {
        (396.0f64.min((sw - 24.0).max(260.0)), 68.0)
    } else if mode == "update" {
        (396.0f64.min((sw - 24.0).max(260.0)), 64.0)
    } else if mode == "energy-saver" {
        (388.0f64.min((sw - 24.0).max(260.0)), 68.0)
    } else if mode == "call" {
        (386.0f64.min((sw - 24.0).max(260.0)), 64.0)
    } else if mode == "whatsapp" {
        (386.0f64.min((sw - 24.0).max(260.0)), 58.0)
    } else if mode == "hud" {
        (
            width_hint
                .unwrap_or(280.0)
                .clamp(240.0, 340.0)
                .min((sw - 24.0).max(200.0)),
            38.0,
        )
    } else if mode == "peek" || mode == "focus-pill" || mode == "clock-pill" {
        let w = if mode == "focus-pill" {
            width_hint.unwrap_or(168.0).clamp(130.0, 220.0)
        } else if mode == "clock-pill" {
            width_hint.unwrap_or(116.0).clamp(92.0, 160.0)
        } else {
            width_hint.unwrap_or(124.0).clamp(108.0, 160.0)
        };
        let h = if mode == "clock-pill" {
            34.0
        } else if mode == "focus-pill" {
            32.0
        } else {
            28.0
        };
        (w, h)
    } else if expanded {
        let (bw, bh) = (width_hint.unwrap_or(444.0).clamp(340.0, 468.0), 192.0);
        (
            bw.min((NOTCH_CANVAS_W - 8.0).max(260.0)),
            (bh * exp_scale).min((NOTCH_CANVAS_H - top_offset - 6.0).max(150.0)),
        )
    } else if has_media {
        if mode == "alcove" {
            (204.0, 34.0)
        } else {
            let eff_w = if mode == "lyrics" {
                width_hint.unwrap_or(220.0).clamp(124.0, 604.0)
            } else {
                width_hint.unwrap_or(224.0).clamp(180.0, 280.0)
            };
            let eff_h = if mode == "lyrics" { 52.0 } else { 32.0 };
            (eff_w, eff_h * (0.94 + (scale - 1.0) * 0.25).clamp(0.9, 1.1))
        }
    } else if is_auto_hidden_sensor {
        (200.0, 12.0)
    } else {
        (116.0, 26.0)
    };
    let active_y = if is_auto_hidden_sensor { 0.0 } else { top_offset };
    *state.notch_hitbox.lock().unwrap_or_else(|e| e.into_inner()) = (w, h, active_y);

    // Only keep canvas anchored to top center (NO resize on pill morphs = 100% silky GPU animation!)
    if let Some(win) = app.get_webview_window("notch") {
        let nw = NOTCH_CANVAS_W.min((sw - 12.0).max(240.0));
        let _ = win.set_position(LogicalPosition::new(sx + (sw - nw) / 2.0, sy));
    }
}

pub fn reposition_status_pills(app: &AppHandle, state: &AppState) {
    let (sx, sy, sw, sh, wb) = primary_logical_size(app);
    let cfg = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    let top_offset = (cfg.notch.top_offset as f64).clamp(0.0, 24.0);
    let primary_pos = effective_primary_pills_pos(&cfg);
    let primary_w = if cfg.status_pills_split { 460.0 } else { 570.0 };
    if let Some(win) = app.get_webview_window("status-pills") {
        let (px, py, pw, ph) = compute_status_pills_rect(
            sx,
            sy,
            sw,
            sh,
            wb,
            cfg.dock.hide_windows_taskbar,
            &primary_pos,
            primary_w,
        );
        let _ = win.set_size(LogicalSize::new(pw, ph));
        let _ = win.set_position(LogicalPosition::new(px, py));
    }
    if let Some(win) = app.get_webview_window("status-pills-left") {
        let left_pos = effective_left_pills_pos(&cfg);
        let (px, py, pw, ph) = compute_status_pills_rect(
            sx,
            sy,
            sw,
            sh,
            wb,
            cfg.dock.hide_windows_taskbar,
            &left_pos,
            420.0,
        );
        let _ = win.set_size(LogicalSize::new(pw, ph));
        let _ = win.set_position(LogicalPosition::new(px, py));
    }

    let anchor_popover = |win: &WebviewWindow, pill_id: &str, pw: f64, ph: f64, x_inset: f64| {
        let pos = pill_owner_pos(&cfg, pill_id);
        let is_left = pos.ends_with("left");
        let is_bottom = pos.starts_with("bottom");
        let x = if is_left {
            (sx + 10.0 + x_inset).min((sx + sw - pw - 10.0).max(sx + 10.0))
        } else {
            (sx + sw - pw - 10.0 - x_inset).max(sx + 10.0)
        };
        let y = if is_bottom {
            let anchor = if cfg.dock.hide_windows_taskbar {
                sy + sh
            } else {
                sy + wb.min(sh)
            };
            (anchor - ph - 46.0).max(sy + 10.0)
        } else {
            sy + top_offset + 38.0
        };
        let _ = win.set_size(LogicalSize::new(pw, ph));
        let _ = win.set_position(LogicalPosition::new(x, y));
    };

    if let Some(win) = app.get_webview_window("tray-popover") {
        let tw = 320.0f64.min((sw - 20.0).max(240.0));
        let th = 420.0f64.min((sh - 80.0).max(260.0));
        anchor_popover(&win, "tray", tw, th, 0.0);
    }
    if let Some(win) = app.get_webview_window("usb-popover") {
        let uw = 296.0f64.min((sw - 20.0).max(240.0));
        anchor_popover(&win, "usb", uw, 210.0, 120.0);
    }
    if let Some(win) = app.get_webview_window("power-popover") {
        let is_classic = cfg.power_menu_style == "classic";
        let (pw, ph) = if is_classic {
            (154.0f64.min((sw - 20.0).max(140.0)), 96.0)
        } else {
            (186.0f64.min((sw - 20.0).max(160.0)), 138.0)
        };
        anchor_popover(&win, "power", pw, ph, 0.0);
    }
    if let Some(win) = app.get_webview_window("volume-popover") {
        let vw = 316.0f64.min((sw - 20.0).max(240.0));
        let vh = 320.0f64.min((sh - 80.0).max(220.0));
        anchor_popover(&win, "volume", vw, vh, 100.0);
    }
    if let Some(win) = app.get_webview_window("wifi-popover") {
        let ww = 304.0f64.min((sw - 20.0).max(240.0));
        let wh = 376.0f64.min((sh - 80.0).max(260.0));
        anchor_popover(&win, "wifi", ww, wh, 140.0);
    }
    if let Some(win) = app.get_webview_window("system-popover") {
        let spw = 286.0f64.min((sw - 20.0).max(240.0));
        let sph = 264.0f64.min((sh - 80.0).max(220.0));
        anchor_popover(&win, "system", spw, sph, 120.0);
    }
}

pub fn apply_config_side_effects(app: &AppHandle, cfg: &YangituConfig) {
    let _ = set_taskbar_hidden(cfg.dock.hide_windows_taskbar);
    if !cfg.dock.hide_windows_taskbar {
        set_windows_taskbar_autohide(cfg.dock.auto_hide_windows_taskbar);
    }
    let _ = set_autostart_enabled(cfg.launch_at_startup);
    set_volume_hook_active(cfg.notch.hide_native_osd && cfg.notch.show_sound_hud);
    set_osd_suppress_active(cfg.notch.hide_native_osd);
    apply_messaging_banner_suppression(&cfg.notifications, cfg.notch.enabled);
    set_screenshot_banner_suppressed(cfg.notch.enabled && cfg.notch.show_screenshot_hud);
    set_power_banner_suppressed(cfg.notch.enabled && cfg.notch.show_low_battery_hud);
    crash_reporter::update_active_crash_cfg(cfg.crash_reporting.clone());
    if cfg.turbo_mode {
        std::thread::spawn(|| {
            trim_process_tree_memory();
            std::thread::sleep(Duration::from_millis(600));
            trim_process_tree_memory();
        });
    }

    if cfg.menubar_enabled {
        schedule_open_window(app.clone(), "menubar".into(), None);
    } else if app.get_webview_window("menubar").is_some() {
        schedule_destroy_window(app.clone(), "menubar".into());
    }
    if cfg.notch.enabled {
        schedule_open_window(app.clone(), "notch".into(), None);
    } else if app.get_webview_window("notch").is_some() {
        schedule_destroy_window(app.clone(), "notch".into());
    }
    if cfg.dock.enabled {
        schedule_open_window(app.clone(), "dock".into(), None);
    } else if app.get_webview_window("dock").is_some() {
        schedule_destroy_window(app.clone(), "dock".into());
    }
    if cfg.widgets.enabled {
        schedule_open_window(app.clone(), "widgets".into(), None);
    } else if app.get_webview_window("widgets").is_some() {
        schedule_destroy_window(app.clone(), "widgets".into());
    }

    if cfg.status_pills_enabled {
        schedule_open_window(app.clone(), "status-pills".into(), None);
        if cfg.status_pills_split {
            schedule_open_window(app.clone(), "status-pills-left".into(), None);
        } else if app.get_webview_window("status-pills-left").is_some() {
            schedule_destroy_window(app.clone(), "status-pills-left".into());
        }
    } else {
        if app.get_webview_window("status-pills").is_some() {
            schedule_destroy_window(app.clone(), "status-pills".into());
        }
        if app.get_webview_window("status-pills-left").is_some() {
            schedule_destroy_window(app.clone(), "status-pills-left".into());
        }
    }
    let _ = app.emit("yangitu:status-pills-visible", cfg.status_pills_enabled);

    let state = app.state::<AppState>();
    reposition_dock(app, &state);
    reposition_notch(app, &state);
    reposition_status_pills(app, &state);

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

    let wp = get_wallpaper_info();
    let is_turbo = state
        .config
        .lock()
        .map(|c| c.turbo_mode)
        .unwrap_or(false);
    WindowContextInfo {
        label: win.label().to_string(),
        win_x: pos.x,
        win_y: pos.y,
        win_w: size.width,
        win_h: size.height,
        screen_w: sw,
        screen_h: sh,
        // Turbo Mode skips shipping large wallpaper base64 textures to WebView2 while keeping adaptive tint!
        wallpaper_data_url: if is_turbo { None } else { wp.data_url },
        clear_wallpaper_data_url: if is_turbo { None } else { wp.clear_data_url },
        dominant_rgb: wp.dominant_rgb,
        dominant_hex: wp.dominant_hex,
    }
}

#[tauri::command]
fn get_wallpaper() -> Option<String> {
    get_wallpaper_info().data_url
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
fn focus_or_launch_app(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    hwnd: Option<isize>,
    path: String,
    args: Vec<String>,
    icon_x: Option<f64>,
) -> Result<(), String> {
    if let Some(h) = hwnd {
        if h != 0 {
            let (min_anim, anim_style, turbo) = state
                .config
                .lock()
                .map(|c| {
                    (
                        c.dock.minimize_animation,
                        c.dock.window_animation_style.clone(),
                        c.turbo_mode,
                    )
                })
                .unwrap_or((true, "genie".to_string(), false));
            let do_anim = min_anim && !turbo;
            let (pw, ph) = get_primary_screen_phys();
            let scale = app
                .primary_monitor()
                .ok()
                .flatten()
                .map(|m| m.scale_factor())
                .unwrap_or(1.0);
            let target_x = icon_x
                .map(|lx| (lx * scale).round() as i32)
                .unwrap_or(pw / 2);
            let target_y = ph - 20;

            if is_window_minimized(h) {
                if do_anim {
                    animate_restore_window(h, target_x, target_y, &anim_style);
                    return Ok(());
                } else if focus_window(h).is_ok() {
                    return Ok(());
                }
            } else if is_window_foreground(h) && do_anim {
                animate_minimize_window(h, target_x, target_y, &anim_style);
                return Ok(());
            } else if focus_window(h).is_ok() {
                return Ok(());
            }
        }
    }
    shell_open(&path, &args)
}

#[tauri::command]
fn close_app_window(state: tauri::State<'_, AppState>, hwnd: isize) -> Result<(), String> {
    let (animate, anim_style, turbo) = state
        .config
        .lock()
        .map(|c| {
            (
                c.dock.minimize_animation,
                c.dock.window_animation_style.clone(),
                c.turbo_mode,
            )
        })
        .unwrap_or((true, "genie".to_string(), false));
    if animate && !turbo {
        animate_close_window(hwnd, &anim_style);
        Ok(())
    } else {
        close_window(hwnd)
    }
}

#[tauri::command]
fn get_current_lyrics(state: tauri::State<'_, AppState>) -> Option<lyrics::LyricsPayload> {
    let media = state.last_tick.lock().ok()?.media.clone();
    if !media.has_session || media.title.trim().is_empty() {
        return None;
    }
    lyrics::get_cached_lyrics(&media.title, &media.artist)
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

pub(crate) fn reorder_pinned_apps_vec(pinned: &mut Vec<PinnedApp>, ordered_ids: &[String]) {
    let mut next: Vec<PinnedApp> = Vec::with_capacity(pinned.len());
    for target in ordered_ids {
        if let Some(pos) = pinned
            .iter()
            .position(|p| p.id == *target || p.path.eq_ignore_ascii_case(target))
        {
            next.push(pinned.remove(pos));
        }
    }
    next.append(pinned);
    *pinned = next;
}

#[tauri::command]
fn reorder_dock_pinned_apps(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    ordered_ids: Vec<String>,
) -> Result<YangituConfig, String> {
    let mut cfg = state.config.lock().unwrap().clone();
    reorder_pinned_apps_vec(&mut cfg.dock.pinned_apps, &ordered_ids);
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
    mode: Option<String>,
    width_hint: Option<f64>,
) -> Result<(), String> {
    *state.notch_expanded.lock().unwrap() = expanded;
    if let Some(hm) = has_media {
        *state.notch_has_media.lock().unwrap() = hm;
    }
    if let Some(m) = mode {
        *state.notch_mode.lock().unwrap() = m;
    }
    *state.notch_width_hint.lock().unwrap() = width_hint;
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
fn set_dock_hitbox(
    state: tauri::State<'_, AppState>,
    shelf_w: f64,
    shelf_h: f64,
    bottom_margin: f64,
    popup_rect: Option<[f64; 4]>,
) {
    if let Ok(mut hb) = state.dock_hitbox.lock() {
        *hb = (
            shelf_w.clamp(120.0, 2400.0),
            shelf_h.clamp(36.0, 140.0),
            bottom_margin.clamp(0.0, 48.0),
        );
    }
    if let Ok(mut phb) = state.dock_popup_hitbox.lock() {
        *phb = popup_rect.map(|r| (r[0], r[1], r[2].max(0.0), r[3].max(0.0)));
    }
}

#[tauri::command]
async fn get_app_window_previews(exe_path: String) -> Vec<AppWindowPreview> {
    tokio::task::spawn_blocking(move || list_app_window_previews(&exe_path))
        .await
        .unwrap_or_default()
}

#[tauri::command]
fn focus_window_by_hwnd(hwnd: isize) -> Result<(), String> {
    focus_window(hwnd)
}

#[tauri::command]
fn get_monitor_metrics(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> MonitorMetrics {
    let m = primary_monitor_metrics(&app);
    if let Ok(mut g) = state.monitor_metrics.lock() {
        *g = m.clone();
    }
    m
}

#[tauri::command]
fn get_gaming_status(state: tauri::State<'_, AppState>) -> gaming_mode::GamingStatus {
    state
        .gaming_status
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

#[tauri::command]
fn get_audio() -> AudioState {
    get_audio_state()
}

#[tauri::command]
fn set_volume(app: AppHandle, state: tauri::State<'_, AppState>, level: f32) -> Result<AudioState, String> {
    let res = set_system_volume(level)?;
    if let Ok(mut t) = state.last_tick.lock() {
        t.telemetry.audio = res.clone();
    }
    let _ = app.emit("yangitu:audio-updated", res.clone());
    if state.config.lock().map(|c| c.notch.hide_native_osd).unwrap_or(true) {
        suppress_native_volume_brightness_osd();
    }
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "volume".into(),
            value: (res.volume * 100.0).round().clamp(0.0, 100.0) as u32,
            muted: res.muted,
            label: None,
        },
    );
    Ok(res)
}

#[tauri::command]
fn set_mute(app: AppHandle, state: tauri::State<'_, AppState>, muted: bool) -> Result<AudioState, String> {
    let res = set_system_mute(muted)?;
    if let Ok(mut t) = state.last_tick.lock() {
        t.telemetry.audio = res.clone();
    }
    let _ = app.emit("yangitu:audio-updated", res.clone());
    if state.config.lock().map(|c| c.notch.hide_native_osd).unwrap_or(true) {
        suppress_native_volume_brightness_osd();
    }
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "volume".into(),
            value: (res.volume * 100.0).round().clamp(0.0, 100.0) as u32,
            muted: res.muted,
            label: None,
        },
    );
    Ok(res)
}

#[tauri::command]
fn get_display_brightness() -> BrightnessState {
    get_brightness()
}

#[tauri::command]
fn set_display_brightness(app: AppHandle, state: tauri::State<'_, AppState>, level: u32) -> BrightnessState {
    let res = set_brightness(level);
    if state.config.lock().map(|c| c.notch.hide_native_osd).unwrap_or(true) {
        suppress_native_volume_brightness_osd();
    }
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "brightness".into(),
            value: res.level,
            muted: false,
            label: None,
        },
    );
    res
}

#[tauri::command]
fn test_battery_hud(app: AppHandle, charging: bool) {
    let bat = get_battery_state();
    let pct = if bat.has_battery { bat.percent as u32 } else { 85 };
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: if charging { "charging" } else { "unplugged" }.into(),
            value: pct,
            muted: false,
            label: None,
        },
    );
}

#[tauri::command]
fn test_low_battery_hud(app: AppHandle) {
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "low-battery".into(),
            value: 15,
            muted: false,
            label: None,
        },
    );
}

#[tauri::command]
fn set_focus_mode(app: AppHandle, active: bool, profile: String, duration_mins: u32) {
    set_focus_dnd(active);
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: if active { "focus-on" } else { "focus-off" }.into(),
            value: duration_mins,
            muted: false,
            label: Some(profile),
        },
    );
}

#[tauri::command]
fn notify_focus_complete(app: AppHandle, profile: String) {
    set_focus_dnd(false);
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "focus-done".into(),
            value: 0,
            muted: false,
            label: Some(profile),
        },
    );
}

#[tauri::command]
async fn pick_quick_share_file(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<Option<YangituConfig>, String> {
    let picked = tokio::task::spawn_blocking(pick_file_dialog)
        .await
        .map_err(|e| format!("File dialog join error: {e}"))?;
    let Some(raw) = picked else {
        return Ok(None);
    };
    let p = std::path::Path::new(&raw);
    if !p.exists() {
        return Ok(None);
    }
    let mut cfg = state.config.lock().unwrap().clone();
    if !cfg
        .notch
        .drop_shelf
        .iter()
        .any(|it| it.path.eq_ignore_ascii_case(&raw))
    {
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
                id: format!("qs-{}", ts),
                name,
                path: raw,
                size_bytes,
            },
        );
        cfg.notch.drop_shelf.truncate(20);
        save_config(&cfg)?;
        *state.config.lock().unwrap() = cfg.clone();
        let _ = app.emit("yangitu:config-updated", cfg.clone());
    }
    Ok(Some(cfg))
}

#[tauri::command]
fn quick_share_send(app: AppHandle, path: Option<String>) -> Result<String, String> {
    let target = quick_share::launch_quick_share_app(path.as_deref())?;
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "quick-share".into(),
            value: 1,
            muted: false,
            label: Some(target.clone()),
        },
    );
    Ok(target)
}

#[tauri::command]
fn quick_share_lan_link(app: AppHandle, path: String) -> Result<String, String> {
    let url = quick_share::start_lan_file_share(&path)?;
    let _ = copy_to_clipboard(&url);
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "quick-share".into(),
            value: 2,
            muted: false,
            label: Some("Wi-Fi Link".into()),
        },
    );
    Ok(url)
}

#[tauri::command]
fn get_quick_share_status() -> quick_share::QuickShareStatus {
    quick_share::get_quick_share_status()
}

#[tauri::command]
fn add_appointment(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    date: String,
    time: String,
    title: String,
) -> Result<YangituConfig, String> {
    let clean_title = title.trim().to_string();
    if clean_title.is_empty() {
        return Err("Appointment title cannot be empty".into());
    }
    let clean_date = date.trim().to_string();
    let clean_time = if time.trim().is_empty() {
        "09:00".to_string()
    } else {
        time.trim().to_string()
    };
    let mut cfg = state.config.lock().unwrap().clone();
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    cfg.notch.appointments.push(AppointmentItem {
        id: format!("apt-{ts}"),
        date: clean_date,
        time: clean_time,
        title: clean_title,
        source: "local".to_string(),
    });
    cfg.notch
        .appointments
        .sort_by(|a, b| a.date.cmp(&b.date).then_with(|| a.time.cmp(&b.time)));
    cfg.notch.appointments.truncate(100);
    save_config(&cfg)?;
    *state.config.lock().unwrap() = cfg.clone();
    let _ = app.emit("yangitu:config-updated", cfg.clone());
    Ok(cfg)
}

#[tauri::command]
fn remove_appointment(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<YangituConfig, String> {
    let mut cfg = state.config.lock().unwrap().clone();
    cfg.notch.appointments.retain(|a| a.id != id);
    save_config(&cfg)?;
    *state.config.lock().unwrap() = cfg.clone();
    let _ = app.emit("yangitu:config-updated", cfg.clone());
    Ok(cfg)
}

#[tauri::command]
fn toggle_settings_maximize(app: AppHandle, state: tauri::State<'_, AppState>) -> bool {
    let Some(win) = app.get_webview_window("settings") else {
        return false;
    };
    let (sx, sy, sw, sh, wb) = primary_logical_size(&app);
    let hide_tb = state
        .config
        .lock()
        .map(|c| c.dock.hide_windows_taskbar)
        .unwrap_or(false);
    let mut max_guard = state
        .settings_maximized
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let next = !*max_guard;
    *max_guard = next;

    if next {
        let bottom = if hide_tb { sy + sh } else { wb.min(sy + sh) };
        let w = (sw - 16.0).max(680.0);
        let h = (bottom - sy - 16.0).max(480.0);
        let _ = win.set_size(LogicalSize::new(w, h));
        let _ = win.set_position(LogicalPosition::new(sx + 8.0, sy + 8.0));
    } else {
        let w = 820.0f64.min(sw * 0.88);
        let h = 576.0f64.min(sh * 0.84);
        let _ = win.set_size(LogicalSize::new(w, h));
        let _ = win.set_position(LogicalPosition::new(
            sx + (sw - w) / 2.0,
            sy + (sh - h) / 2.0,
        ));
    }
    let _ = app.emit("yangitu:window-resized", next);
    next
}

#[tauri::command]
fn trigger_media(action: String) -> Result<bool, String> {
    media_action(&action)
}

#[tauri::command]
fn seek_media_position(position_secs: f64) -> Result<bool, String> {
    seek_media(position_secs)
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
        "open-windows-start" => open_windows_start_menu(),
        "quit" => {
            restore_taskbar_on_quit();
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
fn get_update_status(state: tauri::State<'_, AppState>) -> updater::UpdateInfo {
    state
        .update_info
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
fn check_for_updates(app: AppHandle, state: tauri::State<'_, AppState>) -> updater::UpdateInfo {
    let (repo, token) = state
        .config
        .lock()
        .map(|c| {
            (
                c.crash_reporting.github_repo.clone(),
                c.crash_reporting.github_token.clone(),
            )
        })
        .unwrap_or_else(|_| ("pockysman/yangitu".to_string(), String::new()));
    let info = updater::check_for_update(&repo, &token);
    if let Ok(mut g) = state.update_info.lock() {
        *g = info.clone();
    }
    if info.has_update {
        let _ = app.emit("yangitu:update-available", info.clone());
    }
    info
}

#[tauri::command]
fn open_update_url(url: String) -> Result<(), String> {
    let target = if url.trim().is_empty() {
        "https://github.com/pockysman/yangitu/releases".to_string()
    } else {
        url.trim().to_string()
    };
    shell_open(&target, &[])
}

#[tauri::command]
fn get_state_snapshot(state: tauri::State<'_, AppState>) -> StateTick {
    state.last_tick.lock().unwrap().clone()
}

#[tauri::command]
fn hide_window_by_label(app: AppHandle, label: String) {
    if matches!(
        label.as_str(),
        "settings"
            | "spotlight"
            | "control-center"
            | "menubar"
            | "widgets"
            | "status-pills"
            | "status-pills-left"
            | "tray-popover"
            | "usb-popover"
            | "power-popover"
            | "volume-popover"
            | "wifi-popover"
            | "system-popover"
    ) {
        schedule_destroy_window(app, label);
    } else if let Some(win) = app.get_webview_window(&label) {
        crash_reporter::record_breadcrumb(&format!("hide:{label}"));
        let _ = win.hide();
    }
}

#[tauri::command]
fn open_settings_tab(app: AppHandle, tab: String) {
    schedule_open_window(app, "settings".into(), Some(("yangitu:settings-tab".into(), tab)));
}

#[tauri::command]
fn open_notch_tab(app: AppHandle, tab: String) {
    let _ = app.emit("yangitu:notch-open-tab", tab);
}

#[tauri::command]
fn list_tray_apps() -> Vec<tray_items::TrayAppItem> {
    tray_items::list_tray_apps()
}

#[tauri::command]
fn activate_tray_app(exe_path: String, hwnd: Option<isize>) -> Result<(), String> {
    tray_items::activate_tray_app(exe_path, hwnd)
}

#[tauri::command]
fn quit_tray_app(pid: u32, hwnd: Option<isize>) -> Result<(), String> {
    tray_items::quit_tray_app(pid, hwnd)
}

#[tauri::command]
fn toggle_tray_popover(app: AppHandle) {
    schedule_toggle_window(app, "tray-popover".into());
}

#[tauri::command]
fn toggle_usb_popover(app: AppHandle) {
    schedule_toggle_window(app, "usb-popover".into());
}

#[tauri::command]
fn toggle_power_popover(app: AppHandle) {
    schedule_toggle_window(app, "power-popover".into());
}

#[tauri::command]
fn toggle_volume_popover(app: AppHandle) {
    schedule_toggle_window(app, "volume-popover".into());
}

#[tauri::command]
fn toggle_wifi_popover(app: AppHandle) {
    schedule_toggle_window(app, "wifi-popover".into());
}

#[tauri::command]
fn toggle_system_popover(app: AppHandle) {
    schedule_toggle_window(app, "system-popover".into());
}

#[tauri::command]
fn save_sticky_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: Option<String>,
    text: String,
    color: String,
) -> Result<Vec<StickyNoteItem>, String> {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let safe_color = match color.as_str() {
        "yellow" | "green" | "blue" | "pink" | "purple" => color,
        _ => "yellow".to_string(),
    };
    let next_cfg = {
        let mut cfg = state.config.lock().map_err(|_| "config lock poisoned")?;
        let target_id = id.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| format!("note-{now_ms}"));
        if let Some(existing) = cfg.notch.sticky_notes.iter_mut().find(|n| n.id == target_id) {
            existing.text = text;
            existing.color = safe_color;
            existing.updated_at = now_ms;
        } else {
            cfg.notch.sticky_notes.insert(
                0,
                StickyNoteItem {
                    id: target_id,
                    text,
                    color: safe_color,
                    updated_at: now_ms,
                },
            );
            if cfg.notch.sticky_notes.len() > 20 {
                cfg.notch.sticky_notes.truncate(20);
            }
        }
        save_config(&cfg)?;
        cfg.clone()
    };
    let notes = next_cfg.notch.sticky_notes.clone();
    let _ = app.emit("yangitu:config-updated", next_cfg);
    Ok(notes)
}

#[tauri::command]
fn delete_sticky_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<Vec<StickyNoteItem>, String> {
    let next_cfg = {
        let mut cfg = state.config.lock().map_err(|_| "config lock poisoned")?;
        cfg.notch.sticky_notes.retain(|n| n.id != id);
        save_config(&cfg)?;
        cfg.clone()
    };
    let notes = next_cfg.notch.sticky_notes.clone();
    let _ = app.emit("yangitu:config-updated", next_cfg);
    Ok(notes)
}

#[tauri::command]
fn nudge_lyrics_offset(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    delta_secs: f32,
    track_key: Option<String>,
) -> Result<f32, String> {
    let next_cfg = {
        let mut cfg = state.config.lock().map_err(|_| "config lock poisoned")?;
        let val = if let Some(tk) = track_key.filter(|s| !s.trim().is_empty() && s.trim() != "|") {
            let cur = cfg
                .notch
                .lyrics_track_offsets
                .get(&tk)
                .copied()
                .unwrap_or(cfg.notch.lyrics_offset_secs);
            let next = (((cur + delta_secs) * 10.0).round() / 10.0).clamp(-30.0, 30.0);
            cfg.notch.lyrics_track_offsets.insert(tk, next);
            if cfg.notch.lyrics_track_offsets.len() > 200 {
                let first = cfg.notch.lyrics_track_offsets.keys().next().cloned();
                if let Some(k) = first {
                    cfg.notch.lyrics_track_offsets.remove(&k);
                }
            }
            next
        } else {
            let next = (((cfg.notch.lyrics_offset_secs + delta_secs) * 10.0).round() / 10.0)
                .clamp(-30.0, 30.0);
            cfg.notch.lyrics_offset_secs = next;
            next
        };
        save_config(&cfg)?;
        (cfg.clone(), val)
    };
    let _ = app.emit("yangitu:config-updated", next_cfg.0);
    Ok(next_cfg.1)
}

#[tauri::command]
fn reset_lyrics_offset(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    track_key: Option<String>,
) -> Result<(), String> {
    let next_cfg = {
        let mut cfg = state.config.lock().map_err(|_| "config lock poisoned")?;
        if let Some(tk) = track_key.filter(|s| !s.trim().is_empty() && s.trim() != "|") {
            cfg.notch.lyrics_track_offsets.remove(&tk);
        } else {
            cfg.notch.lyrics_offset_secs = 0.0;
        }
        save_config(&cfg)?;
        cfg.clone()
    };
    let _ = app.emit("yangitu:config-updated", next_cfg);
    Ok(())
}

#[tauri::command]
fn list_audio_sessions() -> Vec<audio_mixer::AudioSessionItem> {
    audio_mixer::list_audio_sessions()
}

#[tauri::command]
fn set_app_volume(pid: u32, volume: f32) -> Result<(), String> {
    audio_mixer::set_app_session_volume(pid, volume)
}

#[tauri::command]
fn set_app_mute(pid: u32, muted: bool) -> Result<(), String> {
    audio_mixer::set_app_session_mute(pid, muted)
}

#[tauri::command]
fn get_wifi_status() -> wifi_manager::WifiStatus {
    wifi_manager::get_wifi_status()
}

#[tauri::command]
fn scan_wifi() -> Result<(), String> {
    wifi_manager::trigger_wifi_scan()
}

#[tauri::command]
fn connect_wifi(
    app: AppHandle,
    ssid: String,
    password: Option<String>,
    hidden: Option<bool>,
) -> Result<String, String> {
    let res = wifi_manager::connect_wifi(&ssid, password.as_deref(), hidden.unwrap_or(false))?;
    let app_bg = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(600));
        let snap = wifi_manager::get_wifi_signal_snapshot();
        let _ = app_bg.emit("yangitu:wifi-updated", snap);
        std::thread::sleep(Duration::from_millis(1200));
        let snap2 = wifi_manager::get_wifi_signal_snapshot();
        let _ = app_bg.emit("yangitu:wifi-updated", snap2);
    });
    Ok(res)
}

#[tauri::command]
fn disconnect_wifi(app: AppHandle) -> Result<String, String> {
    let res = wifi_manager::disconnect_wifi()?;
    let _ = app.emit(
        "yangitu:wifi-updated",
        wifi_manager::WifiSignalSnapshot {
            radio_on: true,
            connected: false,
            signal: 0,
        },
    );
    let app_bg = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(600));
        let _ = app_bg.emit("yangitu:wifi-updated", wifi_manager::get_wifi_signal_snapshot());
    });
    Ok(res)
}

#[tauri::command]
fn set_wifi_radio(app: AppHandle, enabled: bool) -> Result<(), String> {
    wifi_manager::set_wifi_radio(enabled)?;
    if !enabled {
        let _ = app.emit(
            "yangitu:wifi-updated",
            wifi_manager::WifiSignalSnapshot {
                radio_on: false,
                connected: false,
                signal: 0,
            },
        );
    } else {
        let _ = app.emit(
            "yangitu:wifi-updated",
            wifi_manager::WifiSignalSnapshot {
                radio_on: true,
                connected: false,
                signal: 0,
            },
        );
        let app_bg = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(600));
            let _ = app_bg.emit("yangitu:wifi-updated", wifi_manager::get_wifi_signal_snapshot());
            std::thread::sleep(Duration::from_millis(1200));
            let _ = app_bg.emit("yangitu:wifi-updated", wifi_manager::get_wifi_signal_snapshot());
        });
    }
    Ok(())
}

#[tauri::command]
fn open_screenshot_file(file_path: Option<String>) -> Result<(), String> {
    screenshot_watcher::open_screenshot_path(file_path)
}

#[tauri::command]
fn list_usb_drives() -> Vec<RemovableDriveInfo> {
    usb_drives::list_removable_drives()
}

#[tauri::command]
fn eject_usb_drive(app: AppHandle, letter: String) -> Result<String, String> {
    let msg = usb_drives::eject_usb_drive(&letter)?;
    let _ = app.emit(
        "yangitu:hud-event",
        HudEvent {
            kind: "quick-share".into(),
            value: 100,
            muted: false,
            label: Some(msg.clone()),
        },
    );
    Ok(msg)
}

#[tauri::command]
fn open_usb_drive(letter: String) -> Result<(), String> {
    let ch = usb_drives::sanitize_drive_letter(&letter)
        .ok_or_else(|| format!("Invalid drive letter: {letter}"))?;
    shell_open(&format!("{ch}:\\"), &[])
}

#[tauri::command]
fn get_notification_history(state: tauri::State<'_, AppState>) -> Vec<NotifHistoryItem> {
    state.notif_history.lock().map(|g| g.clone()).unwrap_or_default()
}

#[tauri::command]
fn clear_notification_history(app: AppHandle, state: tauri::State<'_, AppState>) {
    if let Ok(mut g) = state.notif_history.lock() {
        g.clear();
    }
    let _ = app.emit("yangitu:notif-history-updated", Vec::<NotifHistoryItem>::new());
}

#[tauri::command]
fn remove_notification_history_item(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: String,
) {
    let snapshot = if let Ok(mut g) = state.notif_history.lock() {
        g.retain(|x| x.id != id);
        g.clone()
    } else {
        return;
    };
    let _ = app.emit("yangitu:notif-history-updated", snapshot);
}

#[derive(Debug, Clone, Serialize)]
struct GCalSyncStatus {
    ok: bool,
    count: usize,
    message: String,
    events: Vec<AppointmentItem>,
}

#[tauri::command]
fn sync_google_calendar(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    url: Option<String>,
) -> GCalSyncStatus {
    let target_url = url
        .filter(|u| !u.trim().is_empty())
        .unwrap_or_else(|| {
            state
                .config
                .lock()
                .map(|c| c.notch.google_calendar_ics_url.clone())
                .unwrap_or_default()
        });
    match gcal_sync::fetch_google_calendar_events(&target_url) {
        Ok(events) => {
            let count = events.len();
            if let Ok(mut g) = state.gcal_events.lock() {
                *g = events.clone();
            }
            let _ = app.emit("yangitu:gcal-updated", events.clone());
            GCalSyncStatus {
                ok: true,
                count,
                message: format!("Synced {count} Google Calendar event(s)"),
                events,
            }
        }
        Err(e) => GCalSyncStatus {
            ok: false,
            count: 0,
            message: e,
            events: Vec::new(),
        },
    }
}

#[tauri::command]
fn get_google_calendar_events(state: tauri::State<'_, AppState>) -> Vec<AppointmentItem> {
    state.gcal_events.lock().map(|g| g.clone()).unwrap_or_default()
}

#[tauri::command]
fn test_whatsapp_notif(app: AppHandle) {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let _ = app.emit(
        "yangitu:social-notif",
        social_notif::SocialNotifEvent {
            id: format!("test-wa-{ts}"),
            kind: "whatsapp".to_string(),
            app: "whatsapp".to_string(),
            sender: "Craig Federighi".to_string(),
            body: "Hey! Liking the new update?".to_string(),
            subtitle: "now".to_string(),
            avatar_data_url: None,
            timestamp_ms: ts,
        },
    );
}

#[tauri::command]
fn test_call_notif(app: AppHandle) {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let _ = app.emit(
        "yangitu:social-notif",
        social_notif::SocialNotifEvent {
            id: format!("test-call-{ts}"),
            kind: "call".to_string(),
            app: "phone".to_string(),
            sender: "Salman ismail".to_string(),
            body: "Incoming call".to_string(),
            subtitle: "mobile".to_string(),
            avatar_data_url: None,
            timestamp_ms: ts,
        },
    );
}

#[tauri::command]
fn focus_notification_app(app_kind: String) -> Result<(), String> {
    social_notif::focus_social_app(&app_kind)
}

#[tauri::command]
fn quit_yangitu(app: AppHandle) {
    restore_taskbar_on_quit();
    app.exit(0);
}

#[tauri::command]
fn open_spotlight_category(app: AppHandle, category: String) {
    schedule_open_window(
        app,
        "spotlight".into(),
        Some(("yangitu:spotlight-category".into(), category)),
    );
}

#[tauri::command]
fn report_frontend_crash(
    state: tauri::State<'_, AppState>,
    source: String,
    message: String,
    stack: String,
) {
    let cfg = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .crash_reporting
        .clone();
    crash_reporter::report_frontend_crash_impl(cfg, source, message, stack);
}

#[tauri::command]
fn send_test_crash_report(state: tauri::State<'_, AppState>) -> crash_reporter::TestCrashResult {
    let cfg = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .crash_reporting
        .clone();
    crash_reporter::send_test_report_impl(cfg)
}

#[tauri::command]
fn get_crash_log_status(state: tauri::State<'_, AppState>) -> crash_reporter::CrashLogStatus {
    let cfg = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .crash_reporting
        .clone();
    crash_reporter::get_crash_status_impl(&cfg)
}

#[tauri::command]
fn open_crash_logs_folder() -> Result<(), String> {
    let dir = crash_reporter::crash_logs_dir();
    let _ = std::fs::create_dir_all(&dir);
    shell_open(&dir.to_string_lossy(), &[])
}

fn spawn_state_publisher(
    app: AppHandle,
    cfg_arc: Arc<Mutex<YangituConfig>>,
    tick_arc: Arc<Mutex<StateTick>>,
    gaming_arc: Arc<Mutex<gaming_mode::GamingStatus>>,
    monitor_arc: Arc<Mutex<MonitorMetrics>>,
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
        let mut last_bin = get_recycle_bin_info();
        let mut last_wp = get_wallpaper_info();
        let mut last_usb = usb_drives::list_removable_drives();
        let mut last_wifi = wifi_manager::get_wifi_signal_snapshot();
        let mut last_running_apps: Vec<RunningApp> = Vec::new();
        let mut last_fg_app = "Finder".to_string();
        let mut last_gaming_active = false;
        let mut last_monitor_key: (u32, u32, i32) = (0, 0, 0);

        loop {
            let (auto_hide, hide_tb, show_lyrics, turbo_now, gaming_enabled, custom_games) = cfg_arc
                .lock()
                .map(|c| {
                    (
                        c.dock.auto_hide,
                        c.dock.hide_windows_taskbar,
                        c.notch.show_lyrics,
                        c.turbo_mode,
                        c.gaming.enabled,
                        c.gaming.custom_games.clone(),
                    )
                })
                .unwrap_or((false, false, true, false, false, Vec::new()));

            // Auto-detect monitor resolution / DPI changes
            let mon = primary_monitor_metrics(&app);
            let mon_key = (
                mon.physical_w,
                mon.physical_h,
                (mon.scale_factor * 100.0).round() as i32,
            );
            if mon_key != last_monitor_key {
                last_monitor_key = mon_key;
                if let Ok(mut mg) = monitor_arc.lock() {
                    *mg = mon.clone();
                }
                let st = app.state::<AppState>();
                reposition_dock(&app, &st);
                reposition_notch(&app, &st);
                reposition_status_pills(&app, &st);
                if hide_tb {
                    enforce_taskbar_hidden_if_needed(true);
                }
                let _ = app.emit("yangitu:display-changed", mon.clone());
            }

            // Detect active game when Gaming Mode is enabled
            let cur_gaming = if gaming_enabled {
                gaming_mode::detect_active_game(&custom_games)
            } else {
                gaming_mode::GamingStatus::default()
            };
            let gaming_active = cur_gaming.active;
            if let Ok(mut gg) = gaming_arc.lock() {
                *gg = cur_gaming.clone();
            }
            if gaming_active != last_gaming_active {
                last_gaming_active = gaming_active;
                let _ = app.emit("yangitu:gaming-status", cur_gaming.clone());
                if gaming_active {
                    // Hide desktop overlays immediately and trim memory once on entering game
                    for pop in [
                        "tray-popover",
                        "usb-popover",
                        "power-popover",
                        "volume-popover",
                        "wifi-popover",
                        "system-popover",
                    ] {
                        if app.get_webview_window(pop).is_some() {
                            schedule_destroy_window(app.clone(), pop.to_string());
                        }
                    }
                    if let Some(dwin) = app.get_webview_window("dock") {
                        let _ = dwin.set_ignore_cursor_events(true);
                        hide_window_native(get_hwnd(&dwin));
                    }
                    if let Some(pwin) = app.get_webview_window("status-pills") {
                        let _ = pwin.set_ignore_cursor_events(true);
                        hide_window_native(get_hwnd(&pwin));
                    }
                    if let Some(lwin) = app.get_webview_window("status-pills-left") {
                        let _ = lwin.set_ignore_cursor_events(true);
                        hide_window_native(get_hwnd(&lwin));
                    }
                    let _ = app.emit("yangitu:status-pills-visible", false);
                    std::thread::spawn(|| {
                        trim_process_tree_memory();
                    });
                } else {
                    // Exiting game: immediately restore Dock & Status Pills
                    if cfg_arc.lock().map(|c| c.dock.enabled).unwrap_or(true) {
                        if let Some(dwin) = app.get_webview_window("dock") {
                            show_window_no_activate(get_hwnd(&dwin));
                            let _ = app.emit("yangitu:dock-reveal", true);
                        }
                    }
                    if cfg_arc.lock().map(|c| c.status_pills_enabled).unwrap_or(true) {
                        if let Some(pwin) = app.get_webview_window("status-pills") {
                            let _ = pwin.set_ignore_cursor_events(false);
                            show_window_no_activate(get_hwnd(&pwin));
                            let _ = app.emit("yangitu:status-pills-visible", true);
                        }
                        if let Some(lwin) = app.get_webview_window("status-pills-left") {
                            let _ = lwin.set_ignore_cursor_events(false);
                            show_window_no_activate(get_hwnd(&lwin));
                        }
                    }
                }
            }

            if hide_tb {
                enforce_taskbar_hidden_if_needed(true);
            }

            // Always poll media & lyrics (works in Normal, Gaming, and Turbo modes)
            let last_media = get_current_media();
            if show_lyrics && last_media.has_session && !last_media.title.trim().is_empty() {
                lyrics::request_lyrics_async(
                    app.clone(),
                    last_media.title.clone(),
                    last_media.artist.clone(),
                    last_media.duration_secs,
                );
            }

            // In Gaming Mode, skip heavy desktop-only polling so CPU/RAM stay lean for games
            let dock_should_autohide = if gaming_active {
                true
            } else {
                last_fg_app = get_foreground_app_name();
                last_running_apps = list_running_apps();
                if tick_count % 4 == 0 {
                    last_usb = usb_drives::list_removable_drives();
                }
                if tick_count % 6 == 0 {
                    last_wifi = wifi_manager::get_wifi_signal_snapshot();
                }
                if tick_count % (if turbo_now { 12 } else { 6 }) == 0 {
                    last_telemetry = get_telemetry();
                }
                if tick_count % 10 == 0 {
                    last_wp = get_wallpaper_info();
                }
                if tick_count % (if turbo_now { 24 } else { 12 }) == 0 {
                    last_bin = get_recycle_bin_info();
                }
                auto_hide && is_foreground_fullscreen_or_maximized_near_bottom()
            };

            if turbo_now && tick_count % 14 == 0 {
                trim_process_tree_memory();
            }

            let tick = StateTick {
                foreground_app: last_fg_app.clone(),
                running_apps: last_running_apps.clone(),
                media: last_media.clone(),
                telemetry: last_telemetry.clone(),
                recycle_bin: last_bin.clone(),
                removable_drives: last_usb.clone(),
                wifi_radio_on: last_wifi.radio_on,
                wifi_connected: last_wifi.connected,
                wifi_signal: last_wifi.signal,
                dock_should_autohide,
                fullscreen_active: is_foreground_fullscreen_or_maximized_near_bottom() || gaming_active,
                gaming_active,
                active_game_name: cur_gaming.game_name.clone(),
                monitor: mon.clone(),
                dominant_rgb: last_wp.dominant_rgb,
                dominant_hex: last_wp.dominant_hex.clone(),
            };

            if let Ok(mut g) = tick_arc.lock() {
                *g = tick.clone();
            }
            let _ = app.emit("yangitu:state-tick", tick);
            tick_count = tick_count.wrapping_add(1);
            // Balanced 3-tier cadence: Normal (450ms) < Gaming (580ms) < Turbo (750ms)
            let sleep_ms = if turbo_now {
                750
            } else if gaming_active {
                580
            } else {
                450
            };
            std::thread::sleep(Duration::from_millis(sleep_ms));
        }
    });
}

fn spawn_hud_watcher(app: AppHandle, cfg_arc: Arc<Mutex<YangituConfig>>) {
    std::thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }

        let mut last_audio = get_audio_state();
        let mut last_bright = get_brightness();
        let mut last_battery = get_battery_state();
        let mut warned_low = false;
        let mut warned_critical = false;
        let mut emitted_startup_energy_saver = false;
        let mut tick: u64 = 0;
        let mut suppress_ticks: u8 = 0;

        loop {
            std::thread::sleep(Duration::from_millis(60));
            tick = tick.wrapping_add(1);

            let (show_sound, show_bright, show_battery, show_low_battery, low_threshold, hide_native) =
                cfg_arc
                    .lock()
                    .map(|c| {
                        (
                            c.notch.show_sound_hud,
                            c.notch.show_brightness_hud,
                            c.notch.show_battery_hud,
                            c.notch.show_low_battery_hud,
                            c.notch.low_battery_threshold.clamp(5, 40),
                            c.notch.hide_native_osd,
                        )
                    })
                    .unwrap_or((true, true, true, true, 20, true));

            if hide_native {
                suppress_native_volume_brightness_osd();
            }

            if show_sound && tick % 2 == 0 {
                let cur = get_audio_state();
                if cur.supported
                    && ((cur.volume - last_audio.volume).abs() >= 0.005
                        || cur.muted != last_audio.muted)
                {
                    if hide_native {
                        suppress_native_volume_brightness_osd();
                        suppress_ticks = 20;
                    }
                    let _ = app.emit(
                        "yangitu:hud-event",
                        HudEvent {
                            kind: "volume".into(),
                            value: (cur.volume * 100.0).round().clamp(0.0, 100.0) as u32,
                            muted: cur.muted,
                            label: None,
                        },
                    );
                }
                last_audio = cur;
            }

            if show_bright && tick % 2 == 0 {
                let cur_b = get_brightness();
                if cur_b.supported && cur_b.level != last_bright.level {
                    if hide_native {
                        suppress_native_volume_brightness_osd();
                        suppress_ticks = 20;
                    }
                    let _ = app.emit(
                        "yangitu:hud-event",
                        HudEvent {
                            kind: "brightness".into(),
                            value: cur_b.level,
                            muted: false,
                            label: None,
                        },
                    );
                }
                last_bright = cur_b;
            }

            if (show_battery || show_low_battery) && tick % 3 == 0 {
                let cur_bat = get_battery_state();
                if show_battery && cur_bat.is_charging != last_battery.is_charging {
                    let _ = app.emit(
                        "yangitu:hud-event",
                        HudEvent {
                            kind: if cur_bat.is_charging {
                                "charging"
                            } else {
                                "unplugged"
                            }
                            .into(),
                            value: cur_bat.percent as u32,
                            muted: false,
                            label: None,
                        },
                    );
                }
                if show_low_battery && cur_bat.has_battery {
                    // Emit once on startup if Energy Saver is already ON
                    if !emitted_startup_energy_saver && cur_bat.energy_saver {
                        emitted_startup_energy_saver = true;
                        let _ = app.emit(
                            "yangitu:hud-event",
                            HudEvent {
                                kind: "energy-saver".into(),
                                value: cur_bat.percent as u32,
                                muted: true,
                                label: None,
                            },
                        );
                    } else if cur_bat.energy_saver && !last_battery.energy_saver {
                        // Energy Saver just toggled ON at ANY battery % -> golden iPhone-style banner
                        emitted_startup_energy_saver = true;
                        let _ = app.emit(
                            "yangitu:hud-event",
                            HudEvent {
                                kind: "energy-saver".into(),
                                value: cur_bat.percent as u32,
                                muted: true,
                                label: None,
                            },
                        );
                    }
                }
                if cur_bat.is_charging || (cur_bat.percent as u32) > low_threshold.saturating_add(3)
                {
                    warned_low = false;
                    warned_critical = false;
                } else if show_low_battery && cur_bat.has_battery && !cur_bat.is_charging {
                    if (cur_bat.percent as u32) <= low_threshold && !warned_low {
                        warned_low = true;
                        let _ = app.emit(
                            "yangitu:hud-event",
                            HudEvent {
                                kind: if cur_bat.energy_saver {
                                    "energy-saver"
                                } else {
                                    "low-battery"
                                }
                                .into(),
                                value: cur_bat.percent as u32,
                                muted: cur_bat.energy_saver,
                                label: None,
                            },
                        );
                    } else if cur_bat.percent <= 10 && !warned_critical {
                        warned_critical = true;
                        let _ = app.emit(
                            "yangitu:hud-event",
                            HudEvent {
                                kind: if cur_bat.energy_saver {
                                    "energy-saver"
                                } else {
                                    "low-battery"
                                }
                                .into(),
                                value: cur_bat.percent as u32,
                                muted: cur_bat.energy_saver,
                                label: None,
                            },
                        );
                    }
                }
                last_battery = cur_bat;
            }

            if hide_native && suppress_ticks > 0 {
                suppress_native_volume_brightness_osd();
                suppress_ticks = suppress_ticks.saturating_sub(1);
            }
        }
    });
}

fn spawn_volume_hook_worker(app: AppHandle) {
    let (tx, rx) = std::sync::mpsc::channel::<i8>();
    start_volume_key_hook(tx);

    std::thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }
        while let Ok(delta) = rx.recv() {
            let res = if delta == 0 {
                let cur = get_audio_state();
                set_system_mute(!cur.muted).ok()
            } else {
                let cur = get_audio_state();
                let next = (cur.volume + (delta as f32) * 0.02).clamp(0.0, 1.0);
                set_system_volume(next).ok()
            };
            if let Some(a) = res {
                suppress_native_volume_brightness_osd();
                let _ = app.emit(
                    "yangitu:hud-event",
                    HudEvent {
                        kind: "volume".into(),
                        value: (a.volume * 100.0).round().clamp(0.0, 100.0) as u32,
                        muted: a.muted,
                        label: None,
                    },
                );
            }
        }
    });
}

pub(crate) fn notch_hover_zone(sensitivity: &str) -> (f64, f64) {
    match sensitivity {
        "low" => (105.0, 5.0),
        "high" => (250.0, 32.0),
        _ => (170.0, 15.0),
    }
}

fn spawn_notch_hit_watcher(
    app: AppHandle,
    cfg_arc: Arc<Mutex<YangituConfig>>,
    hitbox_arc: Arc<Mutex<(f64, f64, f64)>>,
) {
    std::thread::spawn(move || {
        let mut last_ignore = false;
        let mut was_near = false;
        let mut leave_since: Option<std::time::Instant> = None;
        loop {
            std::thread::sleep(Duration::from_millis(35));
            let Some(win) = app.get_webview_window("notch") else {
                continue;
            };
            let (sx, sy, sw, _sh, _wb) = primary_logical_size(&app);
            let scale = app
                .primary_monitor()
                .ok()
                .flatten()
                .map(|m| m.scale_factor())
                .unwrap_or(1.0);
            let (top_offset, hover_sensitivity) = cfg_arc
                .lock()
                .map(|c| {
                    (
                        (c.notch.top_offset as f64).clamp(0.0, 24.0),
                        c.notch.hover_sensitivity.clone(),
                    )
                })
                .unwrap_or_else(|_| (8.0, "medium".to_string()));
            let (hover_half_w, hover_depth) = notch_hover_zone(&hover_sensitivity);
            let (aw, ah, ay) = *hitbox_arc.lock().unwrap_or_else(|e| e.into_inner());
            let (cx, cy) = get_cursor_pos_phys();
            let lx = cx as f64 / scale;
            let ly = cy as f64 / scale;
            let center_x = sx + sw / 2.0;

            // Strict click-through check matching ONLY the visible active pill
            let pad = 8.0;
            let pill_inside = lx >= center_x - aw / 2.0 - pad
                && lx <= center_x + aw / 2.0 + pad
                && ly >= sy + (ay - pad).max(0.0)
                && ly <= sy + ay + ah + pad;

            // Configurable top-center reveal zone
            let near_enter = (lx - center_x).abs() <= hover_half_w
                && ly >= sy
                && ly <= sy + hover_depth;
            let near_stay = pill_inside
                || ((lx - center_x).abs() <= (aw / 2.0 + 44.0).max(hover_half_w + 24.0)
                    && ly >= sy
                    && ly <= sy + top_offset + (ah + 24.0).max(hover_depth + 24.0).max(52.0));

            if !was_near && (near_enter || pill_inside) {
                was_near = true;
                leave_since = None;
                let _ = app.emit("yangitu:notch-proximity", true);
            } else if was_near {
                if near_stay {
                    leave_since = None;
                } else {
                    let now = std::time::Instant::now();
                    match leave_since {
                        None => leave_since = Some(now),
                        Some(ts) if now.duration_since(ts) >= Duration::from_millis(220) => {
                            was_near = false;
                            leave_since = None;
                            let _ = app.emit("yangitu:notch-proximity", false);
                            let _ = app.emit("yangitu:notch-force-collapse", ());
                        }
                        _ => {}
                    }
                }
            }

            // Release cursor capture once pointer is safely outside (fixes stuck expanded Island!)
            let should_ignore = (!pill_inside && leave_since.is_some()) || (!pill_inside && !was_near);
            if should_ignore != last_ignore {
                let _ = win.set_ignore_cursor_events(should_ignore);
                last_ignore = should_ignore;
            }
        }
    });
}

fn spawn_status_pills_watcher(
    app: AppHandle,
    cfg_arc: Arc<Mutex<YangituConfig>>,
    gaming_arc: Arc<Mutex<gaming_mode::GamingStatus>>,
) {
    std::thread::spawn(move || {
        let mut hidden_right = false;
        let mut hidden_left = false;
        loop {
            std::thread::sleep(Duration::from_millis(150));
            let gaming_active = gaming_arc.lock().map(|g| g.active).unwrap_or(false);
            let cfg_snap = cfg_arc.lock().ok().map(|c| c.clone());
            let Some(cfg) = cfg_snap else {
                continue;
            };
            let enabled = cfg.status_pills_enabled;
            let auto_hide = cfg.status_pills_auto_hide;
            const TOP_RIGHT_POPOVERS: &[&str] = &[
                "tray-popover",
                "usb-popover",
                "power-popover",
                "volume-popover",
                "wifi-popover",
                "system-popover",
            ];
            let fg_is_yangitu = is_foreground_yangitu();
            let popover_open = TOP_RIGHT_POPOVERS
                .iter()
                .any(|pop| app.get_webview_window(pop).is_some());

            // Primary / Right pills window
            if let Some(win) = app.get_webview_window("status-pills") {
                if !enabled || gaming_active {
                    if !hidden_right {
                        let _ = win.set_ignore_cursor_events(true);
                        hide_window_native(get_hwnd(&win));
                        let _ = app.emit("yangitu:status-pills-visible", false);
                        hidden_right = true;
                    }
                } else {
                    let pos = effective_primary_pills_pos(&cfg);
                    let fg_covers = is_foreground_covering_edge(&pos);
                    if auto_hide && !fg_is_yangitu && fg_covers {
                        for pop in TOP_RIGHT_POPOVERS {
                            if app.get_webview_window(pop).is_some() {
                                schedule_destroy_window(app.clone(), (*pop).to_string());
                            }
                        }
                    }
                    let should_hide = auto_hide && (!popover_open || !fg_is_yangitu) && fg_covers;
                    if should_hide && !hidden_right {
                        let _ = win.set_ignore_cursor_events(true);
                        hide_window_native(get_hwnd(&win));
                        let _ = app.emit("yangitu:status-pills-visible", false);
                        hidden_right = true;
                    } else if !should_hide && hidden_right {
                        let _ = win.set_ignore_cursor_events(false);
                        show_window_no_activate(get_hwnd(&win));
                        let _ = app.emit("yangitu:status-pills-visible", true);
                        hidden_right = false;
                    }
                }
            } else {
                hidden_right = false;
            }

            // Optional Split Left pills window
            if let Some(lwin) = app.get_webview_window("status-pills-left") {
                if !enabled || !cfg.status_pills_split || gaming_active {
                    if !hidden_left {
                        let _ = lwin.set_ignore_cursor_events(true);
                        hide_window_native(get_hwnd(&lwin));
                        hidden_left = true;
                    }
                } else {
                    let lpos = effective_left_pills_pos(&cfg);
                    let fg_covers_l = is_foreground_covering_edge(&lpos);
                    let should_hide_l =
                        auto_hide && (!popover_open || !fg_is_yangitu) && fg_covers_l;
                    if should_hide_l && !hidden_left {
                        let _ = lwin.set_ignore_cursor_events(true);
                        hide_window_native(get_hwnd(&lwin));
                        hidden_left = true;
                    } else if !should_hide_l && hidden_left {
                        let _ = lwin.set_ignore_cursor_events(false);
                        show_window_no_activate(get_hwnd(&lwin));
                        hidden_left = false;
                    }
                }
            } else {
                hidden_left = false;
            }
        }
    });
}

fn spawn_dock_edge_watcher(
    app: AppHandle,
    cfg_arc: Arc<Mutex<YangituConfig>>,
    tick_arc: Arc<Mutex<StateTick>>,
    revealed_arc: Arc<Mutex<bool>>,
    dock_hitbox_arc: Arc<Mutex<(f64, f64, f64)>>,
    dock_popup_hitbox_arc: Arc<Mutex<Option<(f64, f64, f64, f64)>>>,
    gaming_arc: Arc<Mutex<gaming_mode::GamingStatus>>,
) {
    std::thread::spawn(move || {
        let mut leave_since: Option<std::time::Instant> = None;
        let mut dock_hidden_hwnd = false;
        let mut hide_countdown: u8 = 0;
        let mut last_ignore_cursor = false;

        // Helper closure: tight click-through region matching ONLY the visible Dock pill + popup/preview
        let update_dock_clickthrough = |app: &AppHandle,
                                        win: &WebviewWindow,
                                        last_ign: &mut bool,
                                        dock_visible: bool,
                                        hide_tb: bool| {
            if !dock_visible {
                if !*last_ign {
                    let _ = win.set_ignore_cursor_events(true);
                    *last_ign = true;
                }
                return;
            }
            let (sx, sy, sw, sh, wb) = primary_logical_size(app);
            let scale = app
                .primary_monitor()
                .ok()
                .flatten()
                .map(|m| m.scale_factor())
                .unwrap_or(1.0);
            let (cx, cy) = get_cursor_pos_phys();
            let lx = cx as f64 / scale;
            let ly = cy as f64 / scale;
            let center_x = sx + sw / 2.0;
            let bottom_anchor = if hide_tb { sy + sh } else { sy + wb.min(sh) };
            let (shelf_w, shelf_h, bottom_margin) = *dock_hitbox_arc
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            let pad = 6.0;
            // Generous slightly upward headroom ONLY above the shelf icons for magnification zoom
            let pill_inside = lx >= center_x - shelf_w / 2.0 - pad
                && lx <= center_x + shelf_w / 2.0 + pad
                && ly >= bottom_anchor - bottom_margin - shelf_h - 16.0
                && ly <= bottom_anchor + 2.0;

            let popup_inside = if let Some((px, py, pw, ph)) = *dock_popup_hitbox_arc
                .lock()
                .unwrap_or_else(|e| e.into_inner())
            {
                let (wx, wy) = win
                    .outer_position()
                    .map(|p| {
                        let lp = p.to_logical::<f64>(scale);
                        (lp.x, lp.y)
                    })
                    .unwrap_or((sx, sy));
                let ax = wx + px;
                let ay = wy + py;
                let in_box = lx >= ax - 6.0
                    && lx <= ax + pw + 6.0
                    && ly >= ay - 6.0
                    && ly <= ay + ph + 14.0;
                // Bridge gap between popup strip and dock shelf so cursor won't drop preview mid-move
                let in_bridge = lx >= ax - 6.0
                    && lx <= ax + pw + 6.0
                    && ly >= ay + ph - 2.0
                    && ly <= bottom_anchor - bottom_margin - shelf_h + 6.0;
                in_box || in_bridge
            } else {
                false
            };

            let should_ignore = !(pill_inside || popup_inside);
            if should_ignore != *last_ign {
                let _ = win.set_ignore_cursor_events(should_ignore);
                *last_ign = should_ignore;
            }
        };

        loop {
            let gaming_active = gaming_arc.lock().map(|g| g.active).unwrap_or(false);
            let (enabled, auto_hide, hide_tb, auto_hide_delay_secs, turbo) = cfg_arc
                .lock()
                .map(|c| {
                    (
                        c.dock.enabled,
                        c.dock.auto_hide,
                        c.dock.hide_windows_taskbar,
                        c.dock.auto_hide_delay_secs.clamp(0.5, 10.0),
                        c.turbo_mode,
                    )
                })
                .unwrap_or((true, false, false, 3.0, false));
            std::thread::sleep(Duration::from_millis(if turbo || gaming_active { 65 } else { 40 }));

            if gaming_active {
                if let Some(win) = app.get_webview_window("dock") {
                    update_dock_clickthrough(&app, &win, &mut last_ignore_cursor, false, hide_tb);
                    if !dock_hidden_hwnd {
                        hide_window_native(get_hwnd(&win));
                        dock_hidden_hwnd = true;
                        let _ = app.emit("yangitu:dock-reveal", false);
                    }
                }
                leave_since = None;
                hide_countdown = 0;
                continue;
            }

            if !enabled || !auto_hide {
                let mut r = revealed_arc.lock().unwrap_or_else(|e| e.into_inner());
                if *r {
                    *r = false;
                }
                hide_countdown = 0;
                if let Some(win) = app.get_webview_window("dock") {
                    if dock_hidden_hwnd {
                        show_window_no_activate(get_hwnd(&win));
                        dock_hidden_hwnd = false;
                        let _ = app.emit("yangitu:dock-reveal", true);
                    }
                    update_dock_clickthrough(&app, &win, &mut last_ignore_cursor, enabled, hide_tb);
                }
                leave_since = None;
                continue;
            }

            let should_autohide = tick_arc
                .lock()
                .map(|t| t.dock_should_autohide)
                .unwrap_or(false);
            if !should_autohide {
                let mut r = revealed_arc.lock().unwrap_or_else(|e| e.into_inner());
                if *r {
                    *r = false;
                }
                hide_countdown = 0;
                if let Some(win) = app.get_webview_window("dock") {
                    if dock_hidden_hwnd {
                        show_window_no_activate(get_hwnd(&win));
                        dock_hidden_hwnd = false;
                        let _ = app.emit("yangitu:dock-reveal", true);
                    }
                    update_dock_clickthrough(&app, &win, &mut last_ignore_cursor, true, hide_tb);
                }
                leave_since = None;
                continue;
            }

            let (sx, sy, sw, sh, wb) = primary_logical_size(&app);
            let scale = app
                .primary_monitor()
                .ok()
                .flatten()
                .map(|m| m.scale_factor())
                .unwrap_or(1.0);
            let bottom_anchor_logical = if hide_tb { sh } else { wb.min(sh) };
            let bottom_anchor_phys = ((sy + bottom_anchor_logical) * scale).round() as i32;
            let dock_top_phys = ((sy + bottom_anchor_logical - 90.0) * scale).round() as i32;
            let left_phys = (sx * scale).round() as i32;
            let right_phys = ((sx + sw) * scale).round() as i32;

            let (cx, cy) = get_cursor_pos_phys();
            let in_x = cx >= left_phys && cx <= right_phys;
            let currently_revealed = *revealed_arc.lock().unwrap_or_else(|e| e.into_inner());

            if !currently_revealed {
                // Deliberate bottom-edge reveal ONLY when cursor hits the bottom 4 pixels
                if in_x && cy >= bottom_anchor_phys - 4 && cy <= bottom_anchor_phys + 4 {
                    *revealed_arc.lock().unwrap_or_else(|e| e.into_inner()) = true;
                    leave_since = None;
                    hide_countdown = 0;
                    if let Some(win) = app.get_webview_window("dock") {
                        show_window_no_activate(get_hwnd(&win));
                        dock_hidden_hwnd = false;
                        update_dock_clickthrough(&app, &win, &mut last_ignore_cursor, true, hide_tb);
                    }
                    std::thread::sleep(Duration::from_millis(25));
                    let _ = app.emit("yangitu:dock-reveal", true);
                } else if !dock_hidden_hwnd {
                    // Slide out first (~440ms CSS), then natively hide HWND so ZERO ghost Dock image renders
                    if hide_countdown == 0 {
                        let _ = app.emit("yangitu:dock-reveal", false);
                        hide_countdown = 12;
                    } else {
                        hide_countdown -= 1;
                        if hide_countdown == 0 {
                            if let Some(win) = app.get_webview_window("dock") {
                                update_dock_clickthrough(&app, &win, &mut last_ignore_cursor, false, hide_tb);
                                hide_window_native(get_hwnd(&win));
                                dock_hidden_hwnd = true;
                            }
                        }
                    }
                }
            } else {
                if let Some(win) = app.get_webview_window("dock") {
                    update_dock_clickthrough(&app, &win, &mut last_ignore_cursor, true, hide_tb);
                }
                let has_popup = dock_popup_hitbox_arc
                    .lock()
                    .map(|p| p.is_some())
                    .unwrap_or(false);
                if has_popup || (in_x && cy >= dock_top_phys - 28) {
                    leave_since = None;
                } else {
                    let now = std::time::Instant::now();
                    match leave_since {
                        None => leave_since = Some(now),
                        Some(ts)
                            if now.duration_since(ts)
                                >= Duration::from_millis((auto_hide_delay_secs * 1000.0).round() as u64) =>
                        {
                            *revealed_arc.lock().unwrap_or_else(|e| e.into_inner()) = false;
                            leave_since = None;
                            let _ = app.emit("yangitu:dock-reveal", false);
                            hide_countdown = 12;
                        }
                        _ => {}
                    }
                }
            }
        }
    });
}

pub fn run() {
    crash_reporter::install_crash_handlers();
    enable_native_minimize_animation();
    let _taskbar_guard = TaskbarGuard;

    let open_settings_on_start = std::env::args().any(|a| a == "--open-settings");
    let enable_autohide_tb_on_start = std::env::args().any(|a| a == "--enable-autohide-taskbar");

    let mut cfg = load_config();
    if enable_autohide_tb_on_start {
        cfg.dock.auto_hide_windows_taskbar = true;
        let _ = save_config(&cfg);
        if !cfg.dock.hide_windows_taskbar {
            set_windows_taskbar_autohide(true);
        }
    }
    cfg.launch_at_startup = get_autostart_enabled();
    set_volume_hook_active(cfg.notch.hide_native_osd && cfg.notch.show_sound_hud);
    set_osd_suppress_active(cfg.notch.hide_native_osd);
    apply_messaging_banner_suppression(&cfg.notifications, cfg.notch.enabled);
    set_screenshot_banner_suppressed(cfg.notch.enabled && cfg.notch.show_screenshot_hud);
    set_power_banner_suppressed(cfg.notch.enabled && cfg.notch.show_low_battery_hud);
    crash_reporter::update_active_crash_cfg(cfg.crash_reporting.clone());
    crash_reporter::record_breadcrumb("startup:begin");
    let cfg_arc = Arc::new(Mutex::new(cfg.clone()));
    let installed_arc = Arc::new(Mutex::new(Vec::<InstalledApp>::new()));
    let tick_arc = Arc::new(Mutex::new(StateTick::default()));
    let dock_revealed_arc = Arc::new(Mutex::new(false));
    let notch_hitbox_arc = Arc::new(Mutex::new((200.0, 12.0, 0.0)));
    let window_gen_arc = Arc::new(Mutex::new(std::collections::HashMap::<String, u64>::new()));
    let gcal_events_arc = Arc::new(Mutex::new(Vec::<AppointmentItem>::new()));
    let notif_history_arc = Arc::new(Mutex::new(Vec::<NotifHistoryItem>::new()));
    let update_info_arc = Arc::new(Mutex::new(updater::UpdateInfo::default()));
    let gaming_status_arc = Arc::new(Mutex::new(gaming_mode::GamingStatus::default()));
    let dock_hitbox_arc = Arc::new(Mutex::new((360.0, 56.0, 6.0)));
    let dock_popup_hitbox_arc = Arc::new(Mutex::new(None::<(f64, f64, f64, f64)>));
    let monitor_metrics_arc = Arc::new(Mutex::new(MonitorMetrics::default()));

    // Pre-warm wallpaper cache & Start Menu apps on background threads for instant startup
    std::thread::spawn(|| {
        let _ = get_wallpaper_info();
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
    let dock_revealed_for_setup = dock_revealed_arc.clone();
    let hitbox_for_setup = notch_hitbox_arc.clone();
    let gcal_for_setup = gcal_events_arc.clone();
    let hist_for_setup = notif_history_arc.clone();
    let hist_for_ss = notif_history_arc.clone();
    let update_for_setup = update_info_arc.clone();
    let gaming_for_setup = gaming_status_arc.clone();
    let dock_hb_for_setup = dock_hitbox_arc.clone();
    let dock_popup_hb_for_setup = dock_popup_hitbox_arc.clone();
    let monitor_for_setup = monitor_metrics_arc.clone();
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
            notch_mode: Mutex::new("compact".into()),
            notch_width_hint: Mutex::new(None),
            notch_hitbox: notch_hitbox_arc,
            last_dock_items: Mutex::new((cfg.dock.pinned_apps.len() + 4).max(6)),
            dock_revealed: dock_revealed_arc,
            settings_maximized: Mutex::new(false),
            window_gen: window_gen_arc,
            gcal_events: gcal_events_arc,
            notif_history: notif_history_arc,
            update_info: update_info_arc,
            gaming_status: gaming_status_arc,
            dock_hitbox: dock_hitbox_arc,
            dock_popup_hitbox: dock_popup_hitbox_arc,
            monitor_metrics: monitor_metrics_arc,
        })
        .on_window_event(|window, event| {
            // Defer destroy onto main thread after WndProc unwinds to prevent WebView2 crash
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let label = window.label().to_string();
                if label == "settings" {
                    let _ = window.app_handle().emit("yangitu:settings-close-requested", ());
                } else if matches!(
                    label.as_str(),
                    "spotlight" | "control-center" | "tray-popover" | "usb-popover" | "power-popover" | "volume-popover" | "wifi-popover" | "system-popover"
                ) {
                    schedule_destroy_window(window.app_handle().clone(), label);
                } else {
                    crash_reporter::record_breadcrumb(&format!("close-hide:{label}"));
                    let _ = window.hide();
                }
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
            let (_sx, _sy, sw, sh, wb) = primary_logical_size(&handle);
            {
                let st = app.state::<AppState>();
                *st.screen_w.lock().unwrap() = sw;
                *st.screen_h.lock().unwrap() = sh;
                *st.work_bottom.lock().unwrap() = wb;
            }

            let cur_cfg = cfg_arc.lock().unwrap().clone();

            // Lazy RAM-first startup: ONLY create enabled persistent shell windows.
            // Settings, Spotlight, and Control Center are created on demand & destroyed on close!
            if cur_cfg.menubar_enabled {
                let _ = ensure_window(&handle, "menubar");
            }
            if cur_cfg.notch.enabled {
                let _ = ensure_window(&handle, "notch");
            }
            if cur_cfg.status_pills_enabled {
                let _ = ensure_window(&handle, "status-pills");
                if cur_cfg.status_pills_split {
                    let _ = ensure_window(&handle, "status-pills-left");
                }
            }
            if cur_cfg.dock.enabled {
                let _ = ensure_window(&handle, "dock");
            }
            if cur_cfg.widgets.enabled {
                if let Some(w) = ensure_window(&handle, "widgets") {
                    configure_overlay_window(get_hwnd(&w), false, true);
                }
            }

            // Trim initial working set (including child WebView2 processes) once startup settles
            std::thread::spawn(|| {
                std::thread::sleep(Duration::from_secs(3));
                trim_process_tree_memory();
            });

            // Register Alt+Space global hotkey (non-fatal if another app owns it)
            let shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);
            let _ = app.global_shortcut().register(shortcut);

            // Setup tray menu
            let _ = tray::setup_tray(&handle);

            // Apply initial taskbar setting (default false)
            if cur_cfg.dock.hide_windows_taskbar {
                let _ = set_taskbar_hidden(true);
            } else if cur_cfg.dock.auto_hide_windows_taskbar {
                set_windows_taskbar_autohide(true);
            }

            // Start real-time state emitter, HUD watcher, volume hook, OSD WinEvent hook, notch hitbox & dock watcher
            start_osd_win_event_hook();
            spawn_state_publisher(
                handle.clone(),
                cfg_arc.clone(),
                tick_for_setup.clone(),
                gaming_for_setup.clone(),
                monitor_for_setup,
            );
            spawn_hud_watcher(handle.clone(), cfg_arc.clone());
            spawn_volume_hook_worker(handle.clone());
            spawn_notch_hit_watcher(handle.clone(), cfg_arc.clone(), hitbox_for_setup);
            spawn_status_pills_watcher(handle.clone(), cfg_arc.clone(), gaming_for_setup.clone());
            spawn_dock_edge_watcher(
                handle.clone(),
                cfg_arc.clone(),
                tick_for_setup,
                dock_revealed_for_setup,
                dock_hb_for_setup,
                dock_popup_hb_for_setup,
                gaming_for_setup,
            );
            social_notif::spawn_social_notif_watcher(
                handle.clone(),
                cfg_arc.clone(),
                hist_for_setup,
            );
            screenshot_watcher::spawn_screenshot_watcher(
                handle.clone(),
                cfg_arc.clone(),
                hist_for_ss,
            );

            // Background GitHub Releases update checker (5s after launch, then every 6 hours)
            {
                let u_app = handle.clone();
                let u_cfg = cfg_arc.clone();
                let u_store = update_for_setup.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(5));
                    loop {
                        let (repo, token) = u_cfg
                            .lock()
                            .map(|c| {
                                (
                                    c.crash_reporting.github_repo.clone(),
                                    c.crash_reporting.github_token.clone(),
                                )
                            })
                            .unwrap_or_else(|_| ("pockysman/yangitu".to_string(), String::new()));
                        let info = updater::check_for_update(&repo, &token);
                        if let Ok(mut g) = u_store.lock() {
                            *g = info.clone();
                        }
                        if info.has_update {
                            let _ = u_app.emit("yangitu:update-available", info);
                        }
                        std::thread::sleep(Duration::from_secs(6 * 3600));
                    }
                });
            }

            // Auto-sync Google Calendar .ics feed on startup + every 15 minutes
            {
                let g_app = handle.clone();
                let g_cfg = cfg_arc.clone();
                let g_store = gcal_for_setup.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(3));
                    loop {
                        let url = g_cfg
                            .lock()
                            .map(|c| c.notch.google_calendar_ics_url.clone())
                            .unwrap_or_default();
                        if !url.trim().is_empty() {
                            if let Ok(events) = gcal_sync::fetch_google_calendar_events(&url) {
                                if let Ok(mut g) = g_store.lock() {
                                    *g = events.clone();
                                }
                                let _ = g_app.emit("yangitu:gcal-updated", events);
                            }
                        }
                        std::thread::sleep(Duration::from_secs(15 * 60));
                    }
                });
            }

            // Upload any pending crash logs from previous sessions
            crash_reporter::flush_pending_crash_reports(cur_cfg.crash_reporting.clone());

            if open_settings_on_start {
                schedule_open_window(handle.clone(), "settings".into(), None);
            }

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
            reorder_dock_pinned_apps,
            resize_notch,
            get_current_lyrics,
            add_shelf_items,
            remove_shelf_item,
            clear_shelf,
            resize_dock_to_fit,
            set_dock_hitbox,
            get_app_window_previews,
            focus_window_by_hwnd,
            get_monitor_metrics,
            get_gaming_status,
            get_audio,
            set_volume,
            set_mute,
            get_display_brightness,
            set_display_brightness,
            test_battery_hud,
            test_low_battery_hud,
            set_focus_mode,
            notify_focus_complete,
            pick_quick_share_file,
            quick_share_send,
            quick_share_lan_link,
            get_quick_share_status,
            add_appointment,
            remove_appointment,
            trigger_media,
            seek_media_position,
            query_spotlight,
            get_clipboard_items,
            copy_text,
            run_system_action,
            get_about_info,
            get_update_status,
            check_for_updates,
            open_update_url,
            get_state_snapshot,
            hide_window_by_label,
            open_settings_tab,
            open_notch_tab,
            open_spotlight_category,
            toggle_settings_maximize,
            report_frontend_crash,
            send_test_crash_report,
            get_crash_log_status,
            open_crash_logs_folder,
            list_tray_apps,
            activate_tray_app,
            quit_tray_app,
            toggle_tray_popover,
            toggle_usb_popover,
            toggle_power_popover,
            toggle_volume_popover,
            toggle_wifi_popover,
            toggle_system_popover,
            save_sticky_note,
            delete_sticky_note,
            nudge_lyrics_offset,
            reset_lyrics_offset,
            list_audio_sessions,
            set_app_volume,
            set_app_mute,
            get_wifi_status,
            scan_wifi,
            connect_wifi,
            disconnect_wifi,
            set_wifi_radio,
            open_screenshot_file,
            list_usb_drives,
            eject_usb_drive,
            open_usb_drive,
            get_notification_history,
            clear_notification_history,
            remove_notification_history_item,
            quit_yangitu,
            sync_google_calendar,
            get_google_calendar_events,
            test_whatsapp_notif,
            test_call_notif,
            focus_notification_app,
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
                restore_taskbar_on_quit();
            }
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::{notch_hover_zone, reorder_pinned_apps_vec};
    use crate::config::PinnedApp;

    #[test]
    fn notch_hover_zone_scales_monotonically() {
        let (lw, ld) = notch_hover_zone("low");
        let (mw, md) = notch_hover_zone("medium");
        let (hw, hd) = notch_hover_zone("high");
        assert!(lw < mw && mw < hw);
        assert!(ld < md && md < hd);
        assert_eq!(notch_hover_zone("unknown"), (mw, md));
    }

    #[test]
    fn reorder_dock_pinned_preserves_all_items() {
        let mk = |id: &str, path: &str| PinnedApp {
            id: id.into(),
            name: id.into(),
            path: path.into(),
            args: vec![],
            kind: "app".into(),
        };
        let mut pinned = vec![
            mk("a", "C:\\a.exe"),
            mk("b", "C:\\b.exe"),
            mk("c", "C:\\c.exe"),
            mk("d", "C:\\d.exe"),
        ];
        reorder_pinned_apps_vec(&mut pinned, &["c".into(), "a".into()]);
        let ids: Vec<&str> = pinned.iter().map(|p| p.id.as_str()).collect();
        assert_eq!(ids, vec!["c", "a", "b", "d"]);
    }
}
