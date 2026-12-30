use serde::Serialize;
use std::sync::Mutex;
use sysinfo::{CpuRefreshKind, Disks, MemoryRefreshKind, RefreshKind, System};

static SYSINFO_STATE: Mutex<Option<System>> = Mutex::new(None);
static DISKS_STATE: Mutex<Option<Disks>> = Mutex::new(None);

fn low_mem_system() -> System {
    System::new_with_specifics(
        RefreshKind::nothing()
            .with_cpu(CpuRefreshKind::everything())
            .with_memory(MemoryRefreshKind::everything()),
    )
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioState {
    pub volume: f32, // 0.0..=1.0
    pub muted: bool,
    pub supported: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct BrightnessState {
    pub level: u32, // 0..=100
    pub supported: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct BatteryState {
    pub has_battery: bool,
    pub percent: u8,
    pub is_charging: bool,
    pub energy_saver: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct SystemTelemetry {
    pub cpu_percent: f32,
    pub mem_used_gb: f32,
    pub mem_total_gb: f32,
    pub mem_percent: f32,
    pub disk_used_gb: f32,
    pub disk_total_gb: f32,
    pub disk_percent: f32,
    pub battery: BatteryState,
    pub audio: AudioState,
}

#[derive(Debug, Clone, Serialize)]
pub struct AboutPcInfo {
    pub hostname: String,
    pub os_name: String,
    pub os_version: String,
    pub cpu_brand: String,
    pub cpu_cores: usize,
    pub total_ram_gb: f32,
    pub yangitu_version: String,
}

pub fn get_telemetry() -> SystemTelemetry {
    let (cpu_percent, mem_used_gb, mem_total_gb, mem_percent) = {
        let mut guard = SYSINFO_STATE.lock().unwrap_or_else(|e| e.into_inner());
        let sys = guard.get_or_insert_with(low_mem_system);
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let cpu = sys.global_cpu_usage().clamp(0.0, 100.0);
        let used = (sys.used_memory() as f64) / (1024.0 * 1024.0 * 1024.0);
        let total = ((sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0)).max(0.1);
        let pct = ((used / total) * 100.0).clamp(0.0, 100.0);
        (cpu, used as f32, total as f32, pct as f32)
    };

    let (disk_used_gb, disk_total_gb) = {
        let mut dguard = DISKS_STATE.lock().unwrap_or_else(|e| e.into_inner());
        let disks = dguard.get_or_insert_with(Disks::new_with_refreshed_list);
        disks.refresh(false);
        let (mut used, mut total) = (0.0f64, 0.0f64);
        for d in disks.list() {
            let mount = d.mount_point().to_string_lossy().to_lowercase();
            if mount.starts_with("c:") || total == 0.0 {
                let dt = (d.total_space() as f64) / (1024.0 * 1024.0 * 1024.0);
                let avail = (d.available_space() as f64) / (1024.0 * 1024.0 * 1024.0);
                total = dt;
                used = (dt - avail).max(0.0);
                if mount.starts_with("c:") {
                    break;
                }
            }
        }
        (used, total)
    };
    let disk_percent = if disk_total_gb > 0.0 {
        ((disk_used_gb / disk_total_gb) * 100.0).clamp(0.0, 100.0) as f32
    } else {
        0.0
    };

    SystemTelemetry {
        cpu_percent,
        mem_used_gb,
        mem_total_gb,
        mem_percent,
        disk_used_gb: disk_used_gb as f32,
        disk_total_gb: disk_total_gb as f32,
        disk_percent,
        battery: get_battery_state(),
        audio: get_audio_state(),
    }
}

pub fn get_about_pc() -> AboutPcInfo {
    let mut guard = SYSINFO_STATE.lock().unwrap_or_else(|e| e.into_inner());
    let sys = guard.get_or_insert_with(low_mem_system);
    sys.refresh_memory();
    let cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "x86_64 Processor".into());
    let cpu_cores = sys.cpus().len().max(1);
    let total_ram_gb = ((sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0)) as f32;

    AboutPcInfo {
        hostname: System::host_name().unwrap_or_else(|| "Windows PC".into()),
        os_name: System::name().unwrap_or_else(|| "Windows 11".into()),
        os_version: System::long_os_version().unwrap_or_else(|| "Windows 11".into()),
        cpu_brand,
        cpu_cores,
        total_ram_gb,
        yangitu_version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

#[cfg(windows)]
pub fn get_battery_state() -> BatteryState {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut sps = SYSTEM_POWER_STATUS::default();
    let ok = unsafe { GetSystemPowerStatus(&mut sps) };
    if ok.is_err() {
        return BatteryState {
            has_battery: false,
            percent: 100,
            is_charging: false,
            energy_saver: false,
        };
    }
    // 128 = no system battery, 255 = unknown
    let no_battery = (sps.BatteryFlag & 128) != 0 || sps.BatteryLifePercent == 255;
    let energy_saver = sps.SystemStatusFlag == 1;
    if no_battery {
        BatteryState {
            has_battery: false,
            percent: 100,
            is_charging: sps.ACLineStatus == 1,
            energy_saver,
        }
    } else {
        BatteryState {
            has_battery: true,
            percent: sps.BatteryLifePercent.min(100),
            is_charging: sps.ACLineStatus == 1,
            energy_saver,
        }
    }
}

#[cfg(not(windows))]
pub fn get_battery_state() -> BatteryState {
    BatteryState {
        has_battery: false,
        percent: 100,
        is_charging: false,
        energy_saver: false,
    }
}

#[cfg(windows)]
fn with_endpoint_volume<F, R>(f: F) -> Option<R>
where
    F: FnOnce(&windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume) -> windows::core::Result<R>,
{
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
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
        let volume: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None).ok()?;
        f(&volume).ok()
    }
}

#[cfg(windows)]
pub fn get_audio_state() -> AudioState {
    with_endpoint_volume(|vol| unsafe {
        let level = vol.GetMasterVolumeLevelScalar()?;
        let muted = vol.GetMute()?.as_bool();
        Ok(AudioState {
            volume: level.clamp(0.0, 1.0),
            muted,
            supported: true,
        })
    })
    .unwrap_or(AudioState {
        volume: 0.5,
        muted: false,
        supported: false,
    })
}

#[cfg(not(windows))]
pub fn get_audio_state() -> AudioState {
    AudioState {
        volume: 0.5,
        muted: false,
        supported: false,
    }
}

#[cfg(windows)]
pub fn set_system_volume(level: f32) -> Result<AudioState, String> {
    let clamped = level.clamp(0.0, 1.0);
    with_endpoint_volume(|vol| unsafe {
        vol.SetMasterVolumeLevelScalar(clamped, std::ptr::null())?;
        if clamped > 0.01 {
            let _ = vol.SetMute(false, std::ptr::null());
        }
        Ok(())
    })
    .ok_or_else(|| "Audio endpoint unavailable".to_string())?;
    Ok(get_audio_state())
}

#[cfg(not(windows))]
pub fn set_system_volume(_level: f32) -> Result<AudioState, String> {
    Ok(get_audio_state())
}

#[cfg(windows)]
pub fn set_system_mute(muted: bool) -> Result<AudioState, String> {
    with_endpoint_volume(|vol| unsafe {
        vol.SetMute(muted, std::ptr::null())?;
        Ok(())
    })
    .ok_or_else(|| "Audio endpoint unavailable".to_string())?;
    Ok(get_audio_state())
}

#[cfg(not(windows))]
pub fn set_system_mute(_muted: bool) -> Result<AudioState, String> {
    Ok(get_audio_state())
}

#[cfg(windows)]
fn get_laptop_lcd_brightness() -> Option<u32> {
    use std::ffi::c_void;
    use windows::core::w;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::Storage::FileSystem::{
        CreateFileW, FILE_GENERIC_READ, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
    };
    use windows::Win32::System::IO::DeviceIoControl;

    #[repr(C)]
    #[derive(Default)]
    struct DisplayBrightness {
        display_policy: u8,
        ac_brightness: u8,
        dc_brightness: u8,
    }

    const IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS: u32 = 0x00230498;
    unsafe {
        let handle = CreateFileW(
            w!(r"\\.\LCD"),
            FILE_GENERIC_READ.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            None,
            OPEN_EXISTING,
            Default::default(),
            None,
        )
        .ok()?;
        let mut db = DisplayBrightness::default();
        let mut returned = 0u32;
        let ok = DeviceIoControl(
            handle,
            IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS,
            None,
            0,
            Some(&mut db as *mut _ as *mut c_void),
            std::mem::size_of::<DisplayBrightness>() as u32,
            Some(&mut returned),
            None,
        );
        let _ = CloseHandle(handle);
        if ok.is_ok() {
            let level = if db.display_policy == 2 {
                db.dc_brightness
            } else {
                db.ac_brightness
            };
            Some((level as u32).min(100))
        } else {
            None
        }
    }
}

#[cfg(windows)]
pub fn get_brightness() -> BrightnessState {
    if let Some(level) = get_laptop_lcd_brightness() {
        return BrightnessState {
            level,
            supported: true,
        };
    }

    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};

    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_ok() && count > 0 {
            let mut mons = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(hmon, &mut mons).is_ok() {
                let mut min = 0u32;
                let mut cur = 0u32;
                let mut max = 0u32;
                let ok = GetMonitorBrightness(mons[0].hPhysicalMonitor, &mut min, &mut cur, &mut max);
                let _ = DestroyPhysicalMonitors(&mons);
                if ok != 0 && max > min {
                    let pct = (((cur - min) as f32 / (max - min) as f32) * 100.0).round() as u32;
                    return BrightnessState {
                        level: pct.min(100),
                        supported: true,
                    };
                }
            }
        }
    }

    BrightnessState {
        level: 80,
        supported: false,
    }
}

#[cfg(not(windows))]
pub fn get_brightness() -> BrightnessState {
    BrightnessState {
        level: 80,
        supported: false,
    }
}

#[cfg(windows)]
pub fn set_brightness(level: u32) -> BrightnessState {
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};

    let clamped = level.min(100);
    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_ok() && count > 0 {
            let mut mons = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(hmon, &mut mons).is_ok() {
                let mut min = 0u32;
                let mut cur = 0u32;
                let mut max = 100u32;
                let ok = GetMonitorBrightness(mons[0].hPhysicalMonitor, &mut min, &mut cur, &mut max);
                let applied = if ok != 0 && max > min {
                    let target = min + (((max - min) as f32 * clamped as f32) / 100.0).round() as u32;
                    SetMonitorBrightness(mons[0].hPhysicalMonitor, target) != 0
                } else {
                    false
                };
                let _ = DestroyPhysicalMonitors(&mons);
                if applied {
                    return BrightnessState {
                        level: clamped,
                        supported: true,
                    };
                }
            }
        }
    }

    // Fallback for laptop internal panels via WMI (silent, no window)
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let script = format!(
        "(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1,{})",
        clamped
    );
    let status = std::process::Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .status();

    let supported = status.map(|s| s.success()).unwrap_or(false);
    BrightnessState {
        level: clamped,
        supported,
    }
}

#[cfg(not(windows))]
pub fn set_brightness(level: u32) -> BrightnessState {
    BrightnessState {
        level: level.min(100),
        supported: false,
    }
}
