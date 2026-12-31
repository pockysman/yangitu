use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};

static TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(false);
static TASKBAR_EXITING: AtomicBool = AtomicBool::new(false);
static SAVED_WORK_AREA: std::sync::Mutex<Option<(i32, i32, i32, i32)>> =
    std::sync::Mutex::new(None);
static SAVED_TASKBAR_STATE: std::sync::Mutex<Option<isize>> =
    std::sync::Mutex::new(None);

#[derive(Debug, Clone, Serialize)]
pub struct MonitorMetrics {
    pub physical_w: u32,
    pub physical_h: u32,
    pub logical_w: f64,
    pub logical_h: f64,
    pub scale_factor: f64,
    pub auto_ui_scale: f64,
    pub tier: String,
}

impl Default for MonitorMetrics {
    fn default() -> Self {
        Self {
            physical_w: 1920,
            physical_h: 1080,
            logical_w: 1536.0,
            logical_h: 864.0,
            scale_factor: 1.25,
            auto_ui_scale: 1.0,
            tier: "Standard".to_string(),
        }
    }
}

pub fn compute_auto_ui_scale(logical_w: f64, logical_h: f64) -> f64 {
    let base_diag = (1536.0_f64 * 1536.0 + 864.0 * 864.0).sqrt();
    let diag = (logical_w.max(640.0) * logical_w.max(640.0)
        + logical_h.max(480.0) * logical_h.max(480.0))
    .sqrt();
    let ratio = diag / base_diag;
    // Gentle damped curve so 1080p stays 1.0x, 1440p ~1.12-1.18x, 4K ~1.25-1.32x
    let raw = if ratio >= 1.0 {
        1.0 + (ratio - 1.0) * 0.42
    } else {
        1.0 + (ratio - 1.0) * 0.38
    };
    (raw * 100.0).round() / 100.0
}

pub fn classify_monitor_tier(physical_w: u32, physical_h: u32) -> &'static str {
    let max_dim = physical_w.max(physical_h);
    if max_dim >= 3600 {
        "4K UHD"
    } else if max_dim >= 3000 {
        "Ultrawide / QHD+"
    } else if max_dim >= 2400 {
        "QHD / 1440p"
    } else if max_dim >= 1800 {
        "Full HD"
    } else {
        "Compact"
    }
}

pub fn build_monitor_metrics(
    physical_w: u32,
    physical_h: u32,
    scale_factor: f64,
) -> MonitorMetrics {
    let sf = scale_factor.max(0.5);
    let logical_w = physical_w as f64 / sf;
    let logical_h = physical_h as f64 / sf;
    let auto_ui_scale = compute_auto_ui_scale(logical_w, logical_h).clamp(0.90, 1.32);
    MonitorMetrics {
        physical_w,
        physical_h,
        logical_w,
        logical_h,
        scale_factor: sf,
        auto_ui_scale,
        tier: classify_monitor_tier(physical_w, physical_h).to_string(),
    }
}

#[cfg(windows)]
pub fn expand_work_area_to_fullscreen() {
    use std::ffi::c_void;
    use windows::core::w;
    use windows::Win32::Foundation::{LPARAM, RECT};
    use windows::Win32::UI::Shell::{
        SHAppBarMessage, ABM_GETSTATE, ABM_SETSTATE, ABS_AUTOHIDE, APPBARDATA,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetSystemMetrics, SystemParametersInfoW, SM_CXSCREEN, SM_CYSCREEN,
        SPIF_SENDCHANGE, SPI_GETWORKAREA, SPI_SETWORKAREA,
    };

    unsafe {
        // 1. Tell Windows 11 Explorer's taskbar AppBar to enter auto-hide state so
        //    Windows releases the reserved bottom strip for ALL maximized apps!
        if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !tb.is_invalid() {
                let mut abd = APPBARDATA {
                    cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                    hWnd: tb,
                    ..Default::default()
                };
                let cur_state = SHAppBarMessage(ABM_GETSTATE, &mut abd) as isize;
                if let Ok(mut saved) = SAVED_TASKBAR_STATE.lock() {
                    if saved.is_none() {
                        *saved = Some(cur_state);
                    }
                }
                if (cur_state & ABS_AUTOHIDE as isize) == 0 {
                    abd.lParam = LPARAM(cur_state | ABS_AUTOHIDE as isize);
                    let _ = SHAppBarMessage(ABM_SETSTATE, &mut abd);
                }
            }
        }

        // 2. Also ensure system work area matches full monitor bounds
        let sw = GetSystemMetrics(SM_CXSCREEN);
        let sh = GetSystemMetrics(SM_CYSCREEN);
        if sw <= 0 || sh <= 0 {
            return;
        }
        let mut cur = RECT::default();
        if SystemParametersInfoW(
            SPI_GETWORKAREA,
            0,
            Some(&mut cur as *mut _ as *mut c_void),
            Default::default(),
        )
        .is_ok()
        {
            if let Ok(mut saved) = SAVED_WORK_AREA.lock() {
                if saved.is_none() && (cur.bottom < sh || cur.top > 0 || cur.left > 0 || cur.right < sw) {
                    *saved = Some((cur.left, cur.top, cur.right, cur.bottom));
                }
            }
            if cur.left == 0 && cur.top == 0 && cur.right == sw && cur.bottom == sh {
                return;
            }
        }
        let mut full = RECT {
            left: 0,
            top: 0,
            right: sw,
            bottom: sh,
        };
        let _ = SystemParametersInfoW(
            SPI_SETWORKAREA,
            0,
            Some(&mut full as *mut _ as *mut c_void),
            SPIF_SENDCHANGE,
        );
    }
}

#[cfg(not(windows))]
pub fn expand_work_area_to_fullscreen() {}

#[cfg(windows)]
pub fn restore_work_area() {
    use std::ffi::c_void;
    use windows::core::w;
    use windows::Win32::Foundation::{LPARAM, RECT};
    use windows::Win32::UI::Shell::{SHAppBarMessage, ABM_SETSTATE, APPBARDATA};
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetSystemMetrics, GetWindowRect, SystemParametersInfoW, SM_CXSCREEN,
        SM_CYSCREEN, SPIF_SENDCHANGE, SPI_SETWORKAREA,
    };

    unsafe {
        // 1. Restore Windows 11 taskbar AppBar state first (default 0 = always-on-top)
        let orig_state = SAVED_TASKBAR_STATE
            .lock()
            .ok()
            .and_then(|mut g| g.take())
            .unwrap_or(0);
        if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !tb.is_invalid() {
                let mut abd = APPBARDATA {
                    cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                    hWnd: tb,
                    lParam: LPARAM(orig_state),
                    ..Default::default()
                };
                let _ = SHAppBarMessage(ABM_SETSTATE, &mut abd);
            }
        }

        // 2. Restore system work area rectangle
        let sw = GetSystemMetrics(SM_CXSCREEN);
        let sh = GetSystemMetrics(SM_CYSCREEN);
        if sw <= 0 || sh <= 0 {
            return;
        }
        let saved = SAVED_WORK_AREA
            .lock()
            .ok()
            .and_then(|mut g| g.take());
        let mut target = if let Some((l, t, r, b)) = saved {
            RECT {
                left: l,
                top: t,
                right: r,
                bottom: b,
            }
        } else {
            let mut tb_h = 48;
            if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), None) {
                if !tb.is_invalid() {
                    let mut tr = RECT::default();
                    if GetWindowRect(tb, &mut tr).is_ok() {
                        let h = tr.bottom - tr.top;
                        if (24..=120).contains(&h) {
                            tb_h = h;
                        }
                    }
                }
            }
            RECT {
                left: 0,
                top: 0,
                right: sw,
                bottom: (sh - tb_h).max(200),
            }
        };
        let _ = SystemParametersInfoW(
            SPI_SETWORKAREA,
            0,
            Some(&mut target as *mut _ as *mut c_void),
            SPIF_SENDCHANGE,
        );
    }
}

#[cfg(not(windows))]
pub fn restore_work_area() {}

