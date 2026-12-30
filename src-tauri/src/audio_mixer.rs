use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct AudioSessionItem {
    pub pid: u32,
    pub name: String,
    pub volume: f32, // 0.0..=1.0
    pub muted: bool,
    pub is_system: bool,
}

pub fn friendly_name_from_exe_path(path: &str) -> String {
    let file = path
        .rsplit(|c| c == '\\' || c == '/')
        .next()
        .unwrap_or(path)
        .trim();
    let stem = file
        .strip_suffix(".exe")
        .or_else(|| file.strip_suffix(".EXE"))
        .unwrap_or(file)
        .trim();
    if stem.is_empty() {
        return "App".to_string();
    }
    let lower = stem.to_lowercase();
    match lower.as_str() {
        "chrome" => "Google Chrome".to_string(),
        "msedge" => "Microsoft Edge".to_string(),
        "brave" => "Brave".to_string(),
        "firefox" => "Firefox".to_string(),
        "spotify" => "Spotify".to_string(),
        "discord" => "Discord".to_string(),
        "code" => "VS Code".to_string(),
        "vlc" => "VLC".to_string(),
        "whatsapp" => "WhatsApp".to_string(),
        "telegram" => "Telegram".to_string(),
        "steam" => "Steam".to_string(),
        "explorer" => "File Explorer".to_string(),
        "windowsterminal" | "wt" => "Terminal".to_string(),
        _ => {
            let mut chars = stem.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                None => "App".to_string(),
            }
        }
    }
}

#[cfg(windows)]
fn process_name_for_pid(pid: u32) -> Option<String> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    if pid == 0 {
        return None;
    }
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = vec![0u16; 512];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if ok && size > 0 {
            let full = String::from_utf16_lossy(&buf[..size as usize]);
            Some(friendly_name_from_exe_path(&full))
        } else {
            None
        }
    }
}

#[cfg(windows)]
fn with_session_enumerator<F, R>(f: F) -> Option<R>
where
    F: FnOnce(&windows::Win32::Media::Audio::IAudioSessionEnumerator) -> windows::core::Result<R>,
{
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, IAudioSessionManager2, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .ok()?;
        let mgr: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None).ok()?;
        let sessions = mgr.GetSessionEnumerator().ok()?;
        f(&sessions).ok()
    }
}

#[cfg(windows)]
pub fn list_audio_sessions() -> Vec<AudioSessionItem> {
    use std::collections::HashMap;
    use windows::core::Interface;
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{
        AudioSessionStateExpired, IAudioSessionControl2, ISimpleAudioVolume,
    };
    use windows::Win32::System::Com::CoTaskMemFree;

    let self_pid = std::process::id();

    with_session_enumerator(|sessions| unsafe {
        let count = sessions.GetCount()?;
        let mut by_pid: HashMap<u32, AudioSessionItem> = HashMap::new();

        for i in 0..count {
            let Ok(ctrl) = sessions.GetSession(i) else {
                continue;
            };
            if let Ok(state) = ctrl.GetState() {
                if state == AudioSessionStateExpired {
                    continue;
                }
            }
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                continue;
            };
            let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() else {
                continue;
            };

            let pid = ctrl2.GetProcessId().unwrap_or(0);
            if pid == self_pid {
                continue;
            }
            let is_system = pid == 0 || ctrl2.IsSystemSoundsSession() == S_OK;
            let level = vol.GetMasterVolume().unwrap_or(1.0).clamp(0.0, 1.0);
            let muted = vol.GetMute().map(|b| b.as_bool()).unwrap_or(false);

            let display_name = if is_system {
                "System Sounds".to_string()
            } else if let Some(pn) = process_name_for_pid(pid) {
                pn
            } else if let Ok(pwstr) = ctrl2.GetDisplayName() {
                let s = if !pwstr.is_null() {
                    let text = pwstr.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pwstr.0 as *const _));
                    text
                } else {
                    String::new()
                };
                if s.trim().is_empty() || s.starts_with('@') {
                    format!("App {pid}")
                } else {
                    s.trim().to_string()
                }
            } else {
                format!("App {pid}")
            };

            let key = if is_system { 0 } else { pid };
            by_pid
                .entry(key)
                .and_modify(|existing| {
                    if level > existing.volume {
                        existing.volume = level;
                    }
                    if !muted {
                        existing.muted = false;
                    }
                })
                .or_insert(AudioSessionItem {
                    pid: key,
                    name: display_name,
                    volume: level,
                    muted,
                    is_system,
                });
        }

        let mut list: Vec<AudioSessionItem> = by_pid.into_values().collect();
        list.sort_by(|a, b| {
            a.is_system
                .cmp(&b.is_system)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
        Ok(list)
    })
    .unwrap_or_default()
}

