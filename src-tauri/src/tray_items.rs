use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct TrayAppItem {
    pub id: String,
    pub name: String,
    pub exe_path: String,
    pub pid: u32,
    pub hwnd: Option<isize>,
    pub is_minimized: bool,
    pub is_background_tray: bool,
    pub icon_data_url: Option<String>,
}

const NOISE_EXES: &[&str] = &[
    "explorer.exe",
    "rundll32.exe",
    "svchost.exe",
    "yangitu.exe",
    "searchhost.exe",
    "shellexperiencehost.exe",
    "startmenuexperiencehost.exe",
    "textinputhost.exe",
    "applicationframehost.exe",
    "systemsettings.exe",
    "lockapp.exe",
    "sihost.exe",
    "ctfmon.exe",
    "conhost.exe",
    "dllhost.exe",
    "taskhostw.exe",
];

pub fn resolve_known_folder_path(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    const MAPPINGS: &[(&str, &str)] = &[
        ("{6D809377-6AF0-444B-8957-A3773F02200E}", r"C:\Program Files"),
        ("{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}", r"C:\Program Files (x86)"),
        ("{F38BF404-1D43-42F2-9305-67DE0B28FC23}", r"C:\Windows"),
        ("{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}", r"C:\Windows\System32"),
        ("{905E63B6-C1BF-494E-B29C-65B732D3D21A}", r"C:\Program Files"),
    ];
    for (guid, prefix) in MAPPINGS {
        if trimmed.len() >= guid.len() && trimmed[..guid.len()].eq_ignore_ascii_case(guid) {
            return format!("{}{}", prefix, &trimmed[guid.len()..]);
        }
    }
    trimmed.to_string()
}

pub fn is_noise_exe(path_or_name: &str) -> bool {
    let lower = path_or_name.replace('/', "\\").to_lowercase();
    let fname = lower.rsplit('\\').next().unwrap_or(&lower);
    NOISE_EXES.contains(&fname)
}

#[allow(dead_code)]
fn friendly_name_from_exe(exe_path: &str, tooltip: &str) -> String {
    let tip = tooltip
        .lines()
        .next()
        .unwrap_or("")
        .trim();
    if !tip.is_empty() && tip.len() <= 42 {
        return tip.to_string();
    }
    let fname = exe_path
        .replace('/', "\\")
        .rsplit('\\')
        .next()
        .unwrap_or(exe_path)
        .to_string();
    let stem = fname
        .strip_suffix(".exe")
        .or_else(|| fname.strip_suffix(".EXE"))
        .unwrap_or(&fname);
    if stem.is_empty() {
        "App".to_string()
    } else {
        let mut ch = stem.chars();
        match ch.next() {
            Some(first) => first.to_uppercase().collect::<String>() + ch.as_str(),
            None => stem.to_string(),
        }
    }
}

#[cfg(windows)]
fn read_notify_icon_registry() -> Vec<(String, String)> {
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_READ,
    };

    unsafe fn query_sz(hkey: HKEY, name: windows::core::PCWSTR) -> Option<String> {
        let mut buf = [0u16; 512];
        let mut bytes = (buf.len() * 2) as u32;
        if RegQueryValueExW(
            hkey,
            name,
            None,
            None,
            Some(buf.as_mut_ptr() as *mut u8),
            Some(&mut bytes),
        )
        .is_ok()
        {
            let count = (bytes as usize / 2).min(buf.len());
            let len = buf[..count].iter().position(|&c| c == 0).unwrap_or(count);
            let s = String::from_utf16_lossy(&buf[..len]).trim().to_string();
            if !s.is_empty() {
                return Some(s);
            }
        }
        None
    }

    let mut out = Vec::new();
    unsafe {
        let mut root = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Control Panel\NotifyIconSettings"),
            0,
            KEY_READ,
            &mut root,
        )
        .is_err()
        {
            return out;
        }

        let mut idx = 0u32;
        loop {
            let mut sub_name = [0u16; 128];
            let mut sub_len = sub_name.len() as u32;
            let status = RegEnumKeyExW(
                root,
                idx,
                windows::core::PWSTR(sub_name.as_mut_ptr()),
                &mut sub_len,
                None,
                windows::core::PWSTR::null(),
                None,
                None,
            );
            if status.is_err() {
                break;
            }
            idx += 1;

            let mut sub_key = HKEY::default();
            if RegOpenKeyExW(
                root,
                windows::core::PCWSTR(sub_name.as_ptr()),
                0,
                KEY_READ,
                &mut sub_key,
            )
            .is_ok()
            {
                if let Some(raw_exe) = query_sz(sub_key, w!("ExecutablePath")) {
                    let resolved = resolve_known_folder_path(&raw_exe);
                    let tip = query_sz(sub_key, w!("InitialTooltip")).unwrap_or_default();
                    if !resolved.is_empty() && !is_noise_exe(&resolved) {
                        out.push((resolved, tip));
                    }
                }
                let _ = RegCloseKey(sub_key);
            }
        }
        let _ = RegCloseKey(root);
    }
    out
}