#[cfg(windows)]
pub fn get_windows_taskbar_autohide() -> bool {
    use windows::core::w;
    use windows::Win32::UI::Shell::{SHAppBarMessage, ABM_GETSTATE, ABS_AUTOHIDE, APPBARDATA};
    use windows::Win32::UI::WindowsAndMessaging::FindWindowW;
    unsafe {
        if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !tb.is_invalid() {
                let mut abd = APPBARDATA {
                    cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                    hWnd: tb,
                    ..Default::default()
                };
                let state = SHAppBarMessage(ABM_GETSTATE, &mut abd) as isize;
                return (state & ABS_AUTOHIDE as isize) != 0;
            }
        }
    }
    false
}

#[cfg(not(windows))]
pub fn get_windows_taskbar_autohide() -> bool {
    false
}

#[cfg(windows)]
pub fn set_windows_taskbar_autohide(enabled: bool) {
    use windows::core::w;
    use windows::Win32::Foundation::LPARAM;
    use windows::Win32::UI::Shell::{
        SHAppBarMessage, ABM_GETSTATE, ABM_SETSTATE, ABS_AUTOHIDE, APPBARDATA,
    };
    use windows::Win32::UI::WindowsAndMessaging::FindWindowW;
    unsafe {
        if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !tb.is_invalid() {
                let mut abd = APPBARDATA {
                    cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                    hWnd: tb,
                    ..Default::default()
                };
                let cur = SHAppBarMessage(ABM_GETSTATE, &mut abd) as isize;
                let next = if enabled {
                    cur | ABS_AUTOHIDE as isize
                } else {
                    cur & !(ABS_AUTOHIDE as isize)
                };
                abd.lParam = LPARAM(next);
                let _ = SHAppBarMessage(ABM_SETSTATE, &mut abd);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn set_windows_taskbar_autohide(_enabled: bool) {}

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

#[allow(dead_code)]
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
pub fn disable_dwm_window_frame(hwnd_val: isize) {
    use std::ffi::c_void;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_WINDOW_CORNER_PREFERENCE,
        DWMWCP_DONOTROUND,
    };

    if hwnd_val == 0 {
        return;
    }
    let hwnd = HWND(hwnd_val as *mut _);
    let pref = DWMWCP_DONOTROUND;
    let border_none: u32 = 0xFFFFFFFE; // DWMWA_COLOR_NONE
    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &pref as *const _ as *const c_void,
            std::mem::size_of_val(&pref) as u32,
        );
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &border_none as *const _ as *const c_void,
            std::mem::size_of_val(&border_none) as u32,
        );
    }
}

#[cfg(not(windows))]
pub fn disable_dwm_window_frame(_hwnd_val: isize) {}

#[cfg(windows)]
pub fn get_cursor_pos_phys() -> (i32, i32) {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
    let mut pt = POINT::default();
    unsafe {
        let _ = GetCursorPos(&mut pt);
    }
    (pt.x, pt.y)
}

#[cfg(not(windows))]
pub fn get_cursor_pos_phys() -> (i32, i32) {
    (0, 0)
}

#[cfg(windows)]
pub fn get_primary_screen_phys() -> (i32, i32) {
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};
    unsafe { (GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN)) }
}

#[cfg(not(windows))]
pub fn get_primary_screen_phys() -> (i32, i32) {
    (1920, 1080)
}

#[cfg(windows)]
pub fn is_window_minimized(hwnd_val: isize) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::IsIconic;
    if hwnd_val == 0 {
        return false;
    }
    unsafe { IsIconic(HWND(hwnd_val as *mut _)).as_bool() }
}

#[cfg(not(windows))]
pub fn is_window_minimized(_hwnd_val: isize) -> bool {
    false
}

#[cfg(windows)]
pub fn is_window_foreground(hwnd_val: isize) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    if hwnd_val == 0 {
        return false;
    }
    unsafe { GetForegroundWindow().0 as isize == hwnd_val }
}

#[cfg(not(windows))]
pub fn is_window_foreground(_hwnd_val: isize) -> bool {
    false
}

#[cfg(windows)]
pub fn show_window_no_activate(hwnd_val: isize) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_SHOWNOACTIVATE};
    if hwnd_val == 0 {
        return;
    }
    unsafe {
        let _ = ShowWindow(HWND(hwnd_val as *mut _), SW_SHOWNOACTIVATE);
    }
}

#[cfg(not(windows))]
pub fn show_window_no_activate(_hwnd_val: isize) {}

#[cfg(windows)]
pub fn hide_window_native(hwnd_val: isize) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE};
    if hwnd_val == 0 {
        return;
    }
    unsafe {
        let _ = ShowWindow(HWND(hwnd_val as *mut _), SW_HIDE);
    }
}

#[cfg(not(windows))]
pub fn hide_window_native(_hwnd_val: isize) {}

static VOLUME_HOOK_ACTIVE: AtomicBool = AtomicBool::new(true);
static VOLUME_HOOK_TX: std::sync::OnceLock<std::sync::mpsc::Sender<i8>> = std::sync::OnceLock::new();

pub fn set_volume_hook_active(active: bool) {
    VOLUME_HOOK_ACTIVE.store(active, Ordering::SeqCst);
}

#[cfg(windows)]
pub fn get_autostart_enabled() -> bool {
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    };
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Run"),
            0,
            KEY_READ,
            &mut hkey,
        )
        .is_err()
        {
            return false;
        }
        let mut size = 0u32;
        let exists = RegQueryValueExW(hkey, w!("Yangitu"), None, None, None, Some(&mut size)).is_ok()
            && size > 0;
        let _ = RegCloseKey(hkey);
        exists
    }
}

#[cfg(not(windows))]
pub fn get_autostart_enabled() -> bool {
    false
}

#[cfg(windows)]
pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_WRITE, REG_OPTION_NON_VOLATILE, REG_SZ,
    };
    unsafe {
        let mut hkey = HKEY::default();
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Run"),
            0,
            None,
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            None,
            &mut hkey,
            None,
        )
        .ok()
        .map_err(|e| format!("RegCreateKeyExW failed: {e}"))?;

        if enabled {
            let exe = std::env::current_exe()
                .map_err(|e| format!("current_exe failed: {e}"))?;
            let val = format!("\"{}\"", exe.to_string_lossy());
            let wide: Vec<u16> = OsStr::new(&val).encode_wide().chain(Some(0)).collect();
            let bytes = std::slice::from_raw_parts(wide.as_ptr() as *const u8, wide.len() * 2);
            let res = RegSetValueExW(hkey, w!("Yangitu"), 0, REG_SZ, Some(bytes));
            let _ = RegCloseKey(hkey);
            res.ok()
                .map_err(|e| format!("RegSetValueExW failed: {e}"))?;
            Ok(true)
        } else {
            let _ = RegDeleteValueW(hkey, w!("Yangitu"));
            let _ = RegCloseKey(hkey);
            Ok(false)
        }
    }
}

#[cfg(not(windows))]
pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
    Ok(enabled)
}

