use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::RgbImage;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::SystemTime;

#[derive(Debug, Clone, Serialize)]
pub struct WallpaperInfo {
    pub data_url: Option<String>,
    pub clear_data_url: Option<String>,
    pub dominant_rgb: [u8; 3],
    pub dominant_hex: String,
}

impl Default for WallpaperInfo {
    fn default() -> Self {
        Self {
            data_url: None,
            clear_data_url: None,
            dominant_rgb: [10, 132, 255],
            dominant_hex: "#0A84FF".to_string(),
        }
    }
}

struct CachedWallpaper {
    path: String,
    mtime: Option<SystemTime>,
    info: WallpaperInfo,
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

fn rgb_to_hsv(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let delta = max - min;
    let v = max;
    let s = if max > 0.0001 { delta / max } else { 0.0 };
    let h = if delta <= 0.0001 {
        0.0
    } else if (max - r).abs() < 0.0001 {
        60.0 * (((g - b) / delta).rem_euclid(6.0))
    } else if (max - g).abs() < 0.0001 {
        60.0 * (((b - r) / delta) + 2.0)
    } else {
        60.0 * (((r - g) / delta) + 4.0)
    };
    (h, s, v)
}

pub fn extract_dominant_color(rgb: &RgbImage) -> [u8; 3] {
    let (w, h) = rgb.dimensions();
    if w == 0 || h == 0 {
        return [10, 132, 255];
    }

    // 12 hue buckets weighted by saturation & mid-range brightness
    let mut weight = [0.0f64; 12];
    let mut sum_r = [0.0f64; 12];
    let mut sum_g = [0.0f64; 12];
    let mut sum_b = [0.0f64; 12];

    let mut total_r = 0.0f64;
    let mut total_g = 0.0f64;
    let mut total_b = 0.0f64;
    let mut sample_count = 0u64;

    let step_x = (w / 48).max(1) as usize;
    let step_y = (h / 32).max(1) as usize;

    for y in (0..h as usize).step_by(step_y) {
        for x in (0..w as usize).step_by(step_x) {
            let p = rgb.get_pixel(x as u32, y as u32);
            let rf = p[0] as f32 / 255.0;
            let gf = p[1] as f32 / 255.0;
            let bf = p[2] as f32 / 255.0;
            total_r += p[0] as f64;
            total_g += p[1] as f64;
            total_b += p[2] as f64;
            sample_count += 1;

            let (hue, sat, val) = rgb_to_hsv(rf, gf, bf);
            if sat < 0.14 || val < 0.10 || val > 0.98 {
                continue;
            }
            let w_val = (sat as f64).powf(1.35) * (0.45 + 0.55 * (1.0 - (val as f64 - 0.55).abs()));
            let bucket = ((hue / 30.0).floor() as usize) % 12;
            weight[bucket] += w_val;
            sum_r[bucket] += p[0] as f64 * w_val;
            sum_g[bucket] += p[1] as f64 * w_val;
            sum_b[bucket] += p[2] as f64 * w_val;
        }
    }

    let mut best_bucket = 0;
    let mut best_w = 0.0f64;
    for i in 0..12 {
        if weight[i] > best_w {
            best_w = weight[i];
            best_bucket = i;
        }
    }

    if best_w > 0.5 {
        let r = (sum_r[best_bucket] / best_w).round().clamp(0.0, 255.0) as u8;
        let g = (sum_g[best_bucket] / best_w).round().clamp(0.0, 255.0) as u8;
        let b = (sum_b[best_bucket] / best_w).round().clamp(0.0, 255.0) as u8;
        [r, g, b]
    } else if sample_count > 0 {
        // Monochrome fallback: average luminance/color
        let r = (total_r / sample_count as f64).round().clamp(0.0, 255.0) as u8;
        let g = (total_g / sample_count as f64).round().clamp(0.0, 255.0) as u8;
        let b = (total_b / sample_count as f64).round().clamp(0.0, 255.0) as u8;
        [r, g, b]
    } else {
        [10, 132, 255]
    }
}

fn encode_wallpaper_info(path: &Path) -> Option<WallpaperInfo> {
    let bytes = fs::read(path).ok()?;
    let img = image::load_from_memory(&bytes).ok()?;

    // Clear optical lens texture (640px wide, zero heavy blur) for Liquid Glass Dynamic Island refraction
    let max_clear_w = 640u32;
    let clear_img = if img.width() > max_clear_w {
        let h = ((img.height() as f32) * (max_clear_w as f32 / img.width() as f32)).round() as u32;
        img.resize(max_clear_w, h.max(1), FilterType::Triangle)
    } else {
        img
    };

    let rgb_clear = clear_img.to_rgb8();
    let dominant_rgb = extract_dominant_color(&rgb_clear);
    let dominant_hex = format!(
        "#{:02X}{:02X}{:02X}",
        dominant_rgb[0], dominant_rgb[1], dominant_rgb[2]
    );

    let mut clear_out = Vec::with_capacity(42 * 1024);
    let mut clear_enc = JpegEncoder::new_with_quality(&mut clear_out, 82);
    clear_enc.encode_image(&rgb_clear).ok()?;

    // Silky frosted texture (380px wide, lighter 4.2 blur) preserves wallpaper ribbons & depth
    let max_frost_w = 380u32;
    let rgb_frost = if rgb_clear.width() > max_frost_w {
        let h = ((rgb_clear.height() as f32) * (max_frost_w as f32 / rgb_clear.width() as f32))
            .round() as u32;
        image::imageops::resize(&rgb_clear, max_frost_w, h.max(1), FilterType::Triangle)
    } else {
        rgb_clear
    };
    let blurred = image::imageops::fast_blur(&rgb_frost, 4.2);
    let mut out = Vec::with_capacity(24 * 1024);
    let mut enc = JpegEncoder::new_with_quality(&mut out, 80);
    enc.encode_image(&blurred).ok()?;

    Some(WallpaperInfo {
        data_url: Some(format!("data:image/jpeg;base64,{}", BASE64.encode(out))),
        clear_data_url: Some(format!("data:image/jpeg;base64,{}", BASE64.encode(clear_out))),
        dominant_rgb,
        dominant_hex,
    })
}

pub fn get_wallpaper_info() -> WallpaperInfo {
    let Some(path) = get_wallpaper_path() else {
        return WallpaperInfo::default();
    };
    let path_str = path.to_string_lossy().to_string();
    let mtime = fs::metadata(&path).and_then(|m| m.modified()).ok();

    if let Ok(guard) = WALLPAPER_CACHE.lock() {
        if let Some(ref cached) = *guard {
            if cached.path == path_str && cached.mtime == mtime {
                return cached.info.clone();
            }
        }
    }

    let info = encode_wallpaper_info(&path).unwrap_or_default();
    if let Ok(mut guard) = WALLPAPER_CACHE.lock() {
        *guard = Some(CachedWallpaper {
            path: path_str,
            mtime,
            info: info.clone(),
        });
    }
    info
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgb;

    #[test]
    fn extracts_green_dominant_color() {
        let mut img = RgbImage::new(64, 64);
        for p in img.pixels_mut() {
            *p = Rgb([34, 185, 86]);
        }
        let rgb = extract_dominant_color(&img);
        assert!(rgb[1] > rgb[0] + 40 && rgb[1] > rgb[2] + 40, "expected green, got {:?}", rgb);
    }

    #[test]
    fn extracts_blue_dominant_color() {
        let mut img = RgbImage::new(64, 64);
        for (x, _y, p) in img.enumerate_pixels_mut() {
            *p = if x < 48 {
                Rgb([22, 118, 232])
            } else {
                Rgb([240, 240, 240])
            };
        }
        let rgb = extract_dominant_color(&img);
        assert!(rgb[2] > rgb[0] + 60 && rgb[2] > rgb[1] + 40, "expected blue, got {:?}", rgb);
    }
}
