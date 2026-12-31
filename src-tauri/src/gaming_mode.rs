use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Default)]
pub struct GamingStatus {
    pub active: bool,
    pub game_name: Option<String>,
    pub exe_name: Option<String>,
    pub reason: String,
}

const EXCLUDED_EXES: &[&str] = &[
    "explorer.exe",
    "yangitu.exe",
    "chrome.exe",
    "msedge.exe",
    "brave.exe",
    "firefox.exe",
    "opera.exe",
    "vivaldi.exe",
    "arc.exe",
    "code.exe",
    "cursor.exe",
    "devenv.exe",
    "idea64.exe",
    "pycharm64.exe",
    "antigravity.exe",
    "windowsterminal.exe",
    "wt.exe",
    "powershell.exe",
    "pwsh.exe",
    "cmd.exe",
    "notepad.exe",
    "notepad++.exe",
    "spotify.exe",
    "vlc.exe",
    "obs64.exe",
    "discord.exe",
    "telegram.exe",
    "whatsapp.exe",
    "slack.exe",
    "zoom.exe",
    "teams.exe",
    "ms-teams.exe",
    "notion.exe",
    "figma.exe",
    "obsidian.exe",
    "taskmgr.exe",
    "systemsettings.exe",
    "applicationframehost.exe",
    "shellexperiencehost.exe",
    "startmenuexperiencehost.exe",
    "searchhost.exe",
    "textinputhost.exe",
    "lockapp.exe",
];

const GAME_DIR_MARKERS: &[&str] = &[
    r"\steamapps\common\",
    r"\epic games\",
    r"\riot games\",
    r"\xboxgames\",
    r"\ubisoft\",
    r"\ubisoft game launcher\games\",
    r"\ea games\",
    r"\electronic arts\",
    r"\origin games\",
    r"\hoyoverse\",
    r"\mihoyo\",
    r"\genshin impact\",
    r"\star rail\",
    r"\zenlesszonezero\",
    r"\battle.net\",
    r"\blizzard\",
    r"\gog galaxy\games\",
    r"\roblox\",
    r"\minecraft\",
    r"\wuthering waves\",
    r"\kuro games\",
];

const KNOWN_GAME_STEMS: &[&str] = &[
    "valorant",
    "cs2",
    "csgo",
    "dota2",
    "leagueoflegends",
    "league of legends",
    "genshinimpact",
    "starrail",
    "zenlesszonezero",
    "minecraft",
    "javaw",
    "robloxplayerbeta",
    "fortniteclient",
    "apex",
    "r5apex",
    "overwatch",
    "eldenring",
    "cyberpunk2077",
    "gtav",
    "gta5",
    "rdr2",
    "witcher3",
    "baldursgate3",
    "bg3",
    "bg3_dx11",
    "hl2",
    "terraria",
    "stardewvalley",
    "hollow_knight",
    "sekiro",
    "darksoulsiii",
    "palworld",
    "helldivers2",
    "wutheringwaves",
    "honkai",
    "osu!",
    "pubg",
    "tslgame",
    "rainbowsix",
    "destiny2",
    "warframe",
    "rocketleague",
    "eaSportsFc",
    "fifa23",
    "fc24",
    "fc25",
    "efootball",
    "pes2021",
    "pointblank",
];

