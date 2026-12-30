use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};

static TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Serialize)]
pub struct RecycleBinInfo {
    pub item_count: u64,
    pub size_bytes: u64,
}

pub struct TaskbarGuard;

impl Drop for TaskbarGuard {
    fn drop(&mut self) {
        if TASKBAR_HIDDEN.load(Ordering::SeqCst) {
            restore_taskbar_emergency();
        }
    }
}

pub fn install_taskbar_panic_hook() {
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        if TASKBAR_HIDDEN.load(Ordering::SeqCst) {
            restore_taskbar_emergency();
        }
        prev(info);
    }));
}

#[cfg(windows)]
pub fn configure_overlay_window(hwnd_val: isize, no_activate: bool, desktop_level: bool) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, SetWindowLongW, SetWindowPos, GWL_EXSTYLE, HWND_BOTTOM, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOSIZE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    if hwnd_val == 0 {
        return;
    }
    let hwnd = HWND(hwnd_val as *mut _);
    unsafe {
        let mut ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
        ex |= WS_EX_TOOLWINDOW.0 as i32;
        if no_activate {
            ex |= WS_EX_NOACTIVATE.0 as i32;
        }
        SetWindowLongW(hwnd, GWL_EXSTYLE, ex);

        if desktop_level {
            let _ = SetWindowPos(
                hwnd,
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }
}

#[cfg(not(windows))]
pub fn configure_overlay_window(_hwnd_val: isize, _no_activate: bool, _desktop_level: bool) {}

#[cfg(windows)]
pub fn apply_dwm_rounded_corners(hwnd_val: isize) {
    use std::ffi::c_void;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    };

    if hwnd_val == 0 {
        return;
    }
    let hwnd = HWND(hwnd_val as *mut _);
    let pref = DWMWCP_ROUND;
    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &pref as *const _ as *const c_void,
            std::mem::size_of_val(&pref) as u32,
        );
    }
}

#[cfg(not(windows))]
pub fn apply_dwm_rounded_corners(_hwnd_val: isize) {}

#[cfg(windows)]
pub fn set_taskbar_hidden(hidden: bool) -> bool {
    use windows::core::w;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowW, GetClassNameW, ShowWindow, SW_HIDE, SW_SHOW,
    };

    unsafe extern "system" fn enum_secondary(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let mut cls = [0u16; 64];
        let len = GetClassNameW(hwnd, &mut cls);
        if len > 0 {
            let name = String::from_utf16_lossy(&cls[..len as usize]);
            if name == "Shell_SecondaryTrayWnd" {
                let cmd = if lparam.0 != 0 { SW_HIDE } else { SW_SHOW };
                let _ = ShowWindow(hwnd, cmd);
            }
        }
        BOOL(1)
    }

    let cmd = if hidden { SW_HIDE } else { SW_SHOW };
    unsafe {
        if let Ok(hwnd) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !hwnd.is_invalid() {
                let _ = ShowWindow(hwnd, cmd);
            }
        }
        let _ = EnumWindows(Some(enum_secondary), LPARAM(if hidden { 1 } else { 0 }));
    }
    TASKBAR_HIDDEN.store(hidden, Ordering::SeqCst);
    hidden
}