#[cfg(windows)]
pub fn start_volume_key_hook(tx: std::sync::mpsc::Sender<i8>) {
    use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage,
        KBDLLHOOKSTRUCT, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    if VOLUME_HOOK_TX.set(tx).is_err() {
        return;
    }

    unsafe extern "system" fn ll_kbd_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if code == 0 && VOLUME_HOOK_ACTIVE.load(Ordering::Relaxed) {
            let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
            let vk = kb.vkCode;
            let step: Option<i8> = match vk {
                0xAF => Some(1),  // VK_VOLUME_UP
                0xAE => Some(-1), // VK_VOLUME_DOWN
                0xAD => Some(0),  // VK_VOLUME_MUTE
                _ => None,
            };
            if let Some(delta) = step {
                let msg = wparam.0 as u32;
                if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
                    if let Some(sender) = VOLUME_HOOK_TX.get() {
                        let _ = sender.send(delta);
                    }
                    // Swallow key so Windows Explorer NEVER spawns its native volume popup
                    return LRESULT(1);
                }
                if msg == WM_KEYUP || msg == WM_SYSKEYUP {
                    return LRESULT(1);
                }
            }
        }
        CallNextHookEx(None, code, wparam, lparam)
    }

    std::thread::spawn(move || unsafe {
        let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(ll_kbd_proc), None, 0);
        if hook.is_err() {
            return;
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

#[cfg(not(windows))]
pub fn start_volume_key_hook(_tx: std::sync::mpsc::Sender<i8>) {}

static OSD_SUPPRESS_ACTIVE: AtomicBool = AtomicBool::new(true);
static OSD_HOOK_STARTED: AtomicBool = AtomicBool::new(false);
static SUPPRESSED_OSD_HWNDS: std::sync::Mutex<Vec<isize>> = std::sync::Mutex::new(Vec::new());
static FOCUS_DND_ACTIVE: AtomicBool = AtomicBool::new(false);
static INITIAL_TOAST_ENABLED: std::sync::OnceLock<u32> = std::sync::OnceLock::new();

#[cfg(windows)]
pub fn open_windows_start_menu() -> Result<(), String> {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_LWIN,
    };
    unsafe {
        let inputs = [
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_LWIN,
                        wScan: 0,
                        dwFlags: Default::default(),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_LWIN,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
        ];
        let sent = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        if sent == 0 {
            Err("SendInput VK_LWIN failed".into())
        } else {
            Ok(())
        }
    }
}

#[cfg(not(windows))]
pub fn open_windows_start_menu() -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn write_toast_enabled_reg(val: u32) -> Result<(), String> {
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_WRITE,
        REG_DWORD, REG_OPTION_NON_VOLATILE,
    };
    unsafe {
        let mut hkey = HKEY::default();
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\PushNotifications"),
            0,
            None,
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            None,
            &mut hkey,
            None,
        )
        .ok()
        .map_err(|e| format!("RegCreateKeyExW PushNotifications failed: {e}"))?;
        let bytes = val.to_le_bytes();
        let res = RegSetValueExW(hkey, w!("ToastEnabled"), 0, REG_DWORD, Some(&bytes));
        let _ = RegCloseKey(hkey);
        res.ok()
            .map_err(|e| format!("RegSetValueExW ToastEnabled failed: {e}"))?;
    }
    Ok(())
}

#[cfg(windows)]
fn read_toast_enabled_reg() -> u32 {
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    };
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\PushNotifications"),
            0,
            KEY_READ,
            &mut hkey,
        )
        .is_err()
        {
            return 1;
        }
        let mut buf = [0u8; 4];
        let mut size = 4u32;
        let ok = RegQueryValueExW(
            hkey,
            w!("ToastEnabled"),
            None,
            None,
            Some(buf.as_mut_ptr()),
            Some(&mut size),
        )
        .is_ok();
        let _ = RegCloseKey(hkey);
        if ok && size == 4 {
            u32::from_le_bytes(buf)
        } else {
            1
        }
    }
}

#[cfg(windows)]
pub fn set_focus_dnd(enabled: bool) {
    if enabled {
        let _ = INITIAL_TOAST_ENABLED.get_or_init(read_toast_enabled_reg);
        let _ = write_toast_enabled_reg(0);
        FOCUS_DND_ACTIVE.store(true, Ordering::SeqCst);
    } else if FOCUS_DND_ACTIVE.swap(false, Ordering::SeqCst) {
        let orig = *INITIAL_TOAST_ENABLED.get().unwrap_or(&1);
        let _ = write_toast_enabled_reg(orig);
    }
}

#[cfg(not(windows))]
pub fn set_focus_dnd(enabled: bool) {
    FOCUS_DND_ACTIVE.store(enabled, Ordering::SeqCst);
}

pub fn restore_focus_dnd() {
    if FOCUS_DND_ACTIVE.load(Ordering::SeqCst) {
        set_focus_dnd(false);
    }
}

pub fn is_supported_messaging_aumid(name: &str) -> bool {
    messaging_app_kind_from_aumid(name).is_some()
}

pub fn messaging_app_kind_from_aumid(name: &str) -> Option<&'static str> {
    let low = name.to_lowercase();
    if low.contains("whatsapp") {
        return Some("whatsapp");
    }
    if low.contains("discord") {
        return Some("discord");
    }
    if low.contains("telegram") {
        return Some("telegram");
    }
    if low.contains("naver.line")
        || low.contains("linecorp")
        || low.contains("jp.naver")
        || low.starts_with("line.")
        || low.ends_with(".line")
        || low == "line"
        || low.contains("\\line\\")
        || low.contains("line.exe")
    {
        return Some("line");
    }
    None
}

