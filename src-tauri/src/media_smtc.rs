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
    pub thumbnail_data_url: Option<String>,
    pub source_app: String,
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
            thumbnail_data_url: None,
            source_app: String::new(),
        }
    }
}

#[cfg(windows)]
fn read_thumbnail_data_url(
    props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> Option<String> {
    use windows::Storage::Streams::{Buffer, InputStreamOptions};

    let thumb_ref = props.Thumbnail().ok()?;
    let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > 2 * 1024 * 1024 {
        return None;
    }
    let buffer = Buffer::Create(size as u32).ok()?;
    let read_op = stream
        .ReadAsync(&buffer, size as u32, InputStreamOptions::None)
        .ok()?;
    let out_buf = read_op.get().ok()?;
    let reader = windows::Storage::Streams::DataReader::FromBuffer(&out_buf).ok()?;
    let len = out_buf.Length().ok()? as usize;
    let mut bytes = vec![0u8; len];
    reader.ReadBytes(&mut bytes).ok()?;

    let mime = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png"
    } else {
        "image/jpeg"
    };
    Some(format!("data:{};base64,{}", mime, BASE64.encode(bytes)))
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
    }

    if let Ok(timeline) = session.GetTimelineProperties() {
        if let Ok(pos) = timeline.Position() {
            info.position_secs = (pos.Duration as f64) / 10_000_000.0;
        }
        if let Ok(end) = timeline.EndTime() {
            info.duration_secs = (end.Duration as f64) / 10_000_000.0;
        }
    }

    if let Ok(props) = session
        .TryGetMediaPropertiesAsync()
        .and_then(|op| op.get())
    {
        info.title = props.Title().map(|s| s.to_string()).unwrap_or_default();
        info.artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
        info.album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
        info.thumbnail_data_url = read_thumbnail_data_url(&props);
    }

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