#[cfg(windows)]
#[derive(Clone)]
struct WinInfo {
    hwnd: isize,
    pid: u32,
    title: String,
    is_minimized: bool,
    is_visible: bool,
}

#[cfg(windows)]
fn enumerate_user_windows() -> Vec<WinInfo> {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetWindowLongW, GetWindowTextW, GetWindowThreadProcessId,
        IsIconic, IsWindowVisible, GWL_EXSTYLE, WS_EX_TOOLWINDOW,
    };

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let out = &mut *(lparam.0 as *mut Vec<WinInfo>);
        let visible = IsWindowVisible(hwnd).as_bool();
        if !visible {
            return BOOL(1);
        }
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex & WS_EX_TOOLWINDOW.0) != 0 {
            return BOOL(1);
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return BOOL(1);
        }

        let mut cls = [0u16; 64];
        let clen = GetClassNameW(hwnd, &mut cls);
        if clen > 0 {
            let cname = String::from_utf16_lossy(&cls[..clen as usize]);
            if matches!(
                cname.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
                    | "Xaml_WindowedPopupClass"
                    | "NotifyIconOverflowWindow"
            ) {
                return BOOL(1);
            }
        }

        let mut tbuf = [0u16; 256];
        let tlen = GetWindowTextW(hwnd, &mut tbuf);
        let title = if tlen > 0 {
            String::from_utf16_lossy(&tbuf[..tlen as usize]).trim().to_string()
        } else {
            String::new()
        };
        if title.is_empty() {
            return BOOL(1);
        }

        out.push(WinInfo {
            hwnd: hwnd.0 as isize,
            pid,
            title,
            is_minimized: IsIconic(hwnd).as_bool(),
            is_visible: visible,
        });
        BOOL(1)
    }

    let mut list: Vec<WinInfo> = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut list as *mut _ as isize));
    }
    list
}

#[cfg(windows)]
pub fn list_tray_apps() -> Vec<TrayAppItem> {
    use std::collections::{HashMap, HashSet};
    use sysinfo::{ProcessRefreshKind, RefreshKind, System, UpdateKind};

    let mut sys = System::new_with_specifics(
        RefreshKind::nothing()
            .with_processes(ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet)),
    );
    sys.refresh_processes_specifics(
        sysinfo::ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
    );

    let mut by_path: HashMap<String, (u32, String)> = HashMap::new();
    let mut by_name: HashMap<String, (u32, String)> = HashMap::new();
    let mut pid_to_exe: HashMap<u32, String> = HashMap::new();
    let self_pid = std::process::id();

    for (pid, proc_info) in sys.processes() {
        let raw_pid = pid.as_u32();
        if raw_pid == self_pid || raw_pid < 100 {
            continue;
        }
        if let Some(exe) = proc_info.exe() {
            let exe_str = exe.to_string_lossy().to_string();
            let lower = exe_str.replace('/', "\\").to_lowercase();
            let fname = lower.rsplit('\\').next().unwrap_or(&lower).to_string();
            pid_to_exe.insert(raw_pid, exe_str.clone());
            by_path.entry(lower).or_insert((raw_pid, exe_str.clone()));
            by_name.entry(fname).or_insert((raw_pid, exe_str));
        }
    }

    let wins = enumerate_user_windows();
    let mut pid_wins: HashMap<u32, Vec<WinInfo>> = HashMap::new();
    for w in &wins {
        pid_wins.entry(w.pid).or_default().push(w.clone());
    }

    let mut seen_pids: HashSet<u32> = HashSet::new();
    let mut seen_exes: HashSet<String> = HashSet::new();
    let mut items: Vec<TrayAppItem> = Vec::new();

    // 1. Running apps registered in Windows 11 NotifyIconSettings
    for (reg_exe, tooltip) in read_notify_icon_registry() {
        let lower_path = reg_exe.replace('/', "\\").to_lowercase();
        let fname = lower_path.rsplit('\\').next().unwrap_or(&lower_path).to_string();
        let matched = by_path.get(&lower_path).or_else(|| by_name.get(&fname));
        let Some(&(pid, ref actual_exe)) = matched else {
            continue;
        };
        let exe_key = actual_exe.to_lowercase();
        if seen_pids.contains(&pid) || seen_exes.contains(&exe_key) || is_noise_exe(actual_exe) {
            continue;
        }
        seen_pids.insert(pid);
        seen_exes.insert(exe_key.clone());

        let wlist = pid_wins.get(&pid);
        let first_hwnd = wlist.and_then(|v| v.first().map(|x| x.hwnd));
        let has_visible_open = wlist
            .map(|v| v.iter().any(|x| x.is_visible && !x.is_minimized))
            .unwrap_or(false);
        let is_min = wlist
            .map(|v| !v.is_empty() && v.iter().all(|x| x.is_minimized))
            .unwrap_or(false);

        let name = friendly_name_from_exe(actual_exe, &tooltip);
        let icon_data_url = crate::icon_extractor::get_file_icon_data_url(actual_exe);
        items.push(TrayAppItem {
            id: format!("tray-{pid}"),
            name,
            exe_path: actual_exe.clone(),
            pid,
            hwnd: first_hwnd,
            is_minimized: is_min,
            is_background_tray: !has_visible_open,
            icon_data_url,
        });
    }

    // 2. Currently minimized top-level user apps not already included
    for w in wins {
        if !w.is_minimized || seen_pids.contains(&w.pid) {
            continue;
        }
        let Some(actual_exe) = pid_to_exe.get(&w.pid).cloned() else {
            continue;
        };
        if is_noise_exe(&actual_exe) {
            continue;
        }
        seen_pids.insert(w.pid);
        let name = if w.title.len() <= 38 {
            w.title.clone()
        } else {
            friendly_name_from_exe(&actual_exe, "")
        };
        let icon_data_url = crate::icon_extractor::get_file_icon_data_url(&actual_exe);
        items.push(TrayAppItem {
            id: format!("min-{}", w.hwnd),
            name,
            exe_path: actual_exe,
            pid: w.pid,
            hwnd: Some(w.hwnd),
            is_minimized: true,
            is_background_tray: false,
            icon_data_url,
        });
    }

    items.sort_by(|a, b| {
        let rank_a = if a.is_minimized { 0 } else if a.is_background_tray { 1 } else { 2 };
        let rank_b = if b.is_minimized { 0 } else if b.is_background_tray { 1 } else { 2 };
        rank_a
            .cmp(&rank_b)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    items.truncate(24);
    items
}

#[cfg(not(windows))]
pub fn list_tray_apps() -> Vec<TrayAppItem> {
    Vec::new()
}

#[cfg(windows)]
pub fn activate_tray_app(exe_path: String, hwnd: Option<isize>) -> Result<(), String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        IsWindow, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };

    if let Some(raw) = hwnd {
        if raw != 0 {
            let h = HWND(raw as *mut _);
            unsafe {
                if IsWindow(h).as_bool() {
                    let _ = ShowWindow(h, SW_RESTORE);
                    let _ = SetForegroundWindow(h);
                    return Ok(());
                }
            }
        }
    }
    if !exe_path.trim().is_empty() {
        crate::win32_shell::shell_open(&exe_path, &[])?;
        return Ok(());
    }
    Err("No valid window or executable path".into())
}

