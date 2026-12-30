use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::SystemTime;

struct CachedWallpaper {
    path: String,
    mtime: Option<SystemTime>,
    data_url: Option<String>,
}

static WALLPAPER_CACHE: Mutex<Option<CachedWallpaper>> = Mutex::new(None);

fn get_wallpaper_path() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        use std::ffi::c_void;
        use windows::Win32::UI::WindowsAndMessaging::{
            SystemParametersInfoW, SPI_GETDESKWALLPAPER, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS,
        };

        let mut buf = vec![0u16; 520];
        let ok = unsafe {
            SystemParametersInfoW(
                SPI_GETDESKWALLPAPER,
                buf.len() as u32,
                Some(buf.as_mut_ptr() as *mut c_void),
                SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
            )
        };
        if ok.is_ok() {
            let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            let s = String::from_utf16_lossy(&buf[..len]);
            let p = PathBuf::from(s.trim());
            if p.exists() && p.is_file() {
                return Some(p);
            }
        }
    }

    // Fallback to Windows TranscodedWallpaper
    if let Some(appdata) = dirs::config_dir() {
        let transcoded = appdata
            .join("Microsoft")
            .join("Windows")
            .join("Themes")
            .join("TranscodedWallpaper");
        if transcoded.exists() && transcoded.is_file() {
            return Some(transcoded);
        }
    }
    None
}

fn encode_wallpaper_data_url(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    let img = image::load_from_memory(&bytes).ok()?;
    let max_w = 720u32;
    let resized = if img.width() > max_w {
        let h = ((img.height() as f32) * (max_w as f32 / img.width() as f32)).round() as u32;
        img.resize(max_w, h.max(1), FilterType::Triangle)
    } else {
        img
    };

    let rgb = resized.to_rgb8();
    let mut out = Vec::with_capacity(64 * 1024);
    let mut enc = JpegEncoder::new_with_quality(&mut out, 82);
    enc.encode_image(&rgb).ok()?;
    Some(format!("data:image/jpeg;base64,{}", BASE64.encode(out)))
}

pub fn get_wallpaper_data_url() -> Option<String> {
    let path = get_wallpaper_path()?;
    let path_str = path.to_string_lossy().to_string();
    let mtime = fs::metadata(&path).and_then(|m| m.modified()).ok();

    if let Ok(guard) = WALLPAPER_CACHE.lock() {
        if let Some(ref cached) = *guard {
            if cached.path == path_str && cached.mtime == mtime {
                return cached.data_url.clone();
            }
        }
    }

    let data_url = encode_wallpaper_data_url(&path);
    if let Ok(mut guard) = WALLPAPER_CACHE.lock() {
        *guard = Some(CachedWallpaper {
            path: path_str,
            mtime,
            data_url: data_url.clone(),
        });
    }
    data_url
}