#[cfg(windows)]
pub fn apply_messaging_banner_suppression(
    notifs: &crate::config::NotificationsConfig,
    island_enabled: bool,
) {
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_READ, KEY_WRITE, REG_DWORD,
    };

    unsafe {
        let mut root = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings"),
            0,
            KEY_READ,
            &mut root,
        )
        .is_err()
        {
            return;
        }

        let mut subkeys: Vec<(String, &'static str)> = Vec::new();
        let mut idx = 0u32;
        loop {
            let mut name_buf = [0u16; 260];
            let mut name_len = name_buf.len() as u32;
            let res = RegEnumKeyExW(
                root,
                idx,
                PWSTR(name_buf.as_mut_ptr()),
                &mut name_len,
                None,
                PWSTR::null(),
                None,
                None,
            );
            if res.is_err() {
                break;
            }
            let name = String::from_utf16_lossy(&name_buf[..name_len as usize]);
            if let Some(kind) = messaging_app_kind_from_aumid(&name) {
                subkeys.push((name, kind));
            }
            idx += 1;
        }
        let _ = RegCloseKey(root);

        for (sk, kind) in subkeys {
            let suppress = island_enabled
                && match kind {
                    "whatsapp" => notifs.whatsapp.enabled && notifs.whatsapp.suppress_native_banner,
                    "discord" => notifs.discord.enabled && notifs.discord.suppress_native_banner,
                    "telegram" => notifs.telegram.enabled && notifs.telegram.suppress_native_banner,
                    "line" => notifs.line.enabled && notifs.line.suppress_native_banner,
                    _ => false,
                };
            let full = format!(
                r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\{sk}"
            );
            let wide: Vec<u16> = full.encode_utf16().chain(Some(0)).collect();
            let mut hk = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(wide.as_ptr()),
                0,
                KEY_WRITE,
                &mut hk,
            )
            .is_ok()
            {
                if suppress {
                    let one = 1u32.to_le_bytes();
                    let zero = 0u32.to_le_bytes();
                    let _ = RegSetValueExW(hk, w!("Enabled"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowInActionCenter"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&zero));
                } else {
                    let one = 1u32.to_le_bytes();
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&one));
                }
                let _ = RegCloseKey(hk);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn apply_messaging_banner_suppression(
    _notifs: &crate::config::NotificationsConfig,
    _island_enabled: bool,
) {
}

#[cfg(windows)]
pub fn set_whatsapp_banner_suppressed(suppress: bool) {
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_READ, KEY_WRITE, REG_DWORD,
    };

    unsafe {
        let mut root = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings"),
            0,
            KEY_READ,
            &mut root,
        )
        .is_err()
        {
            return;
        }

        let mut subkeys = Vec::new();
        let mut idx = 0u32;
        loop {
            let mut name_buf = [0u16; 260];
            let mut name_len = name_buf.len() as u32;
            let res = RegEnumKeyExW(
                root,
                idx,
                PWSTR(name_buf.as_mut_ptr()),
                &mut name_len,
                None,
                PWSTR::null(),
                None,
                None,
            );
            if res.is_err() {
                break;
            }
            let name = String::from_utf16_lossy(&name_buf[..name_len as usize]);
            if is_supported_messaging_aumid(&name) {
                subkeys.push(name);
            }
            idx += 1;
        }
        let _ = RegCloseKey(root);

        for sk in subkeys {
            let full = format!(
                r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\{sk}"
            );
            let wide: Vec<u16> = full.encode_utf16().chain(Some(0)).collect();
            let mut hk = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(wide.as_ptr()),
                0,
                KEY_WRITE,
                &mut hk,
            )
            .is_ok()
            {
                if suppress {
                    let one = 1u32.to_le_bytes();
                    let zero = 0u32.to_le_bytes();
                    let _ = RegSetValueExW(hk, w!("Enabled"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowInActionCenter"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&zero));
                } else {
                    let one = 1u32.to_le_bytes();
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&one));
                }
                let _ = RegCloseKey(hk);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn set_whatsapp_banner_suppressed(_suppress: bool) {}

#[cfg(windows)]
pub fn set_screenshot_banner_suppressed(suppress: bool) {
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_READ, KEY_WRITE, REG_DWORD,
    };

    unsafe {
        let mut root = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings"),
            0,
            KEY_READ,
            &mut root,
        )
        .is_err()
        {
            return;
        }

        let mut subkeys = Vec::new();
        let mut idx = 0u32;
        loop {
            let mut name_buf = [0u16; 260];
            let mut name_len = name_buf.len() as u32;
            let res = RegEnumKeyExW(
                root,
                idx,
                PWSTR(name_buf.as_mut_ptr()),
                &mut name_len,
                None,
                PWSTR::null(),
                None,
                None,
            );
            if res.is_err() {
                break;
            }
            let name = String::from_utf16_lossy(&name_buf[..name_len as usize]);
            let lower = name.to_lowercase();
            if lower.contains("screensketch") || lower.contains("snipping") {
                subkeys.push(name);
            }
            idx += 1;
        }
        let _ = RegCloseKey(root);

        for sk in subkeys {
            let full = format!(
                r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\{sk}"
            );
            let wide: Vec<u16> = full.encode_utf16().chain(Some(0)).collect();
            let mut hk = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(wide.as_ptr()),
                0,
                KEY_WRITE,
                &mut hk,
            )
            .is_ok()
            {
                let one = 1u32.to_le_bytes();
                let zero = 0u32.to_le_bytes();
                if suppress {
                    let _ = RegSetValueExW(hk, w!("Enabled"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowInActionCenter"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&zero));
                } else {
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&one));
                }
                let _ = RegCloseKey(hk);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn set_screenshot_banner_suppressed(_suppress: bool) {}

#[cfg(windows)]
pub fn set_power_banner_suppressed(suppress: bool) {
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegEnumKeyExW, RegOpenKeyExW, RegSetValueExW, HKEY,
        HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE,
    };

    unsafe {
        let mut subkeys = vec!["Windows.SystemToast.Power".to_string()];

        let mut root = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings"),
            0,
            KEY_READ,
            &mut root,
        )
        .is_ok()
        {
            let mut idx = 0u32;
            loop {
                let mut name_buf = [0u16; 260];
                let mut name_len = name_buf.len() as u32;
                let res = RegEnumKeyExW(
                    root,
                    idx,
                    PWSTR(name_buf.as_mut_ptr()),
                    &mut name_len,
                    None,
                    PWSTR::null(),
                    None,
                    None,
                );
                if res.is_err() {
                    break;
                }
                let name = String::from_utf16_lossy(&name_buf[..name_len as usize]);
                let lower = name.to_lowercase();
                if (lower.contains("power")
                    || lower.contains("battery")
                    || lower.contains("energysaver"))
                    && !subkeys.iter().any(|k| k.eq_ignore_ascii_case(&name))
                {
                    subkeys.push(name);
                }
                idx += 1;
            }
            let _ = RegCloseKey(root);
        }

        let one = 1u32.to_le_bytes();
        let zero = 0u32.to_le_bytes();
        for sk in subkeys {
            let full = format!(
                r"Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\{sk}"
            );
            let wide: Vec<u16> = full.encode_utf16().chain(Some(0)).collect();
            let mut hk = HKEY::default();
            if RegCreateKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(wide.as_ptr()),
                0,
                PCWSTR::null(),
                REG_OPTION_NON_VOLATILE,
                KEY_WRITE,
                None,
                &mut hk,
                None,
            )
            .is_ok()
            {
                if suppress {
                    let _ = RegSetValueExW(hk, w!("Enabled"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowInActionCenter"), 0, REG_DWORD, Some(&one));
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&zero));
                } else {
                    let _ = RegSetValueExW(hk, w!("ShowBanner"), 0, REG_DWORD, Some(&one));
                }
                let _ = RegCloseKey(hk);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn set_power_banner_suppressed(_suppress: bool) {}

#[cfg(windows)]
pub fn pick_file_dialog() -> Option<String> {
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::UI::Controls::Dialogs::{
        GetOpenFileNameW, OFN_FILEMUSTEXIST, OFN_NOCHANGEDIR, OFN_PATHMUSTEXIST, OPENFILENAMEW,
    };

    const FILTER_UTF16: &[u16] = &[
        b'A' as u16, b'l' as u16, b'l' as u16, b' ' as u16, b'F' as u16, b'i' as u16, b'l' as u16,
        b'e' as u16, b's' as u16, b' ' as u16, b'(' as u16, b'*' as u16, b'.' as u16, b'*' as u16,
        b')' as u16, 0, b'*' as u16, b'.' as u16, b'*' as u16, 0, 0,
    ];
    let mut file_buf = vec![0u16; 4096];
    let mut ofn = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        lpstrFilter: PCWSTR(FILTER_UTF16.as_ptr()),
        lpstrFile: PWSTR(file_buf.as_mut_ptr()),
        nMaxFile: file_buf.len() as u32,
        lpstrTitle: w!("Quick Share — Select File"),
        Flags: OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR,
        ..Default::default()
    };

    let ok = unsafe { GetOpenFileNameW(&mut ofn).as_bool() };
    if !ok {
        return None;
    }
    let nul = file_buf.iter().position(|&c| c == 0).unwrap_or(file_buf.len());
    let path = String::from_utf16_lossy(&file_buf[..nul]);
    if path.trim().is_empty() {
        None
    } else {
        Some(path)
    }
}

#[cfg(not(windows))]
pub fn pick_file_dialog() -> Option<String> {
    None
}

pub fn set_osd_suppress_active(active: bool) {
    OSD_SUPPRESS_ACTIVE.store(active, Ordering::SeqCst);
    if active {
        suppress_native_volume_brightness_osd();
    } else {
        restore_native_osd_windows();
    }
}

#[cfg(windows)]
pub fn restore_native_osd_windows() {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{SetWindowRgn, HRGN};
    use windows::Win32::UI::WindowsAndMessaging::IsWindow;

    let hwnds: Vec<isize> = {
        let mut guard = SUPPRESSED_OSD_HWNDS
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        guard.drain(..).collect()
    };
    unsafe {
        for raw in hwnds {
            let hwnd = HWND(raw as *mut _);
            if IsWindow(hwnd).as_bool() {
                let _ = SetWindowRgn(hwnd, HRGN::default(), true);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn restore_native_osd_windows() {}

#[cfg(windows)]
unsafe fn is_native_osd_hwnd(hwnd: windows::Win32::Foundation::HWND) -> bool {
    use windows::core::w;
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowExW, GetClassNameW, GetSystemMetrics, GetWindowRect, GetWindowTextW,
        SM_CXSCREEN, SM_CYSCREEN,
    };

    if hwnd.is_invalid() {
        return false;
    }
    let mut cls_buf = [0u16; 96];
    let clen = GetClassNameW(hwnd, &mut cls_buf);
    if clen <= 0 {
        return false;
    }
    let cls = String::from_utf16_lossy(&cls_buf[..clen as usize]);

    if cls == "XamlExplorerHostIslandWindow" {
        let mut title_buf = [0u16; 128];
        let tlen = GetWindowTextW(hwnd, &mut title_buf);
        let title = if tlen > 0 {
            String::from_utf16_lossy(&title_buf[..tlen as usize])
        } else {
            String::new()
        };
        // NEVER hide Alt+Tab Task Switching or Taskbar extended flyout
        if title == "Task Switching" || title == "TaskbarExtendedUIFlyout" {
            return false;
        }
        if title.contains("HardwareConfirmator")
            || title.contains("Volume Control")
            || title.contains("Brightness")
        {
            return true;
        }
        if title.is_empty() {
            let raw = hwnd.0 as isize;
            if let Ok(guard) = SUPPRESSED_OSD_HWNDS.lock() {
                if guard.contains(&raw) {
                    return true;
                }
            }
            let sw = GetSystemMetrics(SM_CXSCREEN);
            let sh = GetSystemMetrics(SM_CYSCREEN);
            let mut rect = RECT::default();
            if GetWindowRect(hwnd, &mut rect).is_ok() {
                let w = rect.right - rect.left;
                let h = rect.bottom - rect.top;
                let cx = rect.left + w / 2;
                let is_small_flyout = (140..=520).contains(&w) && (36..=150).contains(&h);
                let is_bottom_center = (cx - sw / 2).abs() <= 200 && rect.top > (sh * 58) / 100;
                return is_small_flyout && is_bottom_center;
            }
        }
        return false;
    }

    if cls == "NativeHWNDHost" {
        if let Ok(child) = FindWindowExW(hwnd, HWND::default(), w!("DirectUIHWND"), None) {
            return !child.is_invalid();
        }
    }

    false
}

#[cfg(windows)]
unsafe fn suppress_osd_hwnd(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Graphics::Gdi::{CreateRectRgn, SetWindowRgn};
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, HWND_BOTTOM, SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOSIZE, SW_HIDE,
    };

    if hwnd.is_invalid() {
        return;
    }
    let _ = ShowWindow(hwnd, SW_HIDE);
    let _ = SetWindowPos(
        hwnd,
        HWND_BOTTOM,
        -32000,
        -32000,
        0,
        0,
        SWP_NOSIZE | SWP_NOACTIVATE | SWP_HIDEWINDOW,
    );
    let rgn = CreateRectRgn(0, 0, 0, 0);
    if !rgn.is_invalid() {
        let _ = SetWindowRgn(hwnd, rgn, true);
    }

    let raw = hwnd.0 as isize;
    if let Ok(mut guard) = SUPPRESSED_OSD_HWNDS.lock() {
        if !guard.contains(&raw) {
            guard.push(raw);
        }
    }
}

#[cfg(windows)]
pub fn start_osd_win_event_hook() {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::Accessibility::{SetWinEventHook, HWINEVENTHOOK};
    use windows::Win32::UI::WindowsAndMessaging::{
        DispatchMessageW, GetMessageW, TranslateMessage, MSG,
    };

    const EVENT_OBJECT_SHOW: u32 = 0x8002;
    const EVENT_OBJECT_LOCATIONCHANGE: u32 = 0x800B;
    const WINEVENT_OUTOFCONTEXT: u32 = 0x0000;
    const WINEVENT_SKIPOWNPROCESS: u32 = 0x0002;

    if OSD_HOOK_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }

    unsafe extern "system" fn win_event_proc(
        _hook: HWINEVENTHOOK,
        _event: u32,
        hwnd: HWND,
        id_object: i32,
        _id_child: i32,
        _thread: u32,
        _time: u32,
    ) {
        if id_object != 0 || hwnd.is_invalid() {
            return;
        }
        if TASKBAR_HIDDEN.load(Ordering::Relaxed) && is_taskbar_hwnd(hwnd) {
            hide_single_taskbar_hwnd(hwnd);
            return;
        }
        if OSD_SUPPRESS_ACTIVE.load(Ordering::Relaxed) && is_native_osd_hwnd(hwnd) {
            suppress_osd_hwnd(hwnd);
        }
    }

    std::thread::spawn(move || unsafe {
        let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
        let _h_show = SetWinEventHook(
            EVENT_OBJECT_SHOW,
            EVENT_OBJECT_SHOW,
            None,
            Some(win_event_proc),
            0,
            0,
            flags,
        );
        let _h_loc = SetWinEventHook(
            EVENT_OBJECT_LOCATIONCHANGE,
            EVENT_OBJECT_LOCATIONCHANGE,
            None,
            Some(win_event_proc),
            0,
            0,
            flags,
        );
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

#[cfg(not(windows))]
pub fn start_osd_win_event_hook() {}

#[cfg(windows)]
pub fn suppress_native_volume_brightness_osd() {
    use windows::core::w;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::FindWindowExW;

    unsafe {
        // Scan EVEN hidden XamlExplorerHostIslandWindow so SetWindowRgn(0x0) + offscreen
        // move apply preventatively before any volume/brightness key is pressed!
        let mut cur = HWND::default();
        loop {
            let Ok(next) = FindWindowExW(
                HWND::default(),
                cur,
                w!("XamlExplorerHostIslandWindow"),
                None,
            ) else {
                break;
            };
            if next.is_invalid() {
                break;
            }
            cur = next;
            if is_native_osd_hwnd(cur) {
                suppress_osd_hwnd(cur);
            }
        }

        // Legacy Windows 10/11 fallback: NativeHWNDHost containing DirectUIHWND
        let mut nh = HWND::default();
        loop {
            let Ok(next) = FindWindowExW(HWND::default(), nh, w!("NativeHWNDHost"), None) else {
                break;
            };
            if next.is_invalid() {
                break;
            }
            nh = next;
            if is_native_osd_hwnd(nh) {
                suppress_osd_hwnd(nh);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn suppress_native_volume_brightness_osd() {}

#[cfg(windows)]
pub fn trim_process_memory() {
    use windows::Win32::System::ProcessStatus::K32EmptyWorkingSet;
    use windows::Win32::System::Threading::GetCurrentProcess;
    unsafe {
        let _ = K32EmptyWorkingSet(GetCurrentProcess());
    }
}

#[cfg(not(windows))]
pub fn trim_process_memory() {}

#[cfg(windows)]
pub fn trim_process_tree_memory() {
    use std::collections::{HashMap, HashSet, VecDeque};
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::ProcessStatus::K32EmptyWorkingSet;
    use windows::Win32::System::Threading::{
        GetCurrentProcessId, OpenProcess, PROCESS_QUERY_INFORMATION, PROCESS_SET_QUOTA,
    };

    trim_process_memory();

    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return;
        };
        if snap.is_invalid() {
            return;
        }
        let mut children: HashMap<u32, Vec<u32>> = HashMap::new();
        let mut pe = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snap, &mut pe).is_ok() {
            loop {
                children
                    .entry(pe.th32ParentProcessID)
                    .or_default()
                    .push(pe.th32ProcessID);
                if Process32NextW(snap, &mut pe).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);

        let root_pid = GetCurrentProcessId();
        let mut q = VecDeque::new();
        let mut visited = HashSet::new();
        q.push_back(root_pid);
        visited.insert(root_pid);
        while let Some(pid) = q.pop_front() {
            if let Some(list) = children.get(&pid) {
                for &child in list {
                    if visited.insert(child) {
                        q.push_back(child);
                        if let Ok(h) =
                            OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_INFORMATION, false, child)
                        {
                            let _ = K32EmptyWorkingSet(h);
                            let _ = CloseHandle(h);
                        }
                    }
                }
            }
        }
    }
}

#[cfg(not(windows))]
pub fn trim_process_tree_memory() {}

#[cfg(windows)]
pub fn enable_native_minimize_animation() {
    use std::ffi::c_void;
    use windows::Win32::UI::WindowsAndMessaging::{
        SystemParametersInfoW, ANIMATIONINFO, SPIF_SENDCHANGE, SPI_SETANIMATION,
        SPI_SETCLIENTAREAANIMATION,
    };
    let mut ai = ANIMATIONINFO {
        cbSize: std::mem::size_of::<ANIMATIONINFO>() as u32,
        iMinAnimate: 1,
    };
    unsafe {
        let _ = SystemParametersInfoW(
            SPI_SETANIMATION,
            ai.cbSize,
            Some(&mut ai as *mut _ as *mut c_void),
            SPIF_SENDCHANGE,
        );
        let enable: i32 = 1;
        let _ = SystemParametersInfoW(
            SPI_SETCLIENTAREAANIMATION,
            0,
            Some(enable as usize as *mut c_void),
            SPIF_SENDCHANGE,
        );
    }
}

#[cfg(windows)]
pub fn animate_close_window(hwnd_val: isize, style: &str) {
    use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, RECT, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, GetWindowRect, IsIconic, IsWindow, IsWindowVisible, IsZoomed,
        PostMessageW, SetLayeredWindowAttributes, SetWindowLongW, SetWindowPos, GWL_EXSTYLE,
        LWA_ALPHA, SWP_NOACTIVATE, SWP_NOZORDER, WM_CLOSE, WS_EX_LAYERED,
    };

    if hwnd_val == 0 {
        return;
    }
    let is_slide = style.eq_ignore_ascii_case("slide");

    std::thread::spawn(move || unsafe {
        let hwnd = HWND(hwnd_val as *mut _);
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
            return;
        }

        let orig_ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
        let was_layered = (orig_ex & WS_EX_LAYERED.0 as i32) != 0;
        if !was_layered {
            SetWindowLongW(hwnd, GWL_EXSTYLE, orig_ex | WS_EX_LAYERED.0 as i32);
        }

        let mut rect = RECT::default();
        let has_rect = GetWindowRect(hwnd, &mut rect).is_ok();
        let is_zoomed = IsZoomed(hwnd).as_bool();
        let orig_w = (rect.right - rect.left).max(1);
        let orig_h = (rect.bottom - rect.top).max(1);
        let center_x = rect.left as f64 + orig_w as f64 / 2.0;
        let center_y = rect.top as f64 + orig_h as f64 / 2.0;

        let steps = if is_slide { 9 } else { 10 };
        for i in 1..=steps {
            let t = i as f64 / steps as f64;
            let e = t * t;
            let alpha = ((1.0 - e) * 255.0).round().clamp(0.0, 255.0) as u8;
            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA);

            if has_rect && !is_zoomed && orig_w >= 120 && orig_h >= 80 {
                if is_slide {
                    let cy = (rect.top as f64 + 52.0 * e).round() as i32;
                    let _ = SetWindowPos(
                        hwnd,
                        HWND::default(),
                        rect.left,
                        cy,
                        orig_w,
                        orig_h,
                        SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                } else {
                    // Genie funnel pinch toward bottom center
                    let sx = 1.0 - 0.16 * (t * t * t);
                    let sy = 1.0 - 0.08 * e;
                    let cw = (orig_w as f64 * sx).round() as i32;
                    let ch = (orig_h as f64 * sy).round() as i32;
                    let cx = (center_x - cw as f64 / 2.0).round() as i32;
                    let cy = (center_y - ch as f64 / 2.0 + 18.0 * e).round() as i32;
                    let _ = SetWindowPos(
                        hwnd,
                        HWND::default(),
                        cx,
                        cy,
                        cw,
                        ch,
                        SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                }
            }
            std::thread::sleep(std::time::Duration::from_millis(13));
        }

        let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));

        // If user canceled close (e.g. Save dialog), restore window cleanly
        std::thread::sleep(std::time::Duration::from_millis(200));
        if IsWindow(hwnd).as_bool() {
            if has_rect && !is_zoomed {
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    rect.left,
                    rect.top,
                    orig_w,
                    orig_h,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
            if !was_layered {
                SetWindowLongW(hwnd, GWL_EXSTYLE, orig_ex);
            }
        }
    });
}

#[cfg(not(windows))]
pub fn animate_close_window(_hwnd_val: isize, _style: &str) {}

#[cfg(not(windows))]
pub fn enable_native_minimize_animation() {}

#[cfg(windows)]
pub fn animate_minimize_window(hwnd_val: isize, target_x: i32, target_y: i32, style: &str) {
    use windows::Win32::Foundation::{COLORREF, HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, GetWindowPlacement, GetWindowRect, IsZoomed, SetLayeredWindowAttributes,
        SetWindowLongW, SetWindowPlacement, SetWindowPos, ShowWindow, GWL_EXSTYLE, LWA_ALPHA,
        SWP_NOACTIVATE, SWP_NOZORDER, SW_MINIMIZE, SW_SHOWMINIMIZED, WINDOWPLACEMENT,
        WS_EX_LAYERED,
    };

    if hwnd_val == 0 {
        return;
    }
    let is_slide = style.eq_ignore_ascii_case("slide");

    std::thread::spawn(move || unsafe {
        let hwnd = HWND(hwnd_val as *mut _);
        if IsZoomed(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_MINIMIZE);
            return;
        }

        let mut wp = WINDOWPLACEMENT {
            length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
            ..Default::default()
        };
        let has_wp = GetWindowPlacement(hwnd, &mut wp).is_ok();
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect).is_err() {
            let _ = ShowWindow(hwnd, SW_MINIMIZE);
            return;
        }

        let orig_w = (rect.right - rect.left).max(1);
        let orig_h = (rect.bottom - rect.top).max(1);
        if orig_w < 100 || orig_h < 80 {
            let _ = ShowWindow(hwnd, SW_MINIMIZE);
            return;
        }

        let orig_ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
        let was_layered = (orig_ex & WS_EX_LAYERED.0 as i32) != 0;
        if !was_layered {
            SetWindowLongW(hwnd, GWL_EXSTYLE, orig_ex | WS_EX_LAYERED.0 as i32);
        }

        let steps = if is_slide { 10 } else { 12 };
        let end_w = if is_slide {
            orig_w as f64 * 0.94
        } else {
            110.0f64.min(orig_w as f64 * 0.22)
        };
        let end_h = if is_slide {
            orig_h as f64 * 0.94
        } else {
            32.0f64.min(orig_h as f64 * 0.2)
        };
        let start_cx = rect.left as f64 + orig_w as f64 / 2.0;

        for i in 1..=steps {
            let t = i as f64 / steps as f64;
            if is_slide {
                let e = t * t * t;
                let cw = orig_w as f64 + (end_w - orig_w as f64) * e;
                let ch = orig_h as f64 + (end_h - orig_h as f64) * e;
                let cx = start_cx - cw / 2.0;
                let cy = rect.top as f64 + ((target_y as f64 - rect.top as f64) * 0.72) * e;
                let alpha = ((1.0 - t * t) * 255.0).round().clamp(20.0, 255.0) as u8;
                let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA);
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    cx.round() as i32,
                    cy.round() as i32,
                    cw.round() as i32,
                    ch.round() as i32,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            } else {
                // Distinct macOS Genie funnel: width pinches faster than height along Bezier curve
                let ew = t.powf(2.2);
                let eh = t.powf(1.55);
                let ey = t * t * t;
                let cw = (orig_w as f64 + (end_w - orig_w as f64) * ew).max(68.0);
                let ch = (orig_h as f64 + (end_h - orig_h as f64) * eh).max(28.0);
                let bezier_cx = start_cx + (target_x as f64 - start_cx) * (2.0 * t * (1.0 - t) * 0.45 + ey * 0.9);
                let cx = bezier_cx - cw / 2.0;
                let cy = rect.top as f64 + (target_y as f64 - ch - rect.top as f64) * ey;
                if t > 0.65 {
                    let ft = (t - 0.65) / 0.35;
                    let alpha = ((1.0 - ft) * 255.0).round().clamp(25.0, 255.0) as u8;
                    let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA);
                }
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    cx.round() as i32,
                    cy.round() as i32,
                    cw.round() as i32,
                    ch.round() as i32,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
            std::thread::sleep(std::time::Duration::from_millis(12));
        }

        let _ = ShowWindow(hwnd, SW_MINIMIZE);
        let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
        if !was_layered {
            SetWindowLongW(hwnd, GWL_EXSTYLE, orig_ex);
        }
        if has_wp {
            wp.showCmd = SW_SHOWMINIMIZED.0 as u32;
            let _ = SetWindowPlacement(hwnd, &wp);
        }
    });
}

#[cfg(not(windows))]
pub fn animate_minimize_window(_hwnd_val: isize, _target_x: i32, _target_y: i32, _style: &str) {}

#[cfg(windows)]
pub fn animate_restore_window(hwnd_val: isize, source_x: i32, source_y: i32, style: &str) {
    use windows::Win32::Foundation::{COLORREF, HWND};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, GetWindowPlacement, SetForegroundWindow, SetLayeredWindowAttributes,
        SetWindowLongW, SetWindowPlacement, SetWindowPos, ShowWindow, GWL_EXSTYLE, LWA_ALPHA,
        SWP_NOACTIVATE, SWP_NOZORDER, SW_RESTORE, SW_SHOWNOACTIVATE, WINDOWPLACEMENT,
        WPF_RESTORETOMAXIMIZED, WS_EX_LAYERED,
    };

    if hwnd_val == 0 {
        return;
    }
    let is_slide = style.eq_ignore_ascii_case("slide");

    std::thread::spawn(move || unsafe {
        let hwnd = HWND(hwnd_val as *mut _);
        let mut wp = WINDOWPLACEMENT {
            length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
            ..Default::default()
        };
        if GetWindowPlacement(hwnd, &mut wp).is_err() || (wp.flags & WPF_RESTORETOMAXIMIZED).0 != 0 {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let _ = SetForegroundWindow(hwnd);
            return;
        }

        let dst = wp.rcNormalPosition;
        let orig_w = (dst.right - dst.left).max(120);
        let orig_h = (dst.bottom - dst.top).max(80);
        let orig_cx = dst.left as f64 + orig_w as f64 / 2.0;

        let orig_ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
        let was_layered = (orig_ex & WS_EX_LAYERED.0 as i32) != 0;
        if !was_layered {
            SetWindowLongW(hwnd, GWL_EXSTYLE, orig_ex | WS_EX_LAYERED.0 as i32);
        }

        let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        let steps = if is_slide { 10 } else { 11 };
        for i in 1..=steps {
            let t = i as f64 / steps as f64;
            let inv = 1.0 - t;
            if is_slide {
                let e = 1.0 - inv * inv * inv;
                let s = 0.94 + 0.06 * e;
                let cw = orig_w as f64 * s;
                let ch = orig_h as f64 * s;
                let cx = orig_cx - cw / 2.0;
                let cy = dst.top as f64 + 140.0 * (1.0 - e);
                let alpha = (e * 255.0).round().clamp(30.0, 255.0) as u8;
                let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA);
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    cx.round() as i32,
                    cy.round() as i32,
                    cw.round() as i32,
                    ch.round() as i32,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            } else {
                let ew = 1.0 - inv.powf(2.4);
                let eh = 1.0 - inv.powf(1.8);
                let ey = 1.0 - inv * inv * inv;
                let start_w = 110.0f64.min(orig_w as f64 * 0.22);
                let start_h = 32.0f64.min(orig_h as f64 * 0.2);
                let cw = start_w + (orig_w as f64 - start_w) * ew;
                let ch = start_h + (orig_h as f64 - start_h) * eh;
                let cur_cx = source_x as f64 + (orig_cx - source_x as f64) * ey;
                let cx = cur_cx - cw / 2.0;
                let cy = (source_y as f64 - ch) + (dst.top as f64 - (source_y as f64 - ch)) * ey;
                let alpha = ((0.25 + 0.75 * t).min(1.0) * 255.0).round() as u8;
                let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA);
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    cx.round() as i32,
                    cy.round() as i32,
                    cw.round() as i32,
                    ch.round() as i32,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
            std::thread::sleep(std::time::Duration::from_millis(12));
        }

        let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
        if !was_layered {
            SetWindowLongW(hwnd, GWL_EXSTYLE, orig_ex);
        }
        let _ = SetWindowPlacement(hwnd, &wp);
        let _ = ShowWindow(hwnd, SW_RESTORE);
        let _ = SetForegroundWindow(hwnd);
    });
}

#[cfg(not(windows))]
pub fn animate_restore_window(_hwnd_val: isize, _source_x: i32, _source_y: i32, _style: &str) {}

#[cfg(windows)]
unsafe fn is_taskbar_hwnd(hwnd: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::GetClassNameW;
    let mut cls = [0u16; 64];
    let len = GetClassNameW(hwnd, &mut cls);
    if len <= 0 {
        return false;
    }
    let name = String::from_utf16_lossy(&cls[..len as usize]);
    name == "Shell_TrayWnd" || name == "Shell_SecondaryTrayWnd"
}

#[cfg(windows)]
unsafe fn hide_single_taskbar_hwnd(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Graphics::Gdi::{CreateRectRgn, SetWindowRgn};
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, HWND_BOTTOM, SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOMOVE,
        SWP_NOSIZE, SW_HIDE,
    };
    if hwnd.is_invalid() {
        return;
    }
    let _ = ShowWindow(hwnd, SW_HIDE);
    let _ = SetWindowPos(
        hwnd,
        HWND_BOTTOM,
        0,
        0,
        0,
        0,
        SWP_HIDEWINDOW | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE,
    );
    let rgn = CreateRectRgn(0, 0, 0, 0);
    if !rgn.is_invalid() {
        let _ = SetWindowRgn(hwnd, rgn, true);
    }
}

#[cfg(windows)]
unsafe fn restore_single_taskbar_hwnd(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Graphics::Gdi::{SetWindowRgn, HRGN};
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
        SWP_SHOWWINDOW, SW_SHOW,
    };
    if hwnd.is_invalid() {
        return;
    }
    let _ = SetWindowRgn(hwnd, HRGN(std::ptr::null_mut()), true);
    let _ = ShowWindow(hwnd, SW_SHOW);
    let _ = SetWindowPos(
        hwnd,
        HWND_TOPMOST,
        0,
        0,
        0,
        0,
        SWP_SHOWWINDOW | SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
    );
}

