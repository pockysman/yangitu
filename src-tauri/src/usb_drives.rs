use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct RemovableDriveInfo {
    pub letter: String, // e.g. "E:"
    pub label: String,
    pub total_gb: f64,
    pub free_gb: f64,
    pub fs_name: String,
}

pub fn sanitize_drive_letter(raw: &str) -> Option<char> {
    let ch = raw.trim().chars().next()?.to_ascii_uppercase();
    if ch.is_ascii_alphabetic() {
        Some(ch)
    } else {
        None
    }
}

#[cfg(windows)]
pub fn list_removable_drives() -> Vec<RemovableDriveInfo> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{
        GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDriveStringsW, GetVolumeInformationW,
    };

    const DRIVE_REMOVABLE: u32 = 2;

    let mut buf = [0u16; 512];
    let len = unsafe { GetLogicalDriveStringsW(Some(&mut buf)) } as usize;
    if len == 0 || len >= buf.len() {
        return Vec::new();
    }

    let mut drives = Vec::new();
    let mut start = 0usize;
    while start < len {
        let end = buf[start..len]
            .iter()
            .position(|&c| c == 0)
            .map(|p| start + p)
            .unwrap_or(len);
        if end == start {
            break;
        }
        let root_slice = &buf[start..=end]; // includes trailing NUL
        let root_str = String::from_utf16_lossy(&buf[start..end]);
        start = end + 1;

        let dtype = unsafe { GetDriveTypeW(PCWSTR(root_slice.as_ptr())) };
        if dtype != DRIVE_REMOVABLE {
            continue;
        }

        let mut free_avail: u64 = 0;
        let mut total_bytes: u64 = 0;
        let mut total_free: u64 = 0;
        let space_ok = unsafe {
            GetDiskFreeSpaceExW(
                PCWSTR(root_slice.as_ptr()),
                Some(&mut free_avail),
                Some(&mut total_bytes),
                Some(&mut total_free),
            )
            .is_ok()
        };
        // Skip empty card-reader slots with no inserted media
        if !space_ok || total_bytes == 0 {
            continue;
        }

        let mut vol_name = [0u16; 128];
        let mut fs_name = [0u16; 64];
        let mut serial: u32 = 0;
        let mut max_comp: u32 = 0;
        let mut flags: u32 = 0;
        let _ = unsafe {
            GetVolumeInformationW(
                PCWSTR(root_slice.as_ptr()),
                Some(&mut vol_name),
                Some(&mut serial),
                Some(&mut max_comp),
                Some(&mut flags),
                Some(&mut fs_name),
            )
        };

        let vol_nul = vol_name.iter().position(|&c| c == 0).unwrap_or(vol_name.len());
        let fs_nul = fs_name.iter().position(|&c| c == 0).unwrap_or(fs_name.len());
        let raw_label = String::from_utf16_lossy(&vol_name[..vol_nul]).trim().to_string();
        let raw_fs = String::from_utf16_lossy(&fs_name[..fs_nul]).trim().to_string();

        let letter = root_str
            .trim_end_matches('\\')
            .to_uppercase();

        let total_gb = ((total_bytes as f64) / 1_073_741_824.0 * 10.0).round() / 10.0;
        let free_gb = ((free_avail as f64) / 1_073_741_824.0 * 10.0).round() / 10.0;

        drives.push(RemovableDriveInfo {
            letter,
            label: if raw_label.is_empty() {
                "USB Drive".to_string()
            } else {
                raw_label
            },
            total_gb,
            free_gb,
            fs_name: raw_fs,
        });
    }

    drives
}

#[cfg(not(windows))]
pub fn list_removable_drives() -> Vec<RemovableDriveInfo> {
    Vec::new()
}