#[cfg(not(windows))]
pub fn activate_tray_app(_exe_path: String, _hwnd: Option<isize>) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
pub fn quit_tray_app(pid: u32, hwnd: Option<isize>) -> Result<(), String> {
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, WPARAM};
    use windows::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
    use windows::Win32::UI::WindowsAndMessaging::{IsWindow, PostMessageW, WM_CLOSE};

    if pid < 100 || pid == std::process::id() {
        return Err("Refusing to terminate protected process".into());
    }

    if let Some(raw) = hwnd {
        if raw != 0 {
            let h = HWND(raw as *mut _);
            unsafe {
                if IsWindow(h).as_bool() {
                    let _ = PostMessageW(h, WM_CLOSE, WPARAM(0), LPARAM(0));
                    return Ok(());
                }
            }
        }
    }

    unsafe {
        if let Ok(handle) = OpenProcess(PROCESS_TERMINATE, false, pid) {
            let res = TerminateProcess(handle, 0);
            let _ = CloseHandle(handle);
            if res.is_ok() {
                return Ok(());
            }
        }
    }
    Err("Could not close tray application".into())
}

#[cfg(not(windows))]
pub fn quit_tray_app(_pid: u32, _hwnd: Option<isize>) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_known_folder_guids() {
        assert_eq!(
            resolve_known_folder_path(r"{6D809377-6AF0-444B-8957-A3773F02200E}\Google\NearbyShare\nearby_share.exe"),
            r"C:\Program Files\Google\NearbyShare\nearby_share.exe"
        );
        assert_eq!(
            resolve_known_folder_path(r"{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}\Steam\steam.exe"),
            r"C:\Program Files (x86)\Steam\steam.exe"
        );
    }

    #[test]
    fn filters_system_noise_exes() {
        assert!(is_noise_exe(r"C:\Windows\explorer.exe"));
        assert!(is_noise_exe(r"C:\Users\me\AppData\Local\Programs\Yangitu\yangitu.exe"));
        assert!(is_noise_exe(r"C:\Windows\System32\rundll32.exe"));
        assert!(!is_noise_exe(r"C:\Users\me\AppData\Local\Discord\Discord.exe"));
        assert!(!is_noise_exe(r"C:\Program Files (x86)\Steam\steam.exe"));
    }
}
