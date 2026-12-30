use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct MediaInfo {
    pub has_session: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub is_playing: bool,
    pub position_secs: f64,
    pub duration_secs: f64,
    pub position_updated_ms: u64,
    pub playback_rate: f64,
    pub thumbnail_data_url: Option<String>,
    pub artwork_accent_hex: Option<String>,
    pub source_app: String,
    pub source_platform: String, // "" | "spotify" | "youtube" | "youtube-music" | "apple-music" | "soundcloud" | "vlc"
}

impl Default for MediaInfo {
    fn default() -> Self {
        Self {
            has_session: false,
            title: String::new(),
            artist: String::new(),
            album: String::new(),
            is_playing: false,
            position_secs: 0.0,
            duration_secs: 0.0,
            position_updated_ms: 0,
            playback_rate: 1.0,
            thumbnail_data_url: None,
            artwork_accent_hex: None,
            source_app: String::new(),
            source_platform: String::new(),
        }
    }
}

/// Produce a vibrant, dark-background-readable hex accent from an album-art dominant RGB.
pub fn vibrant_accent_from_rgb(rgb: [u8; 3]) -> String {
    let r = rgb[0] as f32;
    let g = rgb[1] as f32;
    let b = rgb[2] as f32;
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    if max - min < 22.0 {
        return "#E8EEF5".to_string();
    }

    // Boost saturation gently around mean luminance to keep hue crisp on OLED black & Liquid Glass
    let mut nr = r;
    let mut ng = g;
    let mut nb = b;
    let mid = 0.299 * nr + 0.587 * ng + 0.114 * nb;
    let boost = 1.24;
    nr = (mid + (nr - mid) * boost).clamp(0.0, 255.0);
    ng = (mid + (ng - mid) * boost).clamp(0.0, 255.0);
    nb = (mid + (nb - mid) * boost).clamp(0.0, 255.0);

    // Ensure high perceived readability (luminance >= 172) without flattening hue
    let lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
    if lum < 172.0 {
        let lift = ((172.0 - lum) / (255.0 - lum).max(1.0)).clamp(0.0, 0.72);
        nr += (255.0 - nr) * lift;
        ng += (255.0 - ng) * lift;
        nb += (255.0 - nb) * lift;
    }

    format!(
        "#{:02X}{:02X}{:02X}",
        nr.round().clamp(0.0, 255.0) as u8,
        ng.round().clamp(0.0, 255.0) as u8,
        nb.round().clamp(0.0, 255.0) as u8
    )
}

pub fn detect_source_platform_from_id(source_app: &str) -> &'static str {
    let s = source_app.to_lowercase();
    if s.contains("spotify") {
        "spotify"
    } else if s.contains("ytmusic") || s.contains("youtubemusic") || s.contains("youtube music") {
        "youtube-music"
    } else if s.contains("youtube") {
        "youtube"
    } else if s.contains("applemusic") || s.contains("itunes") || s.contains("appleinc.applemusic") {
        "apple-music"
    } else if s.contains("soundcloud") {
        "soundcloud"
    } else if s.contains("vlc") {
        "vlc"
    } else {
        ""
    }
}

fn is_browser_source(source_app: &str) -> bool {
    let s = source_app.to_lowercase();
    s.contains("brave")
        || s.contains("chrome")
        || s.contains("msedge")
        || s.contains("edge")
        || s.contains("firefox")
        || s.contains("opera")
        || s.contains("vivaldi")
        || s.contains("arc")
}

#[cfg(windows)]
fn detect_platform_from_browser_windows(title: &str) -> &'static str {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowTextW, IsWindowVisible};

    struct ScanState {
        track_lower: String,
        matched_exact: &'static str,
        fallback: &'static str,
    }

    unsafe extern "system" fn enum_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let st = &mut *(lparam.0 as *mut ScanState);
        let mut buf = [0u16; 256];
        let len = GetWindowTextW(hwnd, &mut buf);
        if len <= 0 {
            return BOOL(1);
        }
        let wtitle = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
        let platform = if wtitle.contains("youtube music") {
            "youtube-music"
        } else if wtitle.contains("- youtube") || wtitle.contains("youtube") {
            "youtube"
        } else if wtitle.contains("spotify") {
            "spotify"
        } else if wtitle.contains("soundcloud") {
            "soundcloud"
        } else if wtitle.contains("apple music") {
            "apple-music"
        } else {
            ""
        };
        if !platform.is_empty() {
            if !st.track_lower.is_empty() && wtitle.contains(&st.track_lower) {
                st.matched_exact = platform;
                return BOOL(0);
            }
            if st.fallback.is_empty() {
                st.fallback = platform;
            }
        }
        BOOL(1)
    }

    let short_track: String = title.trim().to_lowercase().chars().take(18).collect();
    let mut state = ScanState {
        track_lower: short_track,
        matched_exact: "",
        fallback: "",
    };
    unsafe {
        let _ = EnumWindows(Some(enum_cb), LPARAM(&mut state as *mut _ as isize));
    }
    if !state.matched_exact.is_empty() {
        state.matched_exact
    } else {
        state.fallback
    }
}