#[cfg(windows)]
pub fn set_taskbar_hidden(hidden: bool) -> bool {
    if hidden && TASKBAR_EXITING.load(Ordering::SeqCst) {
        return false;
    }
    use windows::core::w;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, FindWindowW, GetClassNameW};

    unsafe extern "system" fn enum_secondary(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let mut cls = [0u16; 64];
        let len = GetClassNameW(hwnd, &mut cls);
        if len > 0 {
            let name = String::from_utf16_lossy(&cls[..len as usize]);
            if name == "Shell_SecondaryTrayWnd" {
                if lparam.0 != 0 {
                    hide_single_taskbar_hwnd(hwnd);
                } else {
                    restore_single_taskbar_hwnd(hwnd);
                }
            }
        }
        BOOL(1)
    }

    TASKBAR_HIDDEN.store(hidden, Ordering::SeqCst);
    unsafe {
        if let Ok(hwnd) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !hwnd.is_invalid() {
                if hidden {
                    hide_single_taskbar_hwnd(hwnd);
                } else {
                    restore_single_taskbar_hwnd(hwnd);
                }
            }
        }
        let _ = EnumWindows(Some(enum_secondary), LPARAM(if hidden { 1 } else { 0 }));
    }
    if hidden {
        expand_work_area_to_fullscreen();
    } else {
        restore_work_area();
    }
    hidden
}

