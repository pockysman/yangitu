use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct PinnedApp {
    pub id: String,
    pub name: String,
    pub path: String,
    pub args: Vec<String>,
    pub kind: String, // "builtin" | "app"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct ShelfItem {
    pub id: String,
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppointmentItem {
    pub id: String,
    pub date: String, // "YYYY-MM-DD"
    pub time: String, // "HH:MM"
    pub title: String,
    pub source: String, // "local" | "google"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct StickyNoteItem {
    pub id: String,
    pub text: String,
    pub color: String, // "yellow" | "green" | "blue" | "pink" | "purple"
    pub updated_at: u64,
}

pub fn default_window_animation_style() -> String {
    "genie".to_string()
}

pub fn default_finder_icon_style() -> String {
    "finder".to_string()
}

pub fn default_lyric_font_size() -> f32 {
    12.0
}

pub fn default_notch_hover_sensitivity() -> String {
    "medium".to_string()
}

pub fn default_status_pills_items() -> Vec<String> {
    vec![
        "usb".to_string(),
        "system".to_string(),
        "wifi".to_string(),
        "volume".to_string(),
        "date".to_string(),
        "battery".to_string(),
        "clock".to_string(),
        "tray".to_string(),
        "power".to_string(),
    ]
}

pub fn default_power_pill_logo() -> String {
    "windows".to_string()
}

pub fn default_power_menu_style() -> String {
    "cards".to_string()
}

pub fn default_dock_auto_hide_delay_secs() -> f32 {
    3.0
}

pub fn default_true() -> bool {
    true
}

pub fn default_glass_opacity() -> u32 {
    35
}

pub fn default_enabled_notch_tabs() -> Vec<String> {
    vec![
        "media".to_string(),
        "focus".to_string(),
        "calendar".to_string(),
    ]
}

pub fn default_icon_style() -> String {
    "default".to_string()
}

pub fn default_icon_style_tone() -> String {
    "auto".to_string()
}

pub fn default_icon_tint_color() -> String {
    "auto".to_string()
}

pub fn default_status_pills_position() -> String {
    "top-right".to_string()
}

pub fn default_status_pills_split_edge() -> String {
    "top".to_string()
}

pub fn default_status_pills_left_items() -> Vec<String> {
    vec!["date".to_string(), "clock".to_string()]
}

pub fn default_status_pills_right_items() -> Vec<String> {
    vec![
        "usb".to_string(),
        "system".to_string(),
        "wifi".to_string(),
        "volume".to_string(),
        "battery".to_string(),
        "tray".to_string(),
        "power".to_string(),
    ]
}

pub fn default_notif_duration_secs() -> f32 {
    3.0
}

pub fn default_system_notif_duration_secs() -> f32 {
    3.5
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppNotifRule {
    pub enabled: bool,
    pub duration_secs: f32, // 0.0 = manual close only; otherwise 1.5..=15.0
    pub suppress_native_banner: bool,
}

impl Default for AppNotifRule {
    fn default() -> Self {
        Self {
            enabled: true,
            duration_secs: 3.0,
            suppress_native_banner: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct NotificationsConfig {
    #[serde(default = "default_notif_duration_secs")]
    pub default_duration_secs: f32,
    #[serde(default = "default_system_notif_duration_secs")]
    pub system_duration_secs: f32,
    #[serde(default = "default_true")]
    pub queue_instead_of_replace: bool,
    pub whatsapp: AppNotifRule,
    pub discord: AppNotifRule,
    pub telegram: AppNotifRule,
    pub line: AppNotifRule,
    pub calls: AppNotifRule,
}

impl Default for NotificationsConfig {
    fn default() -> Self {
        Self {
            default_duration_secs: 3.0,
            system_duration_secs: 3.5,
            queue_instead_of_replace: true,
            whatsapp: AppNotifRule::default(),
            discord: AppNotifRule::default(),
            telegram: AppNotifRule::default(),
            line: AppNotifRule::default(),
            calls: AppNotifRule {
                enabled: true,
                duration_secs: 15.0,
                suppress_native_banner: true,
            },
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct GamingConfig {
    pub enabled: bool,
    pub show_media_and_lyrics: bool,
    pub show_notifications: bool,
    pub custom_games: Vec<String>,
}

impl Default for GamingConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            show_media_and_lyrics: true,
            show_notifications: true,
            custom_games: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct DockConfig {
    pub enabled: bool,
    pub icon_size: u32,
    pub magnification: f32,
    pub bottom_margin: u32,
    pub auto_hide: bool,
    #[serde(default = "default_dock_auto_hide_delay_secs")]
    pub auto_hide_delay_secs: f32,
    pub hide_windows_taskbar: bool,
    #[serde(default = "default_true")]
    pub auto_hide_windows_taskbar: bool,
    pub show_running_apps: bool,
    #[serde(default = "default_true")]
    pub show_app_labels: bool,
    #[serde(default = "default_true")]
    pub show_window_preview: bool,
    pub minimize_animation: bool,
    pub window_animation_style: String, // "genie" | "slide"
    pub finder_icon_style: String,      // "finder" | "blue-folder" | "windows"
    pub indicator_color: String,
    pub launchpad_action: String, // "spotlight" | "windows-start"
    pub pinned_apps: Vec<PinnedApp>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct NotchConfig {
    pub enabled: bool,
    pub auto_hide: bool,
    #[serde(default = "default_notch_hover_sensitivity")]
    pub hover_sensitivity: String, // "low" | "medium" | "high"
    #[serde(default = "default_true")]
    pub show_idle_clock: bool,
    pub always_visible: bool,
    pub show_visualizer: bool,
    pub show_lyrics: bool,
    pub romanize_lyrics: bool,
    pub lyric_font_size: f32,
    pub lyric_highlight_color: String,
    pub lyric_color_match_artwork: bool,
    pub lyrics_offset_secs: f32,
    #[serde(default = "default_true")]
    pub lyrics_auto_sync: bool,
    #[serde(default)]
    pub lyrics_track_offsets: std::collections::HashMap<String, f32>,
    pub show_sound_hud: bool,
    pub show_brightness_hud: bool,
    pub show_battery_hud: bool,
    pub show_low_battery_hud: bool,
    pub show_screenshot_hud: bool,
    pub show_whatsapp_hud: bool,
    pub show_call_hud: bool,
    pub low_battery_threshold: u32,
    pub hide_native_osd: bool,
    pub top_offset: u32,
    pub scale: f32,
    pub google_calendar_ics_url: String,
    pub enabled_tabs: Vec<String>,
    pub drop_shelf: Vec<ShelfItem>,
    pub appointments: Vec<AppointmentItem>,
    #[serde(default)]
    pub sticky_notes: Vec<StickyNoteItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct WidgetsConfig {
    pub enabled: bool,
    pub show_clock: bool,
    pub show_system: bool,
    pub show_calendar: bool,
    pub show_notes: bool,
    pub quick_notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct SpotlightConfig {
    pub hotkey: String,
    pub clipboard_history_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct CrashReportingConfig {
    pub enabled: bool,
    pub github_repo: String,
    pub github_issue_number: u32,
    pub github_token: String,
}

fn legacy_config_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct YangituConfig {
    #[serde(default = "legacy_config_version")]
    pub config_version: u32,
    pub language: String, // "en" | "id"
    pub launch_at_startup: bool,
    pub theme: String, // "liquid-glass" | "frosted-dark" | "frosted-light"
    pub accent_color: String,
    pub adaptive_wallpaper_tint: bool,
    pub blur_intensity: u32,
    #[serde(default = "default_glass_opacity")]
    pub glass_opacity: u32,
    pub menubar_enabled: bool,
    pub menubar_transparent: bool,
    pub status_pills_enabled: bool,
    pub status_pills_auto_hide: bool,
    #[serde(default = "default_status_pills_position")]
    pub status_pills_position: String, // "top-right" | "top-left" | "bottom-right" | "bottom-left"
    #[serde(default)]
    pub status_pills_split: bool,
    #[serde(default = "default_status_pills_split_edge")]
    pub status_pills_split_edge: String, // "top" | "bottom"
    #[serde(default = "default_status_pills_left_items")]
    pub status_pills_left_items: Vec<String>,
    #[serde(default = "default_status_pills_right_items")]
    pub status_pills_right_items: Vec<String>,
    pub status_pills_items: Vec<String>,
    #[serde(default = "default_icon_style")]
    pub icon_style: String, // "default" | "dark" | "clear" | "tinted"
    #[serde(default = "default_icon_style_tone")]
    pub icon_style_tone: String, // "light" | "dark" | "auto"
    #[serde(default = "default_icon_tint_color")]
    pub icon_tint_color: String, // "auto" or "#RRGGBB"
    #[serde(default)]
    pub notifications: NotificationsConfig,
    pub power_pill_logo: String, // "windows" | "apple"
    #[serde(default = "default_power_menu_style")]
    pub power_menu_style: String, // "cards" | "classic"
    pub time_format: String, // "12h" | "24h"
    pub turbo_mode: bool,
    #[serde(default = "default_true")]
    pub auto_scale_monitor: bool,
    #[serde(default)]
    pub gaming: GamingConfig,
    pub dock: DockConfig,
    pub notch: NotchConfig,
    pub widgets: WidgetsConfig,
    pub spotlight: SpotlightConfig,
    pub crash_reporting: CrashReportingConfig,
}

impl Default for PinnedApp {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            path: String::new(),
            args: Vec::new(),
            kind: "app".to_string(),
        }
    }
}

impl Default for ShelfItem {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            path: String::new(),
            size_bytes: 0,
        }
    }
}

impl Default for AppointmentItem {
    fn default() -> Self {
        Self {
            id: String::new(),
            date: String::new(),
            time: "09:00".to_string(),
            title: String::new(),
            source: "local".to_string(),
        }
    }
}

impl Default for StickyNoteItem {
    fn default() -> Self {
        Self {
            id: String::new(),
            text: String::new(),
            color: "yellow".to_string(),
            updated_at: 0,
        }
    }
}

impl Default for DockConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            icon_size: 34, // Small preset default (compact & sleek)
            magnification: 1.45,
            bottom_margin: 6,
            auto_hide: false,
            auto_hide_delay_secs: default_dock_auto_hide_delay_secs(),
            hide_windows_taskbar: false, // Safety first: always false by default
            auto_hide_windows_taskbar: true,
            show_running_apps: true,
            show_app_labels: true,
            show_window_preview: true,
            minimize_animation: true,
            window_animation_style: default_window_animation_style(),
            finder_icon_style: default_finder_icon_style(),
            indicator_color: "#FFFFFF".to_string(),
            launchpad_action: "spotlight".to_string(),
            pinned_apps: default_pinned_apps(),
        }
    }
}

impl Default for NotchConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            auto_hide: true, // Auto-hide OLED Dynamic Island when idle
            hover_sensitivity: default_notch_hover_sensitivity(),
            show_idle_clock: true,
            always_visible: false,
            show_visualizer: false,
            show_lyrics: true, // Show live synced lyrics in compact Dynamic Island
            romanize_lyrics: true, // Romanize non-Latin lyrics (JP/KR/AR/CN/etc.)
            lyric_font_size: default_lyric_font_size(),
            lyric_highlight_color: "#67E8F9".to_string(),
            lyric_color_match_artwork: false,
            lyrics_offset_secs: 0.0,
            lyrics_auto_sync: true,
            lyrics_track_offsets: std::collections::HashMap::new(),
            show_sound_hud: true,
            show_brightness_hud: true,
            show_battery_hud: true,
            show_low_battery_hud: true,
            show_screenshot_hud: true,
            show_whatsapp_hud: true,
            show_call_hud: true,
            low_battery_threshold: 20,
            hide_native_osd: true,
            top_offset: 8,
            scale: 1.2, // Preferred 1.2x OLED Dynamic Island default
            google_calendar_ics_url: String::new(),
            enabled_tabs: default_enabled_notch_tabs(),
            drop_shelf: Vec::new(),
            appointments: Vec::new(),
            sticky_notes: Vec::new(),
        }
    }
}

impl Default for WidgetsConfig {
    fn default() -> Self {
        Self {
            enabled: false, // Clean Mode default: no top-right widgets clutter
            show_clock: true,
            show_system: true,
            show_calendar: true,
            show_notes: true,
            quick_notes: "Welcome to Yangitu (macOS 26 Tahoe)\n• Press Alt + Space for Spotlight\n• Right-click tray icon for Settings & Quit\n• Hover the Dynamic Island for Media & Shelf".to_string(),
        }
    }
}

impl Default for SpotlightConfig {
    fn default() -> Self {
        Self {
            hotkey: "Alt+Space".to_string(),
            clipboard_history_enabled: true,
        }
    }
}

impl Default for CrashReportingConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            github_repo: "pockysman/yangitu".to_string(),
            github_issue_number: 1,
            github_token: String::new(),
        }
    }
}

