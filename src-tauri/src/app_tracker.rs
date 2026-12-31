use crate::icon_extractor::get_file_icon_data_url;
use serde::Serialize;
use std::collections::HashSet;
use std::path::Path;
use walkdir::WalkDir;

#[derive(Debug, Clone, Serialize)]
pub struct RunningApp {
    pub hwnd: isize,
    pub pid: u32,
    pub title: String,
    pub app_name: String,
    pub exe_path: String,
    pub icon_data_url: Option<String>,
    pub is_focused: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct InstalledApp {
    pub name: String,
    pub path: String,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppWindowPreview {
    pub hwnd: isize,
    pub title: String,
    pub is_minimized: bool,
    pub is_focused: bool,
    pub thumbnail_data_url: Option<String>,
}

pub fn friendly_app_name(exe_path: &str, title: &str) -> String {
    let stem = Path::new(exe_path)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();

    match stem.as_str() {
        "explorer" => "Finder".into(),
        "code" => "Visual Studio Code".into(),
        "chrome" => "Google Chrome".into(),
        "msedge" => "Microsoft Edge".into(),
        "firefox" => "Firefox".into(),
        "windowsterminal" | "wt" => "Terminal".into(),
        "powershell" | "pwsh" => "PowerShell".into(),
        "cmd" => "Command Prompt".into(),
        "notepad" => "Notes".into(),
        "calc" | "calculatorapp" => "Calculator".into(),
        "spotify" => "Spotify".into(),
        "discord" => "Discord".into(),
        "telegram" => "Telegram".into(),
        "whatsapp" => "WhatsApp".into(),
        "slack" => "Slack".into(),
        "notion" => "Notion".into(),
        "figma" => "Figma".into(),
        "applicationframehost" => {
            if !title.trim().is_empty() {
                title.trim().to_string()
            } else {
                "App".into()
            }
        }
        "yangitu" => "Yangitu".into(),
        _ => {
            if !stem.is_empty() {
                let raw = Path::new(exe_path)
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("App");
                let mut chars = raw.chars();
                match chars.next() {
                    Some(c) => c.to_uppercase().collect::<String>() + chars.as_str(),
                    None => "App".into(),
                }
            } else if !title.trim().is_empty() {
                title.trim().to_string()
            } else {
                "Desktop".into()
            }
        }
    }
}

#[cfg(windows)]
fn get_process_exe_path(pid: u32) -> Option<String> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = vec![0u16; 520];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        );
        let _ = CloseHandle(handle);
        if ok.is_ok() && size > 0 {
            Some(String::from_utf16_lossy(&buf[..size as usize]))
        } else {
            None
        }
    }
}

#[cfg(windows)]
fn get_window_title(hwnd: windows::Win32::Foundation::HWND) -> String {
    use windows::Win32::UI::WindowsAndMessaging::GetWindowTextW;
    let mut buf = vec![0u16; 256];
    let len = unsafe { GetWindowTextW(hwnd, &mut buf) };
    if len > 0 {
        String::from_utf16_lossy(&buf[..len as usize])
    } else {
        String::new()
    }
}

#[cfg(windows)]
pub fn get_foreground_app_name() -> String {
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindowThreadProcessId,
    };
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_invalid() {
            return "Finder".into();
        }
        let mut cls = [0u16; 64];
        let clen = GetClassNameW(hwnd, &mut cls);
        if clen > 0 {
            let cname = String::from_utf16_lossy(&cls[..clen as usize]);
            if cname == "Progman" || cname == "WorkerW" || cname == "Shell_TrayWnd" {
                return "Finder".into();
            }
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return "Finder".into();
        }
        let title = get_window_title(hwnd);
        if let Some(exe) = get_process_exe_path(pid) {
            friendly_app_name(&exe, &title)
        } else if !title.is_empty() {
            title
        } else {
            "Finder".into()
        }
    }
}

#[cfg(not(windows))]
pub fn get_foreground_app_name() -> String {
    "Finder".into()
}