#[cfg(windows)]
pub fn enforce_taskbar_hidden_if_needed(should_hide: bool) {
    use windows::core::w;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowW, GetClassNameW, IsWindowVisible,
    };

    if !should_hide || TASKBAR_EXITING.load(Ordering::SeqCst) {
        return;
    }
    TASKBAR_HIDDEN.store(true, Ordering::SeqCst);

    unsafe extern "system" fn enum_sec_hide(hwnd: HWND, _lparam: LPARAM) -> BOOL {
        let mut cls = [0u16; 64];
        let len = GetClassNameW(hwnd, &mut cls);
        if len > 0 {
            let name = String::from_utf16_lossy(&cls[..len as usize]);
            if name == "Shell_SecondaryTrayWnd" && IsWindowVisible(hwnd).as_bool() {
                hide_single_taskbar_hwnd(hwnd);
            }
        }
        BOOL(1)
    }

    unsafe {
        if let Ok(hwnd) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !hwnd.is_invalid() && IsWindowVisible(hwnd).as_bool() {
                hide_single_taskbar_hwnd(hwnd);
            }
        }
        let _ = EnumWindows(Some(enum_sec_hide), LPARAM(0));
    }
    expand_work_area_to_fullscreen();
}

#[cfg(not(windows))]
pub fn enforce_taskbar_hidden_if_needed(_should_hide: bool) {}