impl Default for YangituConfig {
    fn default() -> Self {
        Self {
            config_version: 23,
            language: "en".to_string(),
            launch_at_startup: false,
            theme: "liquid-glass".to_string(),
            accent_color: "#0A84FF".to_string(),
            adaptive_wallpaper_tint: true,
            blur_intensity: 28,
            glass_opacity: default_glass_opacity(),
            menubar_enabled: false, // Clean Mode default: no top-left/top-right menu clutter
            menubar_transparent: true,
            status_pills_enabled: true, // Top-right floating Date, Battery & Clock pills
            status_pills_auto_hide: true, // Auto-hide on fullscreen/maximized apps so X button is clickable
            status_pills_position: default_status_pills_position(),
            status_pills_split: false,
            status_pills_split_edge: default_status_pills_split_edge(),
            status_pills_left_items: default_status_pills_left_items(),
            status_pills_right_items: default_status_pills_right_items(),
            status_pills_items: default_status_pills_items(),
            icon_style: default_icon_style(),
            icon_style_tone: default_icon_style_tone(),
            icon_tint_color: default_icon_tint_color(),
            notifications: NotificationsConfig::default(),
            power_pill_logo: default_power_pill_logo(),
            power_menu_style: default_power_menu_style(),
            time_format: "12h".to_string(),
            turbo_mode: false,
            auto_scale_monitor: true,
            gaming: GamingConfig::default(),
            dock: DockConfig::default(),
            notch: NotchConfig::default(),
            widgets: WidgetsConfig::default(),
            spotlight: SpotlightConfig::default(),
            crash_reporting: CrashReportingConfig::default(),
        }
    }
}