pub fn detect_source_platform(source_app: &str, title: &str) -> String {
    let direct = detect_source_platform_from_id(source_app);
    if !direct.is_empty() {
        return direct.to_string();
    }
    #[cfg(windows)]
    if is_browser_source(source_app) {
        return detect_platform_from_browser_windows(title).to_string();
    }
    String::new()
}

#[cfg(windows)]
fn read_thumbnail_cached(
    key: &str,
    props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> (Option<String>, Option<String>) {
    use std::sync::Mutex;
    static THUMB_CACHE: Mutex<Option<(String, Option<String>, Option<String>)>> = Mutex::new(None);

    if let Ok(guard) = THUMB_CACHE.lock() {
        if let Some((ref cached_key, ref cached_url, ref cached_accent)) = *guard {
            if cached_key == key {
                return (cached_url.clone(), cached_accent.clone());
            }
        }
    }

    let (url, accent) = read_thumbnail_data_url(props);
    if let Ok(mut guard) = THUMB_CACHE.lock() {
        *guard = Some((key.to_string(), url.clone(), accent.clone()));
    }
    (url, accent)
}

#[cfg(windows)]
fn read_thumbnail_data_url(
    props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> (Option<String>, Option<String>) {
    use image::codecs::jpeg::JpegEncoder;
    use image::imageops::FilterType;
    use windows::Storage::Streams::{Buffer, InputStreamOptions};

    let Some(thumb_ref) = props.Thumbnail().ok() else {
        return (None, None);
    };
    let Some(stream) = thumb_ref.OpenReadAsync().ok().and_then(|o| o.get().ok()) else {
        return (None, None);
    };
    let Some(size) = stream.Size().ok() else {
        return (None, None);
    };
    if size == 0 || size > 2 * 1024 * 1024 {
        return (None, None);
    }
    let Some(buffer) = Buffer::Create(size as u32).ok() else {
        return (None, None);
    };
    let Some(read_op) = stream
        .ReadAsync(&buffer, size as u32, InputStreamOptions::None)
        .ok()
    else {
        return (None, None);
    };
    let Some(out_buf) = read_op.get().ok() else {
        return (None, None);
    };
    let Some(reader) = windows::Storage::Streams::DataReader::FromBuffer(&out_buf).ok() else {
        return (None, None);
    };
    let Some(len) = out_buf.Length().ok().map(|v| v as usize) else {
        return (None, None);
    };
    let mut bytes = vec![0u8; len];
    if reader.ReadBytes(&mut bytes).is_err() {
        return (None, None);
    }

    // Downscale album art to crisp 96x96 JPEG + extract vibrant adaptive accent once per track
    if let Ok(img) = image::load_from_memory(&bytes) {
        let small = img.resize_to_fill(96, 96, FilterType::Triangle).to_rgb8();
        let dom = crate::wallpaper::extract_dominant_color(&small);
        let accent = Some(vibrant_accent_from_rgb(dom));
        let mut out = Vec::with_capacity(6 * 1024);
        let mut enc = JpegEncoder::new_with_quality(&mut out, 78);
        if enc.encode_image(&small).is_ok() {
            return (
                Some(format!("data:image/jpeg;base64,{}", BASE64.encode(out))),
                accent,
            );
        }
        return (None, accent);
    }

    let mime = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png"
    } else {
        "image/jpeg"
    };
    (Some(format!("data:{};base64,{}", mime, BASE64.encode(bytes))), None)
}

#[cfg(windows)]
pub fn get_current_media() -> MediaInfo {
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };

    let mut info = MediaInfo::default();
    let mgr = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.get())
    {
        Ok(m) => m,
        Err(_) => return info,
    };

    let session = match mgr.GetCurrentSession() {
        Ok(s) => s,
        Err(_) => return info,
    };

    info.has_session = true;
    info.source_app = session
        .SourceAppUserModelId()
        .map(|s| s.to_string())
        .unwrap_or_default();

    if let Ok(playback) = session.GetPlaybackInfo() {
        if let Ok(status) = playback.PlaybackStatus() {
            info.is_playing =
                status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
        }
        if let Ok(rate_ref) = playback.PlaybackRate() {
            if let Ok(rate) = rate_ref.Value() {
                if rate.is_finite() && rate > 0.0 {
                    info.playback_rate = rate.clamp(0.25, 4.0);
                }
            }
        }
    }

    if let Ok(timeline) = session.GetTimelineProperties() {
        let pos_secs = timeline
            .Position()
            .map(|p| (p.Duration as f64) / 10_000_000.0)
            .unwrap_or(0.0);
        let end_secs = timeline
            .EndTime()
            .map(|e| (e.Duration as f64) / 10_000_000.0)
            .unwrap_or(0.0);
        info.duration_secs = end_secs.max(0.0);

        let now = std::time::SystemTime::now();
        let now_dur = now.duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
        let now_ms = now_dur.as_millis() as u64;
        let mut adjusted_pos = pos_secs;

        if info.is_playing {
            if let Ok(updated) = timeline.LastUpdatedTime() {
                let now_ft = (now_dur.as_secs() as i64 + 11_644_473_600) * 10_000_000
                    + (now_dur.subsec_nanos() as i64) / 100;
                let delta_ticks = now_ft - updated.UniversalTime;
                if delta_ticks > 0 {
                    let delta_secs = (delta_ticks as f64) / 10_000_000.0;
                    if delta_secs < 600.0 {
                        adjusted_pos += delta_secs * info.playback_rate;
                    }
                }
            }
        }

        info.position_secs = if info.duration_secs > 0.0 {
            adjusted_pos.clamp(0.0, info.duration_secs)
        } else {
            adjusted_pos.max(0.0)
        };
        info.position_updated_ms = now_ms;
    }

    if let Ok(props) = session
        .TryGetMediaPropertiesAsync()
        .and_then(|op| op.get())
    {
        info.title = props.Title().map(|s| s.to_string()).unwrap_or_default();
        info.artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
        info.album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
        let cache_key = format!("{}|{}", info.title.trim().to_lowercase(), info.artist.trim().to_lowercase());
        let (thumb, accent) = read_thumbnail_cached(&cache_key, &props);
        info.thumbnail_data_url = thumb;
        info.artwork_accent_hex = accent;
    }

    info.source_platform = detect_source_platform(&info.source_app, &info.title);

    info
}