fn pretty_exe_title(exe_name: &str, window_title: &str) -> String {
    let trimmed = window_title.trim();
    if !trimmed.is_empty() && trimmed.len() <= 48 {
        return trimmed.to_string();
    }
    let stem = Path::new(exe_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(exe_name)
        .replace(['_', '-'], " ");
    let mut chars = stem.chars();
    match chars.next() {
        Some(c) => c.to_uppercase().collect::<String>() + chars.as_str(),
        None => "Game".to_string(),
    }
}

pub fn classify_process_as_game(
    exe_path: &str,
    window_title: &str,
    d3d_fullscreen: bool,
    custom_games: &[String],
) -> GamingStatus {
    let lower_path = exe_path.trim().to_lowercase();
    let exe_name = Path::new(exe_path)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    let stem = Path::new(exe_path)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();

    if exe_name.is_empty() {
        return GamingStatus::default();
    }

    // 1. Custom games list always wins (even if app resembles a utility or browser)
    if custom_games.iter().any(|g| {
        let gl = g.trim().to_lowercase();
        !gl.is_empty() && (exe_name == gl || stem == gl || format!("{stem}.exe") == gl)
    }) {
        return GamingStatus {
            active: true,
            game_name: Some(pretty_exe_title(&exe_name, window_title)),
            exe_name: Some(exe_name),
            reason: "custom".to_string(),
        };
    }

    // 2. Hard exclusion for browsers, editors, shells, media players, chat apps
    if EXCLUDED_EXES.iter().any(|ex| *ex == exe_name) {
        return GamingStatus::default();
    }

    // 3. Known game install directories
    if GAME_DIR_MARKERS.iter().any(|m| lower_path.contains(m))
        && !exe_name.contains("launcher")
        && !exe_name.contains("updater")
        && !exe_name.contains("unins")
        && !exe_name.contains("crash")
    {
        return GamingStatus {
            active: true,
            game_name: Some(pretty_exe_title(&exe_name, window_title)),
            exe_name: Some(exe_name),
            reason: "game-dir".to_string(),
        };
    }

    // 4. Unreal / Shipping binaries or known game executable stems
    if stem.ends_with("-win64-shipping")
        || stem.ends_with("-win32-shipping")
        || KNOWN_GAME_STEMS
            .iter()
            .any(|k| stem == k.to_lowercase() || stem.starts_with(&format!("{}-", k.to_lowercase())))
    {
        return GamingStatus {
            active: true,
            game_name: Some(pretty_exe_title(&exe_name, window_title)),
            exe_name: Some(exe_name),
            reason: "known-game".to_string(),
        };
    }

    // 5. Exclusive Direct3D fullscreen app (not in excluded list)
    if d3d_fullscreen {
        return GamingStatus {
            active: true,
            game_name: Some(pretty_exe_title(&exe_name, window_title)),
            exe_name: Some(exe_name),
            reason: "d3d-fullscreen".to_string(),
        };
    }

    GamingStatus::default()
}

#[cfg(windows)]
pub fn detect_active_game(custom_games: &[String]) -> GamingStatus {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId,
    };

    unsafe {
        let fg = GetForegroundWindow();
        if fg.is_invalid() {
            return GamingStatus::default();
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(fg, Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return GamingStatus::default();
        }

        let d3d_fullscreen = SHQueryUserNotificationState()
            .map(|s| s == QUNS_RUNNING_D3D_FULL_SCREEN)
            .unwrap_or(false);

        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return GamingStatus::default();
        };
        let mut buf = vec![0u16; 520];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        );
        let _ = CloseHandle(handle);
        if ok.is_err() || size == 0 {
            return GamingStatus::default();
        }
        let exe_path = String::from_utf16_lossy(&buf[..size as usize]);

        let mut tbuf = vec![0u16; 160];
        let tlen = GetWindowTextW(fg, &mut tbuf);
        let title = if tlen > 0 {
            String::from_utf16_lossy(&tbuf[..tlen as usize])
        } else {
            String::new()
        };

        classify_process_as_game(&exe_path, &title, d3d_fullscreen, custom_games)
    }
}

#[cfg(not(windows))]
pub fn detect_active_game(_custom_games: &[String]) -> GamingStatus {
    GamingStatus::default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_known_games_and_custom_list() {
        let s1 = classify_process_as_game(
            r"D:\SteamLibrary\steamapps\common\Counter-Strike Global Offensive\game\bin\win64\cs2.exe",
            "Counter-Strike 2",
            false,
            &[],
        );
        assert!(s1.active);
        assert_eq!(s1.game_name.as_deref(), Some("Counter-Strike 2"));

        let s2 = classify_process_as_game(
            r"C:\MyGames\indie.exe",
            "Indie Game",
            false,
            &["indie.exe".to_string()],
        );
        assert!(s2.active);
        assert_eq!(s2.reason, "custom");

        let s3 = classify_process_as_game(
            r"D:\Games\MyTitle-Win64-Shipping.exe",
            "My Title",
            false,
            &[],
        );
        assert!(s3.active);
        assert_eq!(s3.reason, "known-game");
    }

    #[test]
    fn excludes_browsers_and_editors() {
        let chrome = classify_process_as_game(
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            "YouTube - Google Chrome",
            true,
            &[],
        );
        assert!(!chrome.active);

        let code = classify_process_as_game(
            r"C:\Users\dev\AppData\Local\Programs\Microsoft VS Code\Code.exe",
            "main.rs - Visual Studio Code",
            true,
            &[],
        );
        assert!(!code.active);

        let yangitu = classify_process_as_game(
            r"C:\Program Files\Yangitu\yangitu.exe",
            "Yangitu Settings",
            true,
            &[],
        );
        assert!(!yangitu.active);
    }
}