#[cfg(windows)]
pub fn list_running_apps() -> Vec<RunningApp> {
    use std::ffi::c_void;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetForegroundWindow, GetWindowLongW, GetWindowThreadProcessId,
        IsWindowVisible, GWL_EXSTYLE, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
    };

    struct EnumState {
        fg_hwnd: isize,
        self_pid: u32,
        results: Vec<RunningApp>,
        seen_exes: HashSet<String>,
    }

    unsafe extern "system" fn callback(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let state = &mut *(lparam.0 as *mut EnumState);

        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }

        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex_style & WS_EX_TOOLWINDOW.0) != 0 && (ex_style & WS_EX_APPWINDOW.0) == 0 {
            return BOOL(1);
        }

        // Skip cloaked UWP/virtual-desktop hidden windows
        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            return BOOL(1);
        }

        let title = get_window_title(hwnd);
        if title.trim().is_empty() {
            return BOOL(1);
        }

        let mut cls = [0u16; 64];
        let clen = GetClassNameW(hwnd, &mut cls);
        if clen > 0 {
            let cname = String::from_utf16_lossy(&cls[..clen as usize]);
            if cname == "Progman"
                || cname == "WorkerW"
                || cname == "Shell_TrayWnd"
                || cname == "Shell_SecondaryTrayWnd"
                || cname == "Windows.UI.Core.CoreWindow"
            {
                return BOOL(1);
            }
        }

        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == state.self_pid {
            return BOOL(1);
        }

        let Some(exe_path) = get_process_exe_path(pid) else {
            return BOOL(1);
        };

        let exe_key = exe_path.to_lowercase();
        if exe_key.ends_with(r"\yangitu.exe") || exe_key.ends_with(r"\textinputhost.exe") {
            return BOOL(1);
        }
        if exe_key.ends_with(r"\explorer.exe") && title == "Program Manager" {
            return BOOL(1);
        }

        // Deduplicate by exe path for clean macOS Dock behavior
        if !state.seen_exes.insert(exe_key) {
            return BOOL(1);
        }

        let app_name = friendly_app_name(&exe_path, &title);
        let icon_data_url = get_file_icon_data_url(&exe_path);
        let hwnd_val = hwnd.0 as isize;
        state.results.push(RunningApp {
            hwnd: hwnd_val,
            pid,
            title,
            app_name,
            exe_path,
            icon_data_url,
            is_focused: hwnd_val == state.fg_hwnd,
        });

        BOOL(1)
    }

    let fg = unsafe { GetForegroundWindow().0 as isize };
    let mut state = EnumState {
        fg_hwnd: fg,
        self_pid: std::process::id(),
        results: Vec::new(),
        seen_exes: HashSet::new(),
    };

    unsafe {
        let _ = EnumWindows(Some(callback), LPARAM(&mut state as *mut _ as isize));
    }
    state.results
}

#[cfg(not(windows))]
pub fn list_running_apps() -> Vec<RunningApp> {
    Vec::new()
}

#[cfg(windows)]
pub fn focus_window(hwnd_val: isize) -> Result<(), String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOW,
    };

    if hwnd_val == 0 {
        return Err("Invalid window handle".into());
    }
    let hwnd = HWND(hwnd_val as *mut _);
    unsafe {
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        } else {
            let _ = ShowWindow(hwnd, SW_SHOW);
        }
        let _ = SetForegroundWindow(hwnd);
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn focus_window(_hwnd_val: isize) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
pub fn close_window(hwnd_val: isize) -> Result<(), String> {
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, WM_CLOSE};
    if hwnd_val == 0 {
        return Err("Invalid window handle".into());
    }
    let hwnd = HWND(hwnd_val as *mut _);
    unsafe {
        PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0))
            .map_err(|e| format!("WM_CLOSE failed: {e}"))
    }
}