#[cfg(not(windows))]
pub fn get_current_media() -> MediaInfo {
    MediaInfo::default()
}

#[cfg(windows)]
pub fn media_action(action: &str) -> Result<bool, String> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;

    let mgr = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.get())
        .map_err(|e| format!("SMTC manager unavailable: {e}"))?;
    let session = mgr
        .GetCurrentSession()
        .map_err(|e| format!("No active media session: {e}"))?;

    let ok = match action {
        "toggle" => session
            .TryTogglePlayPauseAsync()
            .and_then(|op| op.get())
            .unwrap_or(false),
        "next" => session
            .TrySkipNextAsync()
            .and_then(|op| op.get())
            .unwrap_or(false),
        "prev" => session
            .TrySkipPreviousAsync()
            .and_then(|op| op.get())
            .unwrap_or(false),
        "play" => session
            .TryPlayAsync()
            .and_then(|op| op.get())
            .unwrap_or(false),
        "pause" => session
            .TryPauseAsync()
            .and_then(|op| op.get())
            .unwrap_or(false),
        _ => return Err(format!("Unknown media action: {action}")),
    };
    Ok(ok)
}

#[cfg(not(windows))]
pub fn media_action(_action: &str) -> Result<bool, String> {
    Ok(false)
}

#[cfg(windows)]
pub fn seek_media(position_secs: f64) -> Result<bool, String> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;

    let mgr = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.get())
        .map_err(|e| format!("SMTC manager unavailable: {e}"))?;
    let session = mgr
        .GetCurrentSession()
        .map_err(|e| format!("No active media session: {e}"))?;

    let ticks = (position_secs.max(0.0) * 10_000_000.0).round() as i64;
    let ok = session
        .TryChangePlaybackPositionAsync(ticks)
        .and_then(|op| op.get())
        .unwrap_or(false);
    Ok(ok)
}

#[cfg(not(windows))]
pub fn seek_media(_position_secs: f64) -> Result<bool, String> {
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn platform_detection_from_id() {
        assert_eq!(detect_source_platform_from_id("Spotify.exe"), "spotify");
        assert_eq!(
            detect_source_platform_from_id("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App"),
            "apple-music"
        );
        assert_eq!(detect_source_platform_from_id("YouTubeMusic.exe"), "youtube-music");
        assert_eq!(detect_source_platform_from_id("vlc.exe"), "vlc");
        assert_eq!(detect_source_platform_from_id("RandomApp.exe"), "");
    }

    #[test]
    fn vibrant_accent_lifts_dark_saturated_color() {
        let hex = vibrant_accent_from_rgb([18, 42, 160]);
        assert!(hex.starts_with('#') && hex.len() == 7);
        let r = u8::from_str_radix(&hex[1..3], 16).unwrap() as f32;
        let g = u8::from_str_radix(&hex[3..5], 16).unwrap() as f32;
        let b = u8::from_str_radix(&hex[5..7], 16).unwrap() as f32;
        let lum = 0.299 * r + 0.587 * g + 0.114 * b;
        assert!(lum >= 165.0, "expected readable luminance, got {lum} for {hex}");
        assert!(b > r && b > g, "expected blue hue preserved, got {hex}");
    }

    #[test]
    fn vibrant_accent_monochrome_uses_crisp_silver() {
        assert_eq!(vibrant_accent_from_rgb([80, 82, 84]), "#E8EEF5");
        assert_eq!(vibrant_accent_from_rgb([15, 15, 15]), "#E8EEF5");
    }
}