pub fn default_pinned_apps() -> Vec<PinnedApp> {
    let mut apps = vec![
        PinnedApp {
            id: "builtin-finder".into(),
            name: "Finder".into(),
            path: r"C:\Windows\explorer.exe".into(),
            args: vec![],
            kind: "builtin".into(),
        },
        PinnedApp {
            id: "builtin-launchpad".into(),
            name: "Launchpad".into(),
            path: "spotlight:apps".into(),
            args: vec![],
            kind: "builtin".into(),
        },
    ];

    let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    let pf = std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into());
    let pf86 =
        std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| r"C:\Program Files (x86)".into());

    let candidates: Vec<(&str, &str, Vec<String>)> = vec![
        (
            "browser-chrome",
            "Google Chrome",
            vec![
                format!(r"{}\Google\Chrome\Application\chrome.exe", pf),
                format!(r"{}\Google\Chrome\Application\chrome.exe", pf86),
                format!(r"{}\Google\Chrome\Application\chrome.exe", local),
            ],
        ),
        (
            "browser-edge",
            "Edge",
            vec![
                format!(r"{}\Microsoft\Edge\Application\msedge.exe", pf86),
                format!(r"{}\Microsoft\Edge\Application\msedge.exe", pf),
            ],
        ),
        (
            "vscode",
            "VS Code",
            vec![
                format!(r"{}\Programs\Microsoft VS Code\Code.exe", local),
                format!(r"{}\Microsoft VS Code\Code.exe", pf),
            ],
        ),
        (
            "terminal",
            "Terminal",
            vec![
                format!(r"{}\Microsoft\WindowsApps\wt.exe", local),
                r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe".into(),
            ],
        ),
        (
            "spotify",
            "Spotify",
            vec![format!(r"{}\Spotify\Spotify.exe", appdata)],
        ),
        (
            "discord",
            "Discord",
            vec![format!(r"{}\Discord\Update.exe", local)],
        ),
        (
            "notepad",
            "Notes",
            vec![r"C:\Windows\System32\notepad.exe".into()],
        ),
        (
            "calculator",
            "Calculator",
            vec![r"C:\Windows\System32\calc.exe".into()],
        ),
    ];

    for (id, name, paths) in candidates {
        if let Some(found) = paths.into_iter().find(|p| Path::new(p).exists()) {
            let args = if id == "discord" {
                vec!["--processStart".into(), "Discord.exe".into()]
            } else {
                vec![]
            };
            apps.push(PinnedApp {
                id: id.into(),
                name: name.into(),
                path: found,
                args,
                kind: "app".into(),
            });
        }
    }

    apps
}