#[cfg(not(windows))]
pub fn close_window(_hwnd_val: isize) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn capture_window_thumbnail_jpeg(hwnd_val: isize) -> Option<String> {
    use base64::engine::general_purpose::STANDARD as BASE64;
    use base64::Engine;
    use image::codecs::jpeg::JpegEncoder;
    use image::imageops::{resize, FilterType};
    use image::RgbImage;
    use std::ffi::c_void;
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC,
        SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY,
    };
    use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowRect, IsIconic};

    unsafe {
        let hwnd = HWND(hwnd_val as *mut _);
        if IsIconic(hwnd).as_bool() {
            return None;
        }
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect).is_err() {
            return None;
        }
        let w = (rect.right - rect.left).max(0) as usize;
        let h = (rect.bottom - rect.top).max(0) as usize;
        if w < 64 || h < 48 || w > 5120 || h > 3200 {
            return None;
        }

        // Acquire the desktop screen DC so the DIB section / memory DC are 32-bit color
        // (CreateCompatibleBitmap on a fresh memory DC produces a 1-bit monochrome bitmap!).
        let hdc_screen = GetDC(None);
        if hdc_screen.is_invalid() {
            return None;
        }
        let hdc_mem = CreateCompatibleDC(hdc_screen);
        if hdc_mem.is_invalid() {
            let _ = ReleaseDC(None, hdc_screen);
            return None;
        }

        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w as i32,
                biHeight: -(h as i32), // top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut bits_ptr: *mut c_void = std::ptr::null_mut();
        let Ok(hbmp) = CreateDIBSection(hdc_screen, &bmi, DIB_RGB_COLORS, &mut bits_ptr, None, 0)
        else {
            let _ = DeleteDC(hdc_mem);
            let _ = ReleaseDC(None, hdc_screen);
            return None;
        };
        if hbmp.is_invalid() || bits_ptr.is_null() {
            let _ = DeleteDC(hdc_mem);
            let _ = ReleaseDC(None, hdc_screen);
            return None;
        }

        let old = SelectObject(hdc_mem, hbmp);
        let byte_len = w * h * 4;

        let check_has_content = |ptr: *const u8, len: usize| -> bool {
            let slice = std::slice::from_raw_parts(ptr, len);
            let mut bright = 0usize;
            for (i, px) in slice.chunks_exact(4).enumerate() {
                if i % 128 == 0 && (px[0] > 4 || px[1] > 4 || px[2] > 4) {
                    bright += 1;
                    if bright >= 4 {
                        return true;
                    }
                }
            }
            false
        };

        // Tier 1: PW_RENDERFULLCONTENT (2) captures GPU-rendered DWM / Electron / WebView2 windows
        let mut ok = PrintWindow(hwnd, hdc_mem, PRINT_WINDOW_FLAGS(2)).as_bool()
            && check_has_content(bits_ptr as *const u8, byte_len);

        // Tier 2: Standard PrintWindow (0) fallback for classic Win32 / GDI apps
        if !ok {
            std::ptr::write_bytes(bits_ptr as *mut u8, 0, byte_len);
            ok = PrintWindow(hwnd, hdc_mem, PRINT_WINDOW_FLAGS(0)).as_bool()
                && check_has_content(bits_ptr as *const u8, byte_len);
        }

        // Tier 3: Screen BitBlt fallback when the target window is actively in the foreground
        if !ok && GetForegroundWindow().0 as isize == hwnd_val {
            std::ptr::write_bytes(bits_ptr as *mut u8, 0, byte_len);
            ok = BitBlt(
                hdc_mem,
                0,
                0,
                w as i32,
                h as i32,
                hdc_screen,
                rect.left,
                rect.top,
                SRCCOPY,
            )
            .is_ok()
                && check_has_content(bits_ptr as *const u8, byte_len);
        }

        let mut rgb = Vec::new();
        if ok {
            let bgra = std::slice::from_raw_parts(bits_ptr as *const u8, byte_len);
            rgb.reserve(w * h * 3);
            for px in bgra.chunks_exact(4) {
                rgb.push(px[2]); // R
                rgb.push(px[1]); // G
                rgb.push(px[0]); // B
            }
        }

        SelectObject(hdc_mem, old);
        let _ = DeleteObject(hbmp);
        let _ = DeleteDC(hdc_mem);
        let _ = ReleaseDC(None, hdc_screen);

        if !ok || rgb.is_empty() {
            return None;
        }

        let img = RgbImage::from_raw(w as u32, h as u32, rgb)?;
        let scale = (260.0 / w as f32).min(156.0 / h as f32).min(1.0);
        let tw = ((w as f32 * scale).round() as u32).max(16);
        let th = ((h as f32 * scale).round() as u32).max(16);
        let thumb = resize(&img, tw, th, FilterType::Triangle);

        let mut jpeg_buf = Vec::with_capacity(14 * 1024);
        let mut enc = JpegEncoder::new_with_quality(&mut jpeg_buf, 82);
        enc.encode_image(&thumb).ok()?;
        Some(format!("data:image/jpeg;base64,{}", BASE64.encode(jpeg_buf)))
    }
}

