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
pub struct DockConfig {
    pub enabled: bool,
    pub icon_size: u32,
    pub magnification: f32,
    pub bottom_margin: u32,
    pub auto_hide: bool,
    pub hide_windows_taskbar: bool,
    pub show_running_apps: bool,
    pub pinned_apps: Vec<PinnedApp>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct NotchConfig {
    pub enabled: bool,
    pub always_visible: bool,
    pub show_visualizer: bool,
    pub scale: f32,
    pub drop_shelf: Vec<ShelfItem>,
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

fn legacy_config_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct YangituConfig {
    #[serde(default = "legacy_config_version")]
    pub config_version: u32,
    pub theme: String, // "liquid-glass" | "frosted-dark" | "frosted-light" | "clear-tahoe"
    pub accent_color: String,
    pub blur_intensity: u32,
    pub menubar_enabled: bool,
    pub menubar_transparent: bool,
    pub dock: DockConfig,
    pub notch: NotchConfig,
    pub widgets: WidgetsConfig,
    pub spotlight: SpotlightConfig,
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

impl Default for DockConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            icon_size: 48,
            magnification: 1.52,
            bottom_margin: 8,
            auto_hide: false,
            hide_windows_taskbar: false, // Safety first: always false by default
            show_running_apps: true,
            pinned_apps: default_pinned_apps(),
        }
    }
}

impl Default for NotchConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            always_visible: true,
            show_visualizer: true,
            scale: 1.0,
            drop_shelf: Vec::new(),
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

impl Default for YangituConfig {
    fn default() -> Self {
        Self {
            config_version: 2,
            theme: "liquid-glass".to_string(),
            accent_color: "#0A84FF".to_string(),
            blur_intensity: 28,
            menubar_enabled: false, // Clean Mode default: no top-left/top-right menu clutter
            menubar_transparent: true,
            dock: DockConfig::default(),
            notch: NotchConfig::default(),
            widgets: WidgetsConfig::default(),
            spotlight: SpotlightConfig::default(),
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
                cfg.config_version = 2;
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
        assert_eq!(cfg.config_version, 2);
        assert!(!cfg.dock.hide_windows_taskbar);
        assert!(!cfg.menubar_enabled);
        assert!(!cfg.widgets.enabled);
        assert_eq!(cfg.theme, "liquid-glass");
        assert!(cfg.dock.magnification >= 1.0);
        assert!(!cfg.dock.pinned_apps.is_empty());
    }

    #[test]
    fn config_serde_round_trip() {
        let mut cfg = YangituConfig::default();
        cfg.theme = "clear-tahoe".into();
        cfg.blur_intensity = 34;
        cfg.dock.bottom_margin = 14;
        cfg.notch.scale = 1.15;
        cfg.widgets.quick_notes = "Test note".into();
        let json = serde_json::to_string(&cfg).expect("serialize");
        let back: YangituConfig = serde_json::from_str(&json).expect("deserialize");
        assert_eq!(back.theme, "clear-tahoe");
        assert_eq!(back.blur_intensity, 34);
        assert_eq!(back.dock.bottom_margin, 14);
        assert!((back.notch.scale - 1.15).abs() < 0.001);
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
}