pub fn config_dir() -> PathBuf {
    let base = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("Yangitu")
}

pub fn config_path() -> PathBuf {
    config_dir().join("config.json")
}

pub fn load_config() -> YangituConfig {
    let path = config_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(mut cfg) = serde_json::from_str::<YangituConfig>(&raw) {
            let mut changed = false;
            if cfg.dock.pinned_apps.is_empty() {
                cfg.dock.pinned_apps = default_pinned_apps();
                changed = true;
            }
            // Migrate v1 configs cleanly to v2 Clean Mode defaults
            if cfg.config_version < 2 {
                cfg.menubar_enabled = false;
                cfg.widgets.enabled = false;
                changed = true;
            }
            // Migrate removed clear-tahoe theme to liquid-glass
            if cfg.theme == "clear-tahoe" {
                cfg.theme = "liquid-glass".to_string();
                changed = true;
            }
            // Migrate v2 configs to v3 sleek Dock (Small 34px) & 1.2x Dynamic Island
            if cfg.config_version < 3 {
                cfg.dock.icon_size = 34;
                cfg.dock.magnification = 1.45;
                cfg.dock.bottom_margin = 6;
                cfg.notch.scale = 1.2;
                changed = true;
            }
            // Migrate v3 configs to v4 auto-hide OLED Dynamic Island
            if cfg.config_version < 4 {
                cfg.notch.auto_hide = true;
                changed = true;
            }
            // Migrate v4 configs to v5 adaptive wallpaper tint & macOS minimize animation
            if cfg.config_version < 5 {
                cfg.adaptive_wallpaper_tint = true;
                cfg.dock.minimize_animation = true;
                changed = true;
            }
            // Migrate v5 configs to v6 live synced lyrics in compact Dynamic Island
            if cfg.config_version < 6 {
                cfg.notch.show_lyrics = true;
                changed = true;
            }
            // Migrate v6 configs to v7 Alcove Sound & Brightness HUD
            if cfg.config_version < 7 {
                cfg.notch.show_sound_hud = true;
                cfg.notch.show_brightness_hud = true;
                changed = true;
            }
            // Migrate v7 configs to v8 automatic GitHub crash reporting
            if cfg.config_version < 8 {
                if cfg.crash_reporting.github_repo.trim().is_empty() {
                    cfg.crash_reporting.github_repo = "pockysman/yangitu".to_string();
                }
                if cfg.crash_reporting.github_issue_number == 0 {
                    cfg.crash_reporting.github_issue_number = 1;
                }
                cfg.crash_reporting.enabled = true;
                changed = true;
            }
            // Migrate v8 configs to v9 floating Dynamic Island + native OSD suppression
            if cfg.config_version < 9 {
                cfg.notch.top_offset = 8;
                cfg.notch.hide_native_osd = true;
                changed = true;
            }
            // Migrate v9 configs to v10 bilingual i18n + Windows autostart setting
            if cfg.config_version < 10 {
                if cfg.language != "en" && cfg.language != "id" {
                    cfg.language = "en".to_string();
                }
                cfg.config_version = 10;
                changed = true;
            }
            // Migrate v10 configs to v11 battery charging/unplugged HUD notifications
            if cfg.config_version < 11 {
                cfg.notch.show_battery_hud = true;
                cfg.config_version = 11;
                changed = true;
            }
            // Migrate v11 configs to v12 Launchpad action + Low Battery HUD notifications
            if cfg.config_version < 12 {
                if cfg.dock.launchpad_action != "spotlight"
                    && cfg.dock.launchpad_action != "windows-start"
                {
                    cfg.dock.launchpad_action = "spotlight".to_string();
                }
                cfg.notch.show_low_battery_hud = true;
                if cfg.notch.low_battery_threshold == 0 {
                    cfg.notch.low_battery_threshold = 20;
                }
                cfg.config_version = 12;
                changed = true;
            }
            // Migrate v12 configs to v13 Calendar appointments & karaoke lyric sync offset
            if cfg.config_version < 13 {
                cfg.config_version = 13;
                changed = true;
            }
            // Migrate v13 configs to v14 floating top-right Status Pills (Date, Battery, Clock)
            if cfg.config_version < 14 {
                cfg.status_pills_enabled = true;
                cfg.config_version = 14;
                changed = true;
            }
            // Migrate v14 configs to v15 auto-hide Status Pills on fullscreen/maximized apps
            if cfg.config_version < 15 {
                cfg.status_pills_auto_hide = true;
                cfg.config_version = 15;
                changed = true;
            }
            // Migrate v15 configs to v16 (genie/slide, romanize lyrics, lyric artwork match, custom DI tabs)
            if cfg.config_version < 16 {
                if cfg.dock.window_animation_style != "genie"
                    && cfg.dock.window_animation_style != "slide"
                {
                    cfg.dock.window_animation_style = default_window_animation_style();
                }
                if cfg.notch.enabled_tabs.is_empty() {
                    cfg.notch.enabled_tabs = default_enabled_notch_tabs();
                } else if !cfg.notch.enabled_tabs.iter().any(|t| t == "notifs") {
                    cfg.notch.enabled_tabs.insert(1.min(cfg.notch.enabled_tabs.len()), "notifs".to_string());
                }
                cfg.notch.romanize_lyrics = true;
                cfg.config_version = 16;
                changed = true;
            }
            // Migrate v16 configs to v17 (lyric font size, screenshot HUD, status pills customizer, power logo, finder icon)
            if cfg.config_version < 17 {
                if !matches!(
                    cfg.dock.finder_icon_style.as_str(),
                    "finder" | "blue-folder" | "windows"
                ) {
                    cfg.dock.finder_icon_style = default_finder_icon_style();
                }
                if cfg.notch.lyric_font_size < 10.0 || cfg.notch.lyric_font_size > 18.0 {
                    cfg.notch.lyric_font_size = default_lyric_font_size();
                }
                cfg.notch.show_screenshot_hud = true;
                if cfg.status_pills_items.is_empty() {
                    cfg.status_pills_items = default_status_pills_items();
                } else if !cfg.status_pills_items.iter().any(|x| x == "power") {
                    cfg.status_pills_items.push("power".to_string());
                }
                if cfg.power_pill_logo != "windows" && cfg.power_pill_logo != "apple" {
                    cfg.power_pill_logo = default_power_pill_logo();
                }
                cfg.config_version = 17;
                changed = true;
            }
            // Migrate v17 configs to v18 (dock auto-hide delay, glass opacity, power menu style, wifi & volume pills)
            if cfg.config_version < 18 {
                if cfg.dock.auto_hide_delay_secs <= 0.0 || !cfg.dock.auto_hide_delay_secs.is_finite() {
                    cfg.dock.auto_hide_delay_secs = default_dock_auto_hide_delay_secs();
                } else {
                    cfg.dock.auto_hide_delay_secs = cfg.dock.auto_hide_delay_secs.clamp(0.5, 10.0);
                }
                if cfg.glass_opacity == 0 {
                    cfg.glass_opacity = default_glass_opacity();
                } else {
                    cfg.glass_opacity = cfg.glass_opacity.clamp(15, 95);
                }
                if cfg.power_menu_style != "cards" && cfg.power_menu_style != "classic" {
                    cfg.power_menu_style = default_power_menu_style();
                }
                if cfg.status_pills_items.is_empty() {
                    cfg.status_pills_items = default_status_pills_items();
                } else {
                    let insert_pos = cfg
                        .status_pills_items
                        .iter()
                        .position(|x| x == "usb")
                        .map(|i| i + 1)
                        .unwrap_or(0);
                    if !cfg.status_pills_items.iter().any(|x| x == "wifi") {
                        cfg.status_pills_items
                            .insert(insert_pos.min(cfg.status_pills_items.len()), "wifi".to_string());
                    }
                    let vol_pos = cfg
                        .status_pills_items
                        .iter()
                        .position(|x| x == "wifi")
                        .map(|i| i + 1)
                        .unwrap_or(insert_pos);
                    if !cfg.status_pills_items.iter().any(|x| x == "volume") {
                        cfg.status_pills_items
                            .insert(vol_pos.min(cfg.status_pills_items.len()), "volume".to_string());
                    }
                }
                cfg.config_version = 18;
                changed = true;
            }
            // Migrate v18 configs to v19 (Dynamic Island idle clock toggle)
            if cfg.config_version < 19 {
                cfg.notch.show_idle_clock = true;
                cfg.config_version = 19;
                changed = true;
            }
            // Migrate v19 configs to v20 (Gaming Mode, monitor auto-scale, dock labels & live preview)
            if cfg.config_version < 20 {
                cfg.auto_scale_monitor = true;
                cfg.dock.show_app_labels = true;
                cfg.dock.show_window_preview = true;
                cfg.gaming.show_media_and_lyrics = true;
                cfg.gaming.show_notifications = true;
                cfg.config_version = 20;
                changed = true;
            }
            // Migrate v20 configs to v21 (System Monitor status pill, Windows auto-hide taskbar option, Sticky Notes)
            // Note: preserve existing users' enabled_tabs untouched; fresh installs get ["media", "focus", "calendar"].
            if cfg.config_version < 21 {
                if cfg.status_pills_items.is_empty() {
                    cfg.status_pills_items = default_status_pills_items();
                } else if !cfg.status_pills_items.iter().any(|x| x == "system") {
                    let insert_pos = cfg
                        .status_pills_items
                        .iter()
                        .position(|x| x == "usb")
                        .map(|i| i + 1)
                        .unwrap_or(0);
                    cfg.status_pills_items.insert(
                        insert_pos.min(cfg.status_pills_items.len()),
                        "system".to_string(),
                    );
                }
                cfg.config_version = 21;
                changed = true;
            }
            // Migrate v21 configs to v22 (Icon styles, 4-corner/split status pills, auto-sync lyrics, per-app notifications)
            if cfg.config_version < 22 {
                if !matches!(
                    cfg.icon_style.as_str(),
                    "default" | "dark" | "clear" | "tinted"
                ) {
                    cfg.icon_style = default_icon_style();
                }
                if !matches!(cfg.icon_style_tone.as_str(), "light" | "dark" | "auto") {
                    cfg.icon_style_tone = default_icon_style_tone();
                }
                if cfg.icon_tint_color.trim().is_empty() {
                    cfg.icon_tint_color = default_icon_tint_color();
                }
                if !matches!(
                    cfg.status_pills_position.as_str(),
                    "top-right" | "top-left" | "bottom-right" | "bottom-left"
                ) {
                    cfg.status_pills_position = default_status_pills_position();
                }
                if !matches!(cfg.status_pills_split_edge.as_str(), "top" | "bottom") {
                    cfg.status_pills_split_edge = default_status_pills_split_edge();
                }
                if cfg.status_pills_left_items.is_empty() && cfg.status_pills_right_items.is_empty() {
                    cfg.status_pills_left_items = default_status_pills_left_items();
                    cfg.status_pills_right_items = default_status_pills_right_items();
                }
                cfg.notch.lyrics_auto_sync = true;
                cfg.notifications.whatsapp.enabled = cfg.notch.show_whatsapp_hud;
                cfg.notifications.discord.enabled = cfg.notch.show_whatsapp_hud;
                cfg.notifications.telegram.enabled = cfg.notch.show_whatsapp_hud;
                cfg.notifications.line.enabled = cfg.notch.show_whatsapp_hud;
                cfg.notifications.calls.enabled = cfg.notch.show_call_hud;
                cfg.config_version = 22;
                changed = true;
            }
            // Migrate v22 configs to v23 (Dynamic Island hover reveal sensitivity)
            if cfg.config_version < 23 {
                if !matches!(
                    cfg.notch.hover_sensitivity.as_str(),
                    "low" | "medium" | "high"
                ) {
                    cfg.notch.hover_sensitivity = default_notch_hover_sensitivity();
                }
                cfg.config_version = 23;
                changed = true;
            }
            if changed {
                let _ = save_config(&cfg);
            }
            return cfg;
        }
    }
    let cfg = YangituConfig::default();
    let _ = save_config(&cfg);
    cfg
}