#[cfg(not(windows))]
pub fn set_taskbar_hidden(hidden: bool) -> bool {
    TASKBAR_HIDDEN.store(hidden, Ordering::SeqCst);
    hidden
}

pub fn restore_taskbar_emergency() {
    if let Ok(mut g) = SAVED_TASKBAR_STATE.lock() {
        *g = None;
    }
    set_windows_taskbar_autohide(false);
    let _ = set_taskbar_hidden(false);
    restore_work_area();
    restore_native_osd_windows();
    restore_focus_dnd();
    set_whatsapp_banner_suppressed(false);
    set_screenshot_banner_suppressed(false);
    set_power_banner_suppressed(false);
}

pub fn restore_taskbar_on_quit() {
    TASKBAR_EXITING.store(true, Ordering::SeqCst);
    restore_taskbar_emergency();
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
        "open-power-settings" => shell_open("ms-settings:powersleep", &[]),
        "open-datetime-settings" => shell_open("ms-settings:dateandtime", &[]),
        "open-wifi-settings" => shell_open("ms-settings:network-wifi", &[]),
        _ => Err(format!("Unknown system action: {action}")),
    }
}

#[cfg(windows)]
unsafe fn resolve_effective_foreground_hwnd() -> Option<windows::Win32::Foundation::HWND> {
    use std::ffi::c_void;
    use windows::Win32::Foundation::RECT;
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowRect,
        GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindowVisible, GWL_EXSTYLE,
        GW_HWNDNEXT, WS_EX_TOOLWINDOW,
    };

    let fg = GetForegroundWindow();
    if fg.is_invalid() {
        return None;
    }
    let mut pid = 0u32;
    GetWindowThreadProcessId(fg, Some(&mut pid));
    if pid == 0 {
        return None;
    }
    if pid != std::process::id() {
        if !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
            return None;
        }
        return Some(fg);
    }

    // Foreground is a Yangitu window: handle Settings smartly so maximized/fullscreen apps underneath
    // still hide Dock & Status Pills when Settings is open as a floating window!
    let mut tbuf = [0u16; 96];
    let tlen = GetWindowTextW(fg, &mut tbuf);
    if tlen > 0 {
        let title = String::from_utf16_lossy(&tbuf[..tlen as usize]);
        if title == "Yangitu Settings" {
            if windows::Win32::UI::WindowsAndMessaging::IsZoomed(fg).as_bool() {
                return Some(fg);
            }
            // Fall through to Z-order scan of the real app directly underneath
        } else if matches!(title.as_str(), "Yangitu Spotlight" | "Yangitu System Tray") {
            return None;
        }
    }

    // Clicked Dynamic Island / Dock / Status Pills: inspect the real app directly underneath in Z-order
    let mut cur = fg;
    for _ in 0..64 {
        let Ok(next) = GetWindow(cur, GW_HWNDNEXT) else {
            break;
        };
        if next.is_invalid() {
            break;
        }
        cur = next;

        if !IsWindowVisible(cur).as_bool() || IsIconic(cur).as_bool() {
            continue;
        }
        let mut cpid = 0u32;
        GetWindowThreadProcessId(cur, Some(&mut cpid));
        if cpid == 0 || cpid == std::process::id() {
            continue;
        }

        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            cur,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            continue;
        }

        let mut cls = [0u16; 96];
        let clen = GetClassNameW(cur, &mut cls);
        if clen > 0 {
            let name = String::from_utf16_lossy(&cls[..clen as usize]);
            // If we hit the desktop first, no app covers the screen underneath
            if matches!(name.as_str(), "Progman" | "WorkerW") {
                return None;
            }
            if matches!(
                name.as_str(),
                "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
                    | "Xaml_WindowedPopupClass"
                    | "NotifyIconOverflowWindow"
                    | "TaskListThumbnailWnd"
                    | "ForegroundStaging"
                    | "DV2ControlHost"
                    | "Shell_InputSwitchTopLevelWindow"
            ) {
                continue;
            }
        }

        let ex = GetWindowLongW(cur, GWL_EXSTYLE) as u32;
        if (ex & WS_EX_TOOLWINDOW.0) != 0 {
            continue;
        }

        let mut rect = RECT::default();
        if GetWindowRect(cur, &mut rect).is_err() {
            continue;
        }
        if (rect.right - rect.left) >= 200 && (rect.bottom - rect.top) >= 200 {
            return Some(cur);
        }
    }
    None
}

