use crate::config::YangituConfig;
use crate::social_notif::{push_history_item, NotifHistoryItem};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, RgbaImage};
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct ScreenshotEvent {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub file_path: Option<String>,
    pub preview_data_url: String,
    pub timestamp_ms: u64,
}

pub fn is_screenshot_filename(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.ends_with(".png") || lower.ends_with(".jpg") || lower.ends_with(".jpeg")
}

pub fn encode_preview_jpeg(img: &DynamicImage) -> Option<String> {
    let thumb = img.resize_to_fill(128, 76, FilterType::Triangle).to_rgb8();
    let mut out = Vec::with_capacity(6 * 1024);
    let mut enc = JpegEncoder::new_with_quality(&mut out, 78);
    enc.encode_image(&thumb).ok()?;
    Some(format!("data:image/jpeg;base64,{}", BASE64.encode(out)))
}

fn screenshot_dirs() -> Vec<PathBuf> {
    let mut dirs_out = Vec::new();
    if let Some(pic) = dirs::picture_dir() {
        let s = pic.join("Screenshots");
        if s.exists() {
            dirs_out.push(s);
        }
    }
    if let Ok(home) = std::env::var("USERPROFILE") {
        let onedrive = PathBuf::from(home)
            .join("OneDrive")
            .join("Pictures")
            .join("Screenshots");
        if onedrive.exists() && !dirs_out.contains(&onedrive) {
            dirs_out.push(onedrive);
        }
    }
    dirs_out
}

pub fn default_screenshots_dir() -> PathBuf {
    screenshot_dirs()
        .into_iter()
        .next()
        .or_else(|| dirs::picture_dir().map(|p| p.join("Screenshots")))
        .unwrap_or_else(|| PathBuf::from("."))
}