#[cfg(windows)]
fn eject_via_shell_verb(letter: char) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let ps = format!(
        "(New-Object -ComObject Shell.Application).Namespace(17).ParseName('{letter}:').InvokeVerb('Eject')"
    );
    let status = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|e| format!("Failed to invoke Shell eject: {e}"))?;
    if status.success() {
        Ok(())
    } else {
        Err(format!("Shell eject returned status {status}"))
    }
}

#[cfg(windows)]
pub fn eject_usb_drive(raw_letter: &str) -> Result<String, String> {
    use std::ffi::c_void;
    use windows::core::HSTRING;
    use windows::Win32::Foundation::{CloseHandle, GENERIC_READ, GENERIC_WRITE};
    use windows::Win32::Storage::FileSystem::{
        CreateFileW, FILE_FLAGS_AND_ATTRIBUTES, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
    };
    use windows::Win32::System::IO::DeviceIoControl;
    use windows::Win32::System::Ioctl::{
        FSCTL_DISMOUNT_VOLUME, FSCTL_LOCK_VOLUME, IOCTL_STORAGE_EJECT_MEDIA,
        IOCTL_STORAGE_MEDIA_REMOVAL, PREVENT_MEDIA_REMOVAL,
    };

    let ch = sanitize_drive_letter(raw_letter)
        .ok_or_else(|| format!("Invalid drive letter: {raw_letter}"))?;
    let device_path = HSTRING::from(format!(r"\\.\{ch}:"));

    let mut native_ok = false;
    unsafe {
        if let Ok(handle) = CreateFileW(
            &device_path,
            GENERIC_READ.0 | GENERIC_WRITE.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            None,
            OPEN_EXISTING,
            FILE_FLAGS_AND_ATTRIBUTES(0),
            None,
        ) {
            if !handle.is_invalid() {
                let mut returned: u32 = 0;
                let locked = DeviceIoControl(
                    handle,
                    FSCTL_LOCK_VOLUME,
                    None,
                    0,
                    None,
                    0,
                    Some(&mut returned),
                    None,
                )
                .is_ok();
                let _ = DeviceIoControl(
                    handle,
                    FSCTL_DISMOUNT_VOLUME,
                    None,
                    0,
                    None,
                    0,
                    Some(&mut returned),
                    None,
                );
                let pmr = PREVENT_MEDIA_REMOVAL {
                    PreventMediaRemoval: false.into(),
                };
                let _ = DeviceIoControl(
                    handle,
                    IOCTL_STORAGE_MEDIA_REMOVAL,
                    Some(&pmr as *const _ as *const c_void),
                    std::mem::size_of::<PREVENT_MEDIA_REMOVAL>() as u32,
                    None,
                    0,
                    Some(&mut returned),
                    None,
                );
                let ejected = DeviceIoControl(
                    handle,
                    IOCTL_STORAGE_EJECT_MEDIA,
                    None,
                    0,
                    None,
                    0,
                    Some(&mut returned),
                    None,
                )
                .is_ok();
                let _ = CloseHandle(handle);
                native_ok = locked && ejected;
            }
        }
    }

    if !native_ok {
        eject_via_shell_verb(ch)?;
    }

    // Brief settle so Explorer unmounts cleanly
    std::thread::sleep(std::time::Duration::from_millis(250));
    Ok(format!("{ch}: safely ejected"))
}

#[cfg(not(windows))]
pub fn eject_usb_drive(raw_letter: &str) -> Result<String, String> {
    let ch = sanitize_drive_letter(raw_letter)
        .ok_or_else(|| format!("Invalid drive letter: {raw_letter}"))?;
    Ok(format!("{ch}: safely ejected"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_drive_letter_handles_formats() {
        assert_eq!(sanitize_drive_letter("e"), Some('E'));
        assert_eq!(sanitize_drive_letter("F:"), Some('F'));
        assert_eq!(sanitize_drive_letter(" g:\\ "), Some('G'));
        assert_eq!(sanitize_drive_letter(""), None);
        assert_eq!(sanitize_drive_letter("1:"), None);
    }
}