#[cfg(windows)]
pub fn is_foreground_fullscreen_or_maximized_near_bottom() -> bool {
    use std::ffi::c_void;
    use windows::Win32::Foundation::RECT;
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetSystemMetrics, GetWindowRect, IsIconic, IsWindowVisible, IsZoomed,
        SM_CXSCREEN, SM_CYSCREEN,
    };

    unsafe {
        let Some(fg) = resolve_effective_foreground_hwnd() else {
            return false;
        };
        if !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
            return false;
        }

        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            fg,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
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
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width < 200 || height < 200 {
            return false;
        }

        let mut cls = [0u16; 96];
        let clen = GetClassNameW(fg, &mut cls);
        if clen > 0 {
            let name = String::from_utf16_lossy(&cls[..clen as usize]);
            if matches!(
                name.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
                    | "Xaml_WindowedPopupClass"
                    | "NotifyIconOverflowWindow"
                    | "TaskListThumbnailWnd"
                    | "ForegroundStaging"
                    | "DV2ControlHost"
                    | "Shell_InputSwitchTopLevelWindow"
            ) {
                return false;
            }
        }
        let maximized = IsZoomed(fg).as_bool();
        let covers_screen =
            rect.left <= 2 && rect.top <= 2 && rect.right >= sw - 2 && rect.bottom >= sh - 2;
        let overlaps_bottom = rect.bottom >= sh - 92 && width >= 400 && height >= 300;
        maximized || covers_screen || overlaps_bottom
    }
}

#[cfg(not(windows))]
pub fn is_foreground_fullscreen_or_maximized_near_bottom() -> bool {
    false
}

#[cfg(windows)]
pub fn is_foreground_yangitu() -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return false;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(fg, Some(&mut pid));
        pid == std::process::id()
    }
}

#[cfg(not(windows))]
pub fn is_foreground_yangitu() -> bool {
    false
}

#[cfg(windows)]
pub fn is_foreground_covering_edge(position: &str) -> bool {
    use std::ffi::c_void;
    use windows::Win32::Foundation::RECT;
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetSystemMetrics, GetWindowRect, IsIconic, IsWindowVisible, IsZoomed,
        SM_CXSCREEN, SM_CYSCREEN,
    };

    unsafe {
        if let Ok(state) = SHQueryUserNotificationState() {
            if matches!(
                state,
                QUNS_BUSY | QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE
            ) {
                return true;
            }
        }
        let Some(fg) = resolve_effective_foreground_hwnd() else {
            return false;
        };
        if !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
            return false;
        }
        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            fg,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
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
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width < 300 || height < 200 {
            return false;
        }
        let mut cls = [0u16; 96];
        let clen = GetClassNameW(fg, &mut cls);
        if clen > 0 {
            let name = String::from_utf16_lossy(&cls[..clen as usize]);
            if matches!(
                name.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
                    | "Xaml_WindowedPopupClass"
                    | "NotifyIconOverflowWindow"
                    | "TaskListThumbnailWnd"
                    | "ForegroundStaging"
                    | "DV2ControlHost"
                    | "Shell_InputSwitchTopLevelWindow"
            ) {
                return false;
            }
        }
        let maximized = IsZoomed(fg).as_bool();
        let covers_screen =
            rect.left <= 2 && rect.top <= 2 && rect.right >= sw - 2 && rect.bottom >= sh - 2;
        let covers_corner = match position {
            "top-left" => rect.left <= 24 && rect.top <= 24,
            "bottom-left" => rect.left <= 24 && rect.bottom >= sh - 24,
            "bottom-right" => rect.right >= sw - 24 && rect.bottom >= sh - 24,
            _ => rect.right >= sw - 24 && rect.top <= 24,
        };
        maximized || covers_screen || covers_corner
    }
}

#[cfg(not(windows))]
pub fn is_foreground_covering_edge(_position: &str) -> bool {
    false
}

#[cfg(windows)]
pub fn is_foreground_covering_top_right() -> bool {
    is_foreground_covering_edge("top-right")
}

#[cfg(not(windows))]
pub fn is_foreground_covering_top_right() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_auto_ui_scale_for_monitors() {
        let fhd_125 = build_monitor_metrics(1920, 1080, 1.25);
        assert_eq!(fhd_125.tier, "Full HD");
        assert!((fhd_125.auto_ui_scale - 1.0).abs() < 0.02);

        let qhd = build_monitor_metrics(2560, 1440, 1.0);
        assert_eq!(qhd.tier, "QHD / 1440p");
        assert!(qhd.auto_ui_scale > 1.15 && qhd.auto_ui_scale <= 1.32);

        let uhd = build_monitor_metrics(3840, 2160, 1.5);
        assert_eq!(uhd.tier, "4K UHD");
        assert!(uhd.auto_ui_scale > 1.12 && uhd.auto_ui_scale <= 1.32);
    }
}