fn find_newest_recent_file(dirs_list: &[PathBuf], max_age_secs: u64) -> Option<PathBuf> {
    let mut best: Option<(SystemTime, PathBuf)> = None;
    let now = SystemTime::now();
    for dir in dirs_list {
        let Ok(rd) = std::fs::read_dir(dir) else {
            continue;
        };
        for entry in rd.flatten() {
            let path = entry.path();
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            if !is_screenshot_filename(name) {
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            let Ok(mtime) = meta.modified() else {
                continue;
            };
            if let Ok(age) = now.duration_since(mtime) {
                if age.as_secs() <= max_age_secs {
                    if best.as_ref().map(|(t, _)| mtime > *t).unwrap_or(true) {
                        best = Some((mtime, path));
                    }
                }
            }
        }
    }
    best.map(|(_, p)| p)
}

#[cfg(windows)]
fn clipboard_seq() -> u32 {
    unsafe { windows::Win32::System::DataExchange::GetClipboardSequenceNumber() }
}

#[cfg(not(windows))]
fn clipboard_seq() -> u32 {
    0
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn emit_screenshot(
    app: &AppHandle,
    history_arc: &Arc<Mutex<Vec<NotifHistoryItem>>>,
    preview_data_url: String,
    file_path: Option<PathBuf>,
    subtitle: String,
) {
    let ts = now_ms();
    let id = format!("ss-{ts}");
    let fp_str = file_path.as_ref().map(|p| p.to_string_lossy().to_string());
    let ev = ScreenshotEvent {
        id: id.clone(),
        title: "Screenshot Saved".to_string(),
        subtitle: subtitle.clone(),
        file_path: fp_str,
        preview_data_url: preview_data_url.clone(),
        timestamp_ms: ts,
    };
    push_history_item(
        app,
        history_arc,
        NotifHistoryItem {
            id,
            app: "system".to_string(),
            app_label: "Screenshot".to_string(),
            kind: "app".to_string(),
            sender: "Screenshot Saved".to_string(),
            body: subtitle,
            avatar_data_url: Some(preview_data_url),
            timestamp_ms: ts,
        },
    );
    let _ = app.emit("yangitu:screenshot-notif", ev);
}

#[cfg(windows)]
pub fn spawn_screenshot_watcher(
    app: AppHandle,
    cfg_arc: Arc<Mutex<YangituConfig>>,
    history_arc: Arc<Mutex<Vec<NotifHistoryItem>>>,
) {
    std::thread::spawn(move || {
        let mut seen_files: HashSet<String> = HashSet::new();
        let dirs_list = screenshot_dirs();
        for dir in &dirs_list {
            if let Ok(rd) = std::fs::read_dir(dir) {
                for entry in rd.flatten() {
                    let p = entry.path();
                    if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                        if is_screenshot_filename(name) {
                            seen_files.insert(p.to_string_lossy().to_lowercase());
                        }
                    }
                }
            }
        }

        let mut last_seq = clipboard_seq();
        let mut last_emit_at: Option<Instant> = None;

        loop {
            let (enabled, turbo) = cfg_arc
                .lock()
                .map(|c| (c.notch.enabled && c.notch.show_screenshot_hud, c.turbo_mode))
                .unwrap_or((true, false));
            std::thread::sleep(Duration::from_millis(if turbo { 750 } else { 420 }));

            if !enabled {
                last_seq = clipboard_seq();
                continue;
            }

            // Track A: New screenshot file in Pictures\Screenshots
            let active_dirs = screenshot_dirs();
            for dir in &active_dirs {
                let Ok(rd) = std::fs::read_dir(dir) else {
                    continue;
                };
                for entry in rd.flatten() {
                    let path = entry.path();
                    let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                        continue;
                    };
                    if !is_screenshot_filename(name) {
                        continue;
                    }
                    let key = path.to_string_lossy().to_lowercase();
                    if !seen_files.insert(key) {
                        continue;
                    }
                    // Wait briefly for Snipping Tool to finish flushing PNG bytes
                    std::thread::sleep(Duration::from_millis(200));
                    let Ok(bytes) = std::fs::read(&path) else {
                        continue;
                    };
                    let Ok(img) = image::load_from_memory(&bytes) else {
                        continue;
                    };
                    let Some(preview) = encode_preview_jpeg(&img) else {
                        continue;
                    };
                    last_emit_at = Some(Instant::now());
                    emit_screenshot(
                        &app,
                        &history_arc,
                        preview,
                        Some(path.clone()),
                        name.to_string(),
                    );
                }
            }

            // Track B: Clipboard image (Win+Shift+S / PrintScreen copy to clipboard)
            let seq = clipboard_seq();
            if seq != last_seq && seq != 0 {
                last_seq = seq;
                let recently_emitted = last_emit_at
                    .map(|t| t.elapsed() < Duration::from_millis(2200))
                    .unwrap_or(false);
                if recently_emitted {
                    continue;
                }
                std::thread::sleep(Duration::from_millis(140));
                if let Ok(mut cb) = arboard::Clipboard::new() {
                    if let Ok(img_data) = cb.get_image() {
                        let w = img_data.width as u32;
                        let h = img_data.height as u32;
                        if w >= 80 && h >= 80 {
                            if let Some(rgba) =
                                RgbaImage::from_raw(w, h, img_data.bytes.into_owned())
                            {
                                let dyn_img = DynamicImage::ImageRgba8(rgba);
                                if let Some(preview) = encode_preview_jpeg(&dyn_img) {
                                    let linked_file = find_newest_recent_file(&active_dirs, 3);
                                    let sub = linked_file
                                        .as_ref()
                                        .and_then(|p| p.file_name())
                                        .and_then(|n| n.to_str())
                                        .map(|s| s.to_string())
                                        .unwrap_or_else(|| format!("{w}×{h} • Clipboard"));
                                    last_emit_at = Some(Instant::now());
                                    emit_screenshot(
                                        &app,
                                        &history_arc,
                                        preview,
                                        linked_file,
                                        sub,
                                    );
                                }
                            }
                        }
                    }
                }
            }
        }
    });
}

#[cfg(not(windows))]
pub fn spawn_screenshot_watcher(
    _app: AppHandle,
    _cfg_arc: Arc<Mutex<YangituConfig>>,
    _history_arc: Arc<Mutex<Vec<NotifHistoryItem>>>,
) {
}

pub fn open_screenshot_path(file_path: Option<String>) -> Result<(), String> {
    if let Some(p) = file_path {
        if !p.trim().is_empty() && Path::new(&p).exists() {
            return crate::win32_shell::shell_open(&p, &[]);
        }
    }
    let dir = default_screenshots_dir();
    crate::win32_shell::shell_open(&dir.to_string_lossy(), &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn screenshot_filename_filter() {
        assert!(is_screenshot_filename("Screenshot 2026-12-30.png"));
        assert!(is_screenshot_filename("capture.JPG"));
        assert!(is_screenshot_filename("snip.jpeg"));
        assert!(!is_screenshot_filename("notes.txt"));
        assert!(!is_screenshot_filename("temp.tmp"));
    }

    #[test]
    fn preview_jpeg_encodes_cleanly() {
        let img = DynamicImage::ImageRgba8(RgbaImage::new(320, 200));
        let url = encode_preview_jpeg(&img).expect("should encode jpeg data url");
        assert!(url.starts_with("data:image/jpeg;base64,"));
        assert!(url.len() > 80);
    }
}