#[cfg(windows)]
pub fn enforce_taskbar_hidden_if_needed(should_hide: bool) {
    use windows::core::w;
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, IsWindowVisible};

    if !should_hide {
        return;
    }
    unsafe {
        if let Ok(hwnd) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !hwnd.is_invalid() && IsWindowVisible(hwnd).as_bool() {
                let _ = set_taskbar_hidden(true);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn enforce_taskbar_hidden_if_needed(_should_hide: bool) {}

#[cfg(not(windows))]
pub fn set_taskbar_hidden(hidden: bool) -> bool {
    TASKBAR_HIDDEN.store(hidden, Ordering::SeqCst);
    hidden
}

pub fn restore_taskbar_emergency() {
    let _ = set_taskbar_hidden(false);
}

#[cfg(windows)]
pub fn get_recycle_bin_info() -> RecycleBinInfo {
    use windows::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};
    let mut info = SHQUERYRBINFO {
        cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
        i64Size: 0,
        i64NumItems: 0,
    };
    let res = unsafe { SHQueryRecycleBinW(None, &mut info) };
    if res.is_ok() {
        RecycleBinInfo {
            item_count: info.i64NumItems.max(0) as u64,
            size_bytes: info.i64Size.max(0) as u64,
        }
    } else {
        RecycleBinInfo {
            item_count: 0,
            size_bytes: 0,
        }
    }
}

#[cfg(not(windows))]
pub fn get_recycle_bin_info() -> RecycleBinInfo {
    RecycleBinInfo {
        item_count: 0,
        size_bytes: 0,
    }
}

#[cfg(windows)]
pub fn empty_recycle_bin() -> Result<(), String> {
    use windows::Win32::UI::Shell::{
        SHEmptyRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND,
    };
    let flags = SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND;
    unsafe {
        SHEmptyRecycleBinW(None, None, flags)
            .map_err(|e| format!("empty recycle bin failed: {e}"))
    }
}

#[cfg(not(windows))]
pub fn empty_recycle_bin() -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
pub fn shell_open(target: &str, args: &[String]) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let op: Vec<u16> = OsStr::new("open").encode_wide().chain(Some(0)).collect();
    let file: Vec<u16> = OsStr::new(target).encode_wide().chain(Some(0)).collect();
    let param_str = args
        .iter()
        .map(|a| {
            if a.contains(' ') {
                format!("\"{}\"", a)
            } else {
                a.clone()
            }
        })
        .collect::<Vec<_>>()
        .join(" ");
    let params: Vec<u16> = OsStr::new(&param_str)
        .encode_wide()
        .chain(Some(0))
        .collect();

    let params_ptr = if param_str.is_empty() {
        PCWSTR::null()
    } else {
        PCWSTR(params.as_ptr())
    };

    let res = unsafe {
        ShellExecuteW(
            None,
            PCWSTR(op.as_ptr()),
            PCWSTR(file.as_ptr()),
            params_ptr,
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };

    if res.0 as isize <= 32 {
        Err(format!("ShellExecuteW failed with code {}", res.0 as isize))
    } else {
        Ok(())
    }
}

#[cfg(not(windows))]
pub fn shell_open(_target: &str, _args: &[String]) -> Result<(), String> {
    Ok(())
}

pub fn system_power_action(action: &str) -> Result<(), String> {
    match action {
        "lock" => {
            #[cfg(windows)]
            unsafe {
                let _ = windows::Win32::System::Power::GetSystemPowerStatus(&mut Default::default());
                // Use LockWorkStation via rundll32 for minimal feature footprint
                let _ = std::process::Command::new("rundll32.exe")
                    .args(["user32.dll,LockWorkStation"])
                    .spawn();
            }
            Ok(())
        }
        "sleep" => {
            #[cfg(windows)]
            {
                let _ = std::process::Command::new("rundll32.exe")
                    .args(["powrprof.dll,SetSuspendState", "0,1,0"])
                    .spawn();
            }
            Ok(())
        }
        "restart" => {
            #[cfg(windows)]
            {
                let _ = std::process::Command::new("shutdown.exe")
                    .args(["/r", "/t", "3"])
                    .spawn();
            }
            Ok(())
        }
        "shutdown" => {
            #[cfg(windows)]
            {
                let _ = std::process::Command::new("shutdown.exe")
                    .args(["/s", "/t", "3"])
                    .spawn();
            }
            Ok(())
        }
        "open_explorer" => shell_open(r"C:\Windows\explorer.exe", &[]),
        "open_recycle_bin" => shell_open("shell:RecycleBinFolder", &[]),
        "open_task_manager" => shell_open("taskmgr.exe", &[]),
        "open_win_settings" => shell_open("ms-settings:", &[]),
        _ => Err(format!("Unknown system action: {action}")),
    }
}

#[cfg(windows)]
pub fn is_foreground_fullscreen_or_maximized_near_bottom() -> bool {
    use windows::Win32::Foundation::RECT;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetSystemMetrics, GetWindowRect, IsZoomed, SM_CXSCREEN, SM_CYSCREEN,
    };

    unsafe {
        let fg = GetForegroundWindow();
        if fg.is_invalid() {
            return false;
        }
        let mut rect = RECT::default();
        if GetWindowRect(fg, &mut rect).is_err() {
            return false;
        }
        let sw = GetSystemMetrics(SM_CXSCREEN);
        let sh = GetSystemMetrics(SM_CYSCREEN);
        if sw <= 0 || sh <= 0 {
            return false;
        }
        // Ignore desktop/shell window
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width < 200 || height < 200 {
            return false;
        }
        // Skip full desktop wallpaper window check using class name
        let mut cls = [0u16; 64];
        let clen = windows::Win32::UI::WindowsAndMessaging::GetClassNameW(fg, &mut cls);
        if clen > 0 {
            let name = String::from_utf16_lossy(&cls[..clen as usize]);
            if name == "Progman" || name == "WorkerW" || name == "Shell_TrayWnd" {
                return false;
            }
        }
        let maximized = IsZoomed(fg).as_bool();
        let covers_screen = rect.left <= 2 && rect.top <= 2 && rect.right >= sw - 2 && rect.bottom >= sh - 2;
        maximized || covers_screen
    }
}

#[cfg(not(windows))]
pub fn is_foreground_fullscreen_or_maximized_near_bottom() -> bool {
    false
}