#[cfg(not(windows))]
pub fn list_audio_sessions() -> Vec<AudioSessionItem> {
    Vec::new()
}

#[cfg(windows)]
pub fn set_app_session_volume(pid: u32, level: f32) -> Result<(), String> {
    use windows::core::Interface;
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{IAudioSessionControl2, ISimpleAudioVolume};

    let clamped = level.clamp(0.0, 1.0);
    let updated = with_session_enumerator(|sessions| unsafe {
        let count = sessions.GetCount()?;
        let mut hits = 0u32;
        for i in 0..count {
            let Ok(ctrl) = sessions.GetSession(i) else {
                continue;
            };
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                continue;
            };
            let spid = ctrl2.GetProcessId().unwrap_or(0);
            let is_sys = spid == 0 || ctrl2.IsSystemSoundsSession() == S_OK;
            let matches = if pid == 0 { is_sys } else { spid == pid };
            if matches {
                if let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() {
                    let _ = vol.SetMasterVolume(clamped, std::ptr::null());
                    if clamped > 0.01 {
                        let _ = vol.SetMute(false, std::ptr::null());
                    }
                    hits += 1;
                }
            }
        }
        Ok(hits)
    })
    .unwrap_or(0);

    if updated > 0 {
        Ok(())
    } else {
        Err(format!("No audio session found for pid {pid}"))
    }
}

#[cfg(not(windows))]
pub fn set_app_session_volume(_pid: u32, _level: f32) -> Result<(), String> {
    Err("Audio mixer is Windows-only".to_string())
}

#[cfg(windows)]
pub fn set_app_session_mute(pid: u32, muted: bool) -> Result<(), String> {
    use windows::core::Interface;
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{IAudioSessionControl2, ISimpleAudioVolume};

    let updated = with_session_enumerator(|sessions| unsafe {
        let count = sessions.GetCount()?;
        let mut hits = 0u32;
        for i in 0..count {
            let Ok(ctrl) = sessions.GetSession(i) else {
                continue;
            };
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                continue;
            };
            let spid = ctrl2.GetProcessId().unwrap_or(0);
            let is_sys = spid == 0 || ctrl2.IsSystemSoundsSession() == S_OK;
            let matches = if pid == 0 { is_sys } else { spid == pid };
            if matches {
                if let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() {
                    let _ = vol.SetMute(muted, std::ptr::null());
                    hits += 1;
                }
            }
        }
        Ok(hits)
    })
    .unwrap_or(0);

    if updated > 0 {
        Ok(())
    } else {
        Err(format!("No audio session found for pid {pid}"))
    }
}

#[cfg(not(windows))]
pub fn set_app_session_mute(_pid: u32, _muted: bool) -> Result<(), String> {
    Err("Audio mixer is Windows-only".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn friendly_exe_names() {
        assert_eq!(
            friendly_name_from_exe_path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
            "Google Chrome"
        );
        assert_eq!(
            friendly_name_from_exe_path(r"C:\Users\me\AppData\Roaming\Spotify\Spotify.exe"),
            "Spotify"
        );
        assert_eq!(
            friendly_name_from_exe_path(r"C:\Games\foobar.exe"),
            "Foobar"
        );
    }
}