pub fn save_config(cfg: &YangituConfig) -> Result<(), String> {
    let dir = config_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("create config dir failed: {e}"))?;
    let target = config_path();
    let tmp = dir.join("config.json.tmp");
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("serialize config failed: {e}"))?;
    fs::write(&tmp, json).map_err(|e| format!("write tmp config failed: {e}"))?;
    fs::rename(&tmp, &target).map_err(|e| format!("rename config failed: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_config_safety_invariants() {
        let cfg = YangituConfig::default();
        assert_eq!(cfg.config_version, 23);
        assert_eq!(cfg.notch.hover_sensitivity, "medium");
        assert_eq!(cfg.icon_style, "default");
        assert_eq!(cfg.icon_style_tone, "auto");
        assert_eq!(cfg.icon_tint_color, "auto");
        assert_eq!(cfg.status_pills_position, "top-right");
        assert!(!cfg.status_pills_split);
        assert!(cfg.notch.lyrics_auto_sync);
        assert!(cfg.notifications.queue_instead_of_replace);
        assert!((cfg.notifications.default_duration_secs - 3.0).abs() < 0.01);
        assert!(cfg.dock.auto_hide_windows_taskbar);
        assert!(cfg.notch.sticky_notes.is_empty());
        assert_eq!(
            cfg.notch.enabled_tabs,
            vec!["media".to_string(), "focus".to_string(), "calendar".to_string()]
        );
        assert!(cfg.status_pills_items.contains(&"system".to_string()));
        assert!(cfg.auto_scale_monitor);
        assert!(!cfg.gaming.enabled);
        assert!(cfg.gaming.show_media_and_lyrics);
        assert!(cfg.gaming.show_notifications);
        assert!(cfg.dock.show_app_labels);
        assert!(cfg.dock.show_window_preview);
        assert!(cfg.notch.show_idle_clock);
        assert!(cfg.status_pills_enabled);
        assert!(cfg.status_pills_auto_hide);
        assert_eq!(cfg.power_pill_logo, "windows");
        assert_eq!(cfg.power_menu_style, "cards");
        assert_eq!(cfg.glass_opacity, 35);
        assert!((cfg.dock.auto_hide_delay_secs - 3.0).abs() < 0.01);
        assert!(cfg.status_pills_items.contains(&"wifi".to_string()));
        assert!(cfg.status_pills_items.contains(&"volume".to_string()));
        assert!(cfg.status_pills_items.contains(&"power".to_string()));
        assert_eq!(cfg.dock.finder_icon_style, "finder");
        assert!((cfg.notch.lyric_font_size - 12.0).abs() < 0.01);
        assert!(cfg.notch.show_screenshot_hud);
        assert_eq!(cfg.dock.window_animation_style, "genie");
        assert!(cfg.notch.romanize_lyrics);
        assert!(!cfg.notch.lyric_color_match_artwork);
        assert_eq!(
            cfg.notch.enabled_tabs,
            vec!["media".to_string(), "focus".to_string(), "calendar".to_string()]
        );
        assert_eq!(cfg.language, "en");
        assert!(!cfg.launch_at_startup);
        assert!(!cfg.dock.hide_windows_taskbar);
        assert_eq!(cfg.dock.launchpad_action, "spotlight");
        assert!(!cfg.menubar_enabled);
        assert!(!cfg.widgets.enabled);
        assert!(cfg.notch.auto_hide);
        assert!(cfg.notch.show_lyrics);
        assert!(cfg.notch.show_sound_hud);
        assert!(cfg.notch.show_brightness_hud);
        assert!(cfg.notch.show_battery_hud);
        assert!(cfg.notch.show_low_battery_hud);
        assert_eq!(cfg.notch.low_battery_threshold, 20);
        assert!(cfg.notch.hide_native_osd);
        assert_eq!(cfg.notch.top_offset, 8);
        assert!(cfg.crash_reporting.enabled);
        assert_eq!(cfg.crash_reporting.github_repo, "pockysman/yangitu");
        assert_eq!(cfg.crash_reporting.github_issue_number, 1);
        assert!(cfg.adaptive_wallpaper_tint);
        assert!(cfg.dock.minimize_animation);
        assert_eq!(cfg.dock.icon_size, 34);
        assert!((cfg.notch.scale - 1.2).abs() < 0.001);
        assert_eq!(cfg.theme, "liquid-glass");
        assert!(cfg.dock.magnification >= 1.0);
        assert!(!cfg.dock.pinned_apps.is_empty());
    }

    #[test]
    fn config_serde_round_trip() {
        let mut cfg = YangituConfig::default();
        cfg.theme = "frosted-dark".into();
        cfg.blur_intensity = 34;
        cfg.dock.bottom_margin = 14;
        cfg.notch.scale = 1.15;
        cfg.notch.auto_hide = false;
        cfg.widgets.quick_notes = "Test note".into();
        let json = serde_json::to_string(&cfg).expect("serialize");
        let back: YangituConfig = serde_json::from_str(&json).expect("deserialize");
        assert_eq!(back.theme, "frosted-dark");
        assert_eq!(back.blur_intensity, 34);
        assert_eq!(back.dock.bottom_margin, 14);
        assert!((back.notch.scale - 1.15).abs() < 0.001);
        assert!(!back.notch.auto_hide);
        assert_eq!(back.widgets.quick_notes, "Test note");
    }

    #[test]
    fn partial_json_uses_defaults() {
        let cfg: YangituConfig = serde_json::from_str(r#"{"theme":"frosted-light"}"#).unwrap();
        assert_eq!(cfg.theme, "frosted-light");
        assert!(!cfg.menubar_enabled);
        assert!(!cfg.widgets.enabled);
        assert!(!cfg.dock.hide_windows_taskbar);
        assert_eq!(cfg.config_version, 1);
    }

    #[test]
    fn v15_config_deserializes_with_v16_defaults() {
        let legacy = r#"{
            "config_version": 15,
            "dock": { "icon_size": 34, "minimize_animation": true },
            "notch": { "show_lyrics": true }
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v15");
        assert_eq!(cfg.dock.window_animation_style, "genie");
        assert!(cfg.notch.romanize_lyrics);
        assert!(!cfg.notch.lyric_color_match_artwork);
        assert_eq!(cfg.notch.enabled_tabs.len(), 3);
        assert!(cfg.notch.enabled_tabs.contains(&"media".to_string()));
        assert!(cfg.notch.enabled_tabs.contains(&"focus".to_string()));
        assert!(cfg.notch.enabled_tabs.contains(&"calendar".to_string()));
    }

    #[test]
    fn v16_config_deserializes_with_v17_defaults() {
        let legacy = r#"{
            "config_version": 16,
            "dock": { "window_animation_style": "slide" },
            "notch": { "romanize_lyrics": false }
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v16");
        assert_eq!(cfg.dock.finder_icon_style, "finder");
        assert_eq!(cfg.dock.window_animation_style, "slide");
        assert!((cfg.notch.lyric_font_size - 12.0).abs() < 0.01);
        assert!(cfg.notch.show_screenshot_hud);
        assert_eq!(cfg.power_pill_logo, "windows");
        assert_eq!(cfg.status_pills_items.len(), 9);
    }

    #[test]
    fn v17_config_deserializes_with_v18_defaults() {
        let legacy = r#"{
            "config_version": 17,
            "power_pill_logo": "apple",
            "status_pills_items": ["usb", "date", "battery", "clock", "tray", "power"]
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v17");
        assert_eq!(cfg.power_pill_logo, "apple");
        assert_eq!(cfg.power_menu_style, "cards");
        assert_eq!(cfg.glass_opacity, 35);
        assert!((cfg.dock.auto_hide_delay_secs - 3.0).abs() < 0.01);
    }

    #[test]
    fn v18_config_deserializes_with_v19_defaults() {
        let legacy = r#"{
            "config_version": 18,
            "glass_opacity": 40,
            "power_menu_style": "classic"
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v18");
        assert_eq!(cfg.glass_opacity, 40);
        assert_eq!(cfg.power_menu_style, "classic");
        assert!(cfg.notch.show_idle_clock);
    }

    #[test]
    fn v19_config_deserializes_with_v20_defaults() {
        let legacy = r#"{
            "config_version": 19,
            "turbo_mode": true,
            "dock": { "icon_size": 40 }
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v19");
        assert!(cfg.turbo_mode);
        assert_eq!(cfg.dock.icon_size, 40);
        assert!(cfg.auto_scale_monitor);
        assert!(cfg.dock.show_app_labels);
        assert!(cfg.dock.show_window_preview);
        assert!(!cfg.gaming.enabled);
        assert!(cfg.gaming.show_media_and_lyrics);
        assert!(cfg.gaming.show_notifications);
        assert!(cfg.gaming.custom_games.is_empty());
    }

    #[test]
    fn v20_config_deserializes_with_v21_defaults() {
        let legacy = r#"{
            "config_version": 20,
            "notch": { "enabled_tabs": ["media", "notifs", "focus", "quick-share", "calendar"] },
            "status_pills_items": ["usb", "wifi", "volume", "date", "battery", "clock", "tray", "power"]
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v20");
        assert!(cfg.dock.auto_hide_windows_taskbar);
        assert!(cfg.notch.sticky_notes.is_empty());
        // Existing user's enabled_tabs preserved
        assert_eq!(cfg.notch.enabled_tabs.len(), 5);
        assert!(cfg.notch.enabled_tabs.contains(&"notifs".to_string()));
    }

    #[test]
    fn v21_config_deserializes_with_v22_defaults() {
        let legacy = r#"{
            "config_version": 21,
            "status_pills_items": ["date", "clock", "wifi", "power"]
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v21");
        assert_eq!(cfg.icon_style, "default");
        assert_eq!(cfg.icon_style_tone, "auto");
        assert_eq!(cfg.icon_tint_color, "auto");
        assert_eq!(cfg.status_pills_position, "top-right");
        assert!(!cfg.status_pills_split);
        assert_eq!(cfg.status_pills_split_edge, "top");
        assert_eq!(cfg.status_pills_left_items, vec!["date", "clock"]);
        assert!(cfg.notch.lyrics_auto_sync);
        assert!(cfg.notifications.queue_instead_of_replace);
        assert!(cfg.notifications.whatsapp.enabled);
        assert!((cfg.notifications.discord.duration_secs - 3.0).abs() < 0.01);
        assert!((cfg.notifications.calls.duration_secs - 15.0).abs() < 0.01);
    }

    #[test]
    fn v22_config_deserializes_with_v23_defaults() {
        let legacy = r#"{
            "config_version": 22,
            "notch": { "auto_hide": true }
        }"#;
        let cfg: YangituConfig = serde_json::from_str(legacy).expect("parse v22");
        assert!(cfg.notch.auto_hide);
        assert_eq!(cfg.notch.hover_sensitivity, "medium");
    }
}