#[cfg(windows)]
pub fn list_app_window_previews(exe_path: &str) -> Vec<AppWindowPreview> {
    use std::ffi::c_void;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetForegroundWindow, GetWindowLongW, GetWindowThreadProcessId,
        IsIconic, IsWindowVisible, GWL_EXSTYLE, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
    };

    let target_exe = exe_path.trim().to_lowercase();
    if target_exe.is_empty() {
        return Vec::new();
    }

    struct PreviewState {
        target_exe: String,
        fg_hwnd: isize,
        self_pid: u32,
        results: Vec<AppWindowPreview>,
    }

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let state = &mut *(lparam.0 as *mut PreviewState);
        if state.results.len() >= 6 {
            return BOOL(0);
        }
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex_style & WS_EX_TOOLWINDOW.0) != 0 && (ex_style & WS_EX_APPWINDOW.0) == 0 {
            return BOOL(1);
        }
        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            return BOOL(1);
        }
        let title = get_window_title(hwnd);
        if title.trim().is_empty() {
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
            ) {
                return BOOL(1);
            }
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == state.self_pid {
            return BOOL(1);
        }
        let Some(ep) = get_process_exe_path(pid) else {
            return BOOL(1);
        };
        if ep.to_lowercase() != state.target_exe {
            return BOOL(1);
        }
        if ep.to_lowercase().ends_with(r"\explorer.exe") && title == "Program Manager" {
            return BOOL(1);
        }

        let hwnd_val = hwnd.0 as isize;
        let is_minimized = IsIconic(hwnd).as_bool();
        let thumbnail_data_url = if is_minimized {
            None
        } else {
            capture_window_thumbnail_jpeg(hwnd_val)
        };
        state.results.push(AppWindowPreview {
            hwnd: hwnd_val,
            title,
            is_minimized,
            is_focused: hwnd_val == state.fg_hwnd,
            thumbnail_data_url,
        });
        BOOL(1)
    }

    let fg = unsafe { GetForegroundWindow().0 as isize };
    let mut state = PreviewState {
        target_exe,
        fg_hwnd: fg,
        self_pid: std::process::id(),
        results: Vec::new(),
    };
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut state as *mut _ as isize));
    }
    state.results
}

#[cfg(not(windows))]
pub fn list_app_window_previews(_exe_path: &str) -> Vec<AppWindowPreview> {
    Vec::new()
}

pub fn discover_installed_apps() -> Vec<InstalledApp> {
    let mut dirs_to_scan = Vec::new();
    if let Ok(pd) = std::env::var("ProgramData") {
        dirs_to_scan.push(format!(r"{}\Microsoft\Windows\Start Menu\Programs", pd));
    }
    if let Ok(ad) = std::env::var("APPDATA") {
        dirs_to_scan.push(format!(r"{}\Microsoft\Windows\Start Menu\Programs", ad));
    }

    let mut seen = HashSet::new();
    let mut apps = Vec::new();

    for root in dirs_to_scan {
        if !Path::new(&root).exists() {
            continue;
        }
        for entry in WalkDir::new(&root).max_depth(3).into_iter().flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();
            if ext != "lnk" {
                continue;
            }
            let name = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if name.is_empty() {
                continue;
            }
            let lower = name.to_lowercase();
            if lower.contains("uninstall")
                || lower.contains("readme")
                || lower.contains("help")
                || lower.contains("license")
                || lower.contains("website")
            {
                continue;
            }
            if !seen.insert(lower) {
                continue;
            }
            let path_str = path.to_string_lossy().to_string();
            apps.push(InstalledApp {
                name,
                path: path_str,
                icon_data_url: None, // lazily fetched when rendered/queried to keep startup instant
            });
        }
    }

    apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    apps
}
