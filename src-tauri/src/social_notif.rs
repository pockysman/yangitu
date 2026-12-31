use crate::config::YangituConfig;
use serde::Serialize;
use std::collections::HashSet;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct SocialNotifEvent {
    pub id: String,
    pub kind: String, // "whatsapp" | "message" | "call"
    pub app: String,  // "whatsapp" | "discord" | "telegram" | "line" | "phone"
    pub sender: String,
    pub body: String,
    pub subtitle: String,
    pub avatar_data_url: Option<String>,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct NotifHistoryItem {
    pub id: String,
    pub app: String,
    pub app_label: String,
    pub kind: String, // "whatsapp" | "call" | "app" | "system"
    pub sender: String,
    pub body: String,
    pub avatar_data_url: Option<String>,
    pub timestamp_ms: u64,
}

pub fn push_history_item(
    app: &AppHandle,
    store: &Arc<Mutex<Vec<NotifHistoryItem>>>,
    item: NotifHistoryItem,
) {
    let snapshot = if let Ok(mut g) = store.lock() {
        g.retain(|x| x.id != item.id);
        g.insert(0, item);
        if g.len() > 30 {
            g.truncate(30);
        }
        g.clone()
    } else {
        return;
    };
    let _ = app.emit("yangitu:notif-history-updated", snapshot);
}

fn infer_app_from_toast_xml(xml: &str) -> (&'static str, &'static str) {
    let lower = xml.to_lowercase();
    if lower.contains("whatsapp") || lower.contains("@lid") || lower.contains("@s.whatsapp.net") {
        ("whatsapp", "WhatsApp")
    } else if lower.contains("discord") {
        ("discord", "Discord")
    } else if lower.contains("telegram") {
        ("telegram", "Telegram")
    } else if lower.contains("naver.line") || lower.contains("linecorp") || lower.contains("jp.naver") || lower.contains("line://") {
        ("line", "LINE")
    } else if lower.contains("outlook") || lower.contains("mail") {
        ("mail", "Mail")
    } else if lower.contains("chrome") {
        ("chrome", "Chrome")
    } else if lower.contains("edge") || lower.contains("msedge") {
        ("edge", "Edge")
    } else if lower.contains("spotify") {
        ("spotify", "Spotify")
    } else if lower.contains("slack") {
        ("slack", "Slack")
    } else if lower.contains("ms-phone") || lower.contains("yourphone") {
        ("phone", "Phone")
    } else {
        ("system", "Notification")
    }
}

pub fn parse_any_toast_for_history(xml: &str) -> Option<NotifHistoryItem> {
    if let Some(ev) = parse_toast_xml(xml) {
        let app_label = match ev.app.as_str() {
            "whatsapp" => "WhatsApp",
            "discord" => "Discord",
            "telegram" => "Telegram",
            "line" => "LINE",
            _ => "Phone",
        };
        return Some(NotifHistoryItem {
            id: ev.id,
            app: ev.app,
            app_label: app_label.to_string(),
            kind: ev.kind,
            sender: ev.sender,
            body: ev.body,
            avatar_data_url: ev.avatar_data_url,
            timestamp_ms: ev.timestamp_ms,
        });
    }

    let lower = xml.to_lowercase();
    if !lower.contains("<toast") {
        return None;
    }
    let texts = extract_tag_texts(xml, "text");
    let sender = texts.first()?.trim().to_string();
    if sender.is_empty() {
        return None;
    }
    let body = texts
        .iter()
        .skip(1)
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let (app, app_label) = infer_app_from_toast_xml(xml);
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let hash = fnv1a_hash(xml.as_bytes());
    let avatar_data_url = load_avatar_data_url(extract_avatar_src(xml));

    Some(NotifHistoryItem {
        id: format!("ntf-{hash:x}"),
        app: app.to_string(),
        app_label: app_label.to_string(),
        kind: if app == "system" { "system" } else { "app" }.to_string(),
        sender,
        body,
        avatar_data_url,
        timestamp_ms: now_ms,
    })
}

fn fnv1a_hash(data: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in data {
        hash ^= b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn decode_xml_entities(input: &str) -> String {
    let mut out = input
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
        .replace("&#x27;", "'");
    // Decode basic numeric entities &#NN;
    while let Some(start) = out.find("&#") {
        let Some(rel_end) = out[start..].find(';') else {
            break;
        };
        let end = start + rel_end;
        let code_str = &out[start + 2..end];
        let parsed = if let Some(hex) = code_str.strip_prefix('x').or_else(|| code_str.strip_prefix('X')) {
            u32::from_str_radix(hex, 16).ok()
        } else {
            code_str.parse::<u32>().ok()
        };
        if let Some(ch) = parsed.and_then(char::from_u32) {
            out.replace_range(start..=end, &ch.to_string());
        } else {
            break;
        }
    }
    out
}

fn extract_tag_texts(xml: &str, tag: &str) -> Vec<String> {
    let open_pat = format!("<{tag}");
    let close_pat = format!("</{tag}>");
    let mut results = Vec::new();
    let mut pos = 0;

    while let Some(rel) = xml[pos..].find(&open_pat) {
        let start = pos + rel;
        let after = start + open_pat.len();
        if let Some(next_ch) = xml[after..].chars().next() {
            if !next_ch.is_whitespace() && next_ch != '>' && next_ch != '/' {
                pos = after;
                continue;
            }
        }
        let Some(gt_rel) = xml[after..].find('>') else {
            break;
        };
        let gt = after + gt_rel;
        if gt > 0 && xml.as_bytes()[gt - 1] == b'/' {
            pos = gt + 1;
            continue;
        }
        let content_start = gt + 1;
        let Some(close_rel) = xml[content_start..].find(&close_pat) else {
            break;
        };
        let content_end = content_start + close_rel;
        let raw = xml[content_start..content_end].trim();
        let decoded = decode_xml_entities(raw).trim().to_string();
        if !decoded.is_empty() {
            results.push(decoded);
        }
        pos = content_end + close_pat.len();
    }
    results
}

fn extract_attr(tag_slice: &str, attr_name: &str) -> Option<String> {
    let pat = format!("{attr_name}=\"");
    let start = tag_slice.find(&pat)? + pat.len();
    let end = start + tag_slice[start..].find('"')?;
    Some(decode_xml_entities(&tag_slice[start..end]))
}

fn extract_avatar_src(xml: &str) -> Option<String> {
    let mut pos = 0;
    let mut fallback: Option<String> = None;
    while let Some(rel) = xml[pos..].find("<image") {
        let start = pos + rel;
        let Some(gt_rel) = xml[start..].find('>') else {
            break;
        };
        let tag = &xml[start..=start + gt_rel];
        pos = start + gt_rel + 1;
        let Some(src) = extract_attr(tag, "src") else {
            continue;
        };
        if src.trim().is_empty() {
            continue;
        }
        if tag.contains("appLogoOverride") {
            return Some(src);
        }
        if fallback.is_none() && !tag.contains("placement=\"hero\"") {
            fallback = Some(src);
        }
    }
    fallback
}

fn load_avatar_data_url(src: Option<String>) -> Option<String> {
    let raw = src?;
    let trimmed = raw.trim();
    let path_str = if let Some(rest) = trimmed.strip_prefix("file:///") {
        let mut s = rest.replace('/', "\\");
        // Basic percent-decode for spaces & unicode
        while let Some(i) = s.find('%') {
            if i + 2 < s.len() {
                if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                    s.replace_range(i..i + 3, &(b as char).to_string());
                    continue;
                }
            }
            break;
        }
        s
    } else if trimmed.len() > 2 && trimmed.as_bytes()[1] == b':' {
        trimmed.to_string()
    } else {
        return None;
    };

    let bytes = std::fs::read(&path_str).ok()?;
    let img = image::load_from_memory(&bytes).ok()?;
    let small = img
        .resize_to_fill(72, 72, image::imageops::FilterType::Triangle)
        .to_rgb8();
    let mut out = Vec::with_capacity(4 * 1024);
    let mut enc = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 80);
    enc.encode_image(&small).ok()?;
    use base64::engine::general_purpose::STANDARD as BASE64;
    use base64::Engine;
    Some(format!("data:image/jpeg;base64,{}", BASE64.encode(out)))
}

pub fn parse_toast_xml(xml: &str) -> Option<SocialNotifEvent> {
    let lower = xml.to_lowercase();
    if !lower.contains("<toast") {
        return None;
    }

    let is_whatsapp = lower.contains("msg%3a")
        || lower.contains("msg:")
        || lower.contains("@lid")
        || lower.contains("@s.whatsapp.net")
        || lower.contains("@g.us")
        || lower.contains("whatsapp");
    let is_discord = lower.contains("discord");
    let is_telegram = lower.contains("telegram") || lower.contains("tg://");
    let is_line = lower.contains("naver.line")
        || lower.contains("linecorp")
        || lower.contains("jp.naver")
        || lower.contains("line://")
        || lower.contains("line_notification");

    let is_video_call = lower.contains("videocall")
        || lower.contains("video call")
        || lower.contains("panggilan video");

    let is_call = lower.contains("scenario=\"incomingcall\"")
        || lower.contains("action=acceptcall")
        || lower.contains("action=declinecall")
        || lower.contains("voicecall")
        || is_video_call
        || lower.contains("incoming voice call")
        || lower.contains("incoming call")
        || lower.contains("panggilan masuk")
        || lower.contains("panggilan suara")
        || (lower.contains("ms-phone:") && lower.contains("call"))
        || (lower.contains("yourphone") && lower.contains("call"));

    if !is_whatsapp && !is_discord && !is_telegram && !is_line && !is_call {
        return None;
    }

    let texts = extract_tag_texts(xml, "text");
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let hash = fnv1a_hash(xml.as_bytes());
    let avatar_data_url = load_avatar_data_url(extract_avatar_src(xml));

    if is_call {
        let sender = texts
            .first()
            .cloned()
            .unwrap_or_else(|| "Incoming Call".to_string());
        let app = if is_whatsapp {
            "whatsapp"
        } else if is_discord {
            "discord"
        } else if is_telegram {
            "telegram"
        } else if is_line {
            "line"
        } else {
            "phone"
        };
        let subtitle = match app {
            "whatsapp" if is_video_call => "WhatsApp Video".to_string(),
            "whatsapp" => "WhatsApp".to_string(),
            "discord" => "Discord Call".to_string(),
            "telegram" => "Telegram Call".to_string(),
            "line" => "LINE Call".to_string(),
            _ => "mobile".to_string(),
        };
        Some(SocialNotifEvent {
            id: format!("call-{hash:x}"),
            kind: "call".to_string(),
            app: app.to_string(),
            sender,
            body: texts.get(1).cloned().unwrap_or_default(),
            subtitle,
            avatar_data_url,
            timestamp_ms: now_ms,
        })
    } else if is_whatsapp {
        let sender = texts
            .first()
            .cloned()
            .unwrap_or_else(|| "WhatsApp".to_string());
        let body = texts.get(1).cloned().unwrap_or_default();
        // Skip empty/system sync WhatsApp toasts with no text
        if sender.eq_ignore_ascii_case("whatsapp") && body.is_empty() {
            return None;
        }
        Some(SocialNotifEvent {
            id: format!("wa-{hash:x}"),
            kind: "whatsapp".to_string(),
            app: "whatsapp".to_string(),
            sender,
            body,
            subtitle: "now".to_string(),
            avatar_data_url,
            timestamp_ms: now_ms,
        })
    } else {
        let (app, label) = if is_discord {
            ("discord", "Discord")
        } else if is_telegram {
            ("telegram", "Telegram")
        } else {
            ("line", "LINE")
        };
        let sender = texts
            .first()
            .cloned()
            .unwrap_or_else(|| label.to_string());
        let body = texts
            .iter()
            .skip(1)
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join(" ");
        if sender.eq_ignore_ascii_case(label) && body.is_empty() {
            return None;
        }
        Some(SocialNotifEvent {
            id: format!("{app}-{hash:x}"),
            kind: "message".to_string(),
            app: app.to_string(),
            sender,
            body,
            subtitle: "now".to_string(),
            avatar_data_url,
            timestamp_ms: now_ms,
        })
    }
}

fn extract_toast_blocks(bytes: &[u8]) -> Vec<Vec<u8>> {
    let start_pat = b"<toast";
    let end_pat = b"</toast>";
    let mut blocks = Vec::new();
    let mut pos = 0usize;

    while pos + start_pat.len() < bytes.len() {
        let Some(rel) = bytes[pos..]
            .windows(start_pat.len())
            .position(|w| w == start_pat)
        else {
            break;
        };
        let start = pos + rel;
        let search_end = (start + 16_384).min(bytes.len());
        if let Some(end_rel) = bytes[start..search_end]
            .windows(end_pat.len())
            .position(|w| w == end_pat)
        {
            let end = start + end_rel + end_pat.len();
            blocks.push(bytes[start..end].to_vec());
            pos = end;
        } else {
            pos = start + start_pat.len();
        }
    }
    blocks
}

#[cfg(windows)]
fn read_file_shared(path: &std::path::Path) -> Option<Vec<u8>> {
    use std::fs::OpenOptions;
    use std::io::Read;
    use std::os::windows::fs::OpenOptionsExt;
    const FILE_SHARE_READ: u32 = 0x1;
    const FILE_SHARE_WRITE: u32 = 0x2;
    const FILE_SHARE_DELETE: u32 = 0x4;

    let mut file = OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE)
        .open(path)
        .ok()?;
    let meta = file.metadata().ok()?;
    if meta.len() > 32 * 1024 * 1024 {
        return None;
    }
    let mut buf = Vec::with_capacity(meta.len() as usize);
    file.read_to_end(&mut buf).ok()?;
    Some(buf)
}

#[cfg(windows)]
pub fn spawn_social_notif_watcher(
    app: AppHandle,
    cfg_arc: Arc<Mutex<YangituConfig>>,
    history_arc: Arc<Mutex<Vec<NotifHistoryItem>>>,
) {
    let Some(local) = dirs::data_local_dir() else {
        return;
    };
    let db_path = local
        .join("Microsoft")
        .join("Windows")
        .join("Notifications")
        .join("wpndatabase.db");
    let wal_path = local
        .join("Microsoft")
        .join("Windows")
        .join("Notifications")
        .join("wpndatabase.db-wal");

    std::thread::spawn(move || {
        let mut seen: HashSet<u64> = HashSet::new();

        // Seed existing toasts so historical notifications NEVER fire banners on startup
        for p in [&db_path, &wal_path] {
            if let Some(bytes) = read_file_shared(p) {
                for blk in extract_toast_blocks(&bytes) {
                    seen.insert(fnv1a_hash(&blk));
                }
            }
        }

        let mut last_sig: (u64, u64) = (0, 0);
        loop {
            let (wa_on, dc_on, tg_on, ln_on, call_on, turbo) = cfg_arc
                .lock()
                .map(|c| {
                    let n = &c.notifications;
                    (
                        n.whatsapp.enabled && c.notch.show_whatsapp_hud,
                        n.discord.enabled && c.notch.show_whatsapp_hud,
                        n.telegram.enabled && c.notch.show_whatsapp_hud,
                        n.line.enabled && c.notch.show_whatsapp_hud,
                        n.calls.enabled && c.notch.show_call_hud,
                        c.turbo_mode,
                    )
                })
                .unwrap_or((true, true, true, true, true, false));
            let sleep_ms = if turbo { 1100 } else { 650 };
            std::thread::sleep(Duration::from_millis(sleep_ms));

            let wal_len = std::fs::metadata(&wal_path).map(|m| m.len()).unwrap_or(0);
            let db_len = std::fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);
            let sig = (wal_len, db_len);
            if sig == last_sig {
                continue;
            }
            last_sig = sig;

            for p in [&wal_path, &db_path] {
                let Some(bytes) = read_file_shared(p) else {
                    continue;
                };
                for blk in extract_toast_blocks(&bytes) {
                    let h = fnv1a_hash(&blk);
                    if !seen.insert(h) {
                        continue;
                    }
                    let xml = String::from_utf8_lossy(&blk);
                    // Always record into Notification History (all apps!)
                    if let Some(hist) = parse_any_toast_for_history(&xml) {
                        push_history_item(&app, &history_arc, hist);
                    }
                    // Emit live Dynamic Island banner according to per-app Notification rules
                    if let Some(ev) = parse_toast_xml(&xml) {
                        let allowed = match ev.kind.as_str() {
                            "call" => call_on,
                            "whatsapp" => wa_on,
                            "message" => match ev.app.as_str() {
                                "discord" => dc_on,
                                "telegram" => tg_on,
                                "line" => ln_on,
                                _ => wa_on,
                            },
                            _ => false,
                        };
                        if allowed {
                            let _ = app.emit("yangitu:social-notif", ev);
                        }
                    }
                }
            }

            if seen.len() > 2000 {
                seen.clear();
                for p in [&db_path, &wal_path] {
                    if let Some(bytes) = read_file_shared(p) {
                        for blk in extract_toast_blocks(&bytes) {
                            seen.insert(fnv1a_hash(&blk));
                        }
                    }
                }
            }
        }
    });
}

#[cfg(not(windows))]
pub fn spawn_social_notif_watcher(
    _app: AppHandle,
    _cfg_arc: Arc<Mutex<YangituConfig>>,
    _history_arc: Arc<Mutex<Vec<NotifHistoryItem>>>,
) {
}

#[cfg(windows)]
pub fn focus_social_app(app_kind: &str) -> Result<(), String> {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextW, IsWindowVisible, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };

    struct Finder {
        needles: Vec<&'static str>,
        found: Option<HWND>,
    }

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let st = &mut *(lparam.0 as *mut Finder);
        let mut buf = [0u16; 128];
        let len = GetWindowTextW(hwnd, &mut buf);
        if len > 0 {
            let t = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
            if st.needles.iter().any(|n| t.contains(n)) {
                st.found = Some(hwnd);
                return BOOL(0);
            }
        }
        BOOL(1)
    }

    let lower_kind = app_kind.to_lowercase();
    let needles: Vec<&'static str> = match lower_kind.as_str() {
        "phone" => vec!["phone link", "yourphone", "your phone"],
        "whatsapp" => vec!["whatsapp"],
        "discord" => vec!["discord"],
        "telegram" => vec!["telegram"],
        "line" => vec!["line"],
        "mail" | "outlook" => vec!["outlook", "mail"],
        "chrome" => vec!["chrome"],
        "edge" => vec!["edge"],
        "spotify" => vec!["spotify"],
        "slack" => vec!["slack"],
        _ => return Ok(()),
    };
    let mut finder = Finder { needles, found: None };
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut finder as *mut _ as isize));
        if let Some(hwnd) = finder.found {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let _ = SetForegroundWindow(hwnd);
            return Ok(());
        }
    }
    if lower_kind == "phone" {
        crate::win32_shell::shell_open("ms-phone:", &[])
    } else if lower_kind == "whatsapp" {
        crate::win32_shell::shell_open("whatsapp:", &[])
    } else if lower_kind == "discord" {
        crate::win32_shell::shell_open("discord:", &[])
    } else if lower_kind == "telegram" {
        crate::win32_shell::shell_open("tg:", &[])
    } else if lower_kind == "line" {
        crate::win32_shell::shell_open("line:", &[])
    } else {
        Ok(())
    }
}

#[cfg(not(windows))]
pub fn focus_social_app(_app_kind: &str) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_whatsapp_message_toast() {
        let xml = r#"<toast launch="action=Click&amp;key=msg%3Afalse_31198675992710%40lid_AC0E7D9D3222B69F80517468FBDDA29F&amp;tag=31198675992710%40lid"><visual><binding template="ToastGeneric"><text>Craig Federighi</text><text>Hey! Liking the new update?</text><image placement="appLogoOverride" hint-crop="circle" src="file:///C:/nonexistent.png"/></binding></visual></toast>"#;
        let ev = parse_toast_xml(xml).expect("should parse WhatsApp toast");
        assert_eq!(ev.kind, "whatsapp");
        assert_eq!(ev.app, "whatsapp");
        assert_eq!(ev.sender, "Craig Federighi");
        assert_eq!(ev.body, "Hey! Liking the new update?");
        assert_eq!(ev.subtitle, "now");
    }

    #[test]
    fn parses_incoming_call_toast() {
        let xml = r#"<toast scenario="incomingCall" launch="action=AcceptCall"><visual><binding template="ToastGeneric"><text>Salman ismail</text><text>Incoming voice call</text></binding></visual></toast>"#;
        let ev = parse_toast_xml(xml).expect("should parse call toast");
        assert_eq!(ev.kind, "call");
        assert_eq!(ev.app, "phone");
        assert_eq!(ev.sender, "Salman ismail");
        assert_eq!(ev.subtitle, "mobile");
    }

    #[test]
    fn parses_discord_telegram_line_toasts() {
        let dc = r#"<toast launch="discord://channels/1/2"><visual><binding template="ToastGeneric"><text>Alex (#general)</text><text>Join voice chat!</text></binding></visual></toast>"#;
        let ev_dc = parse_toast_xml(dc).expect("should parse Discord toast");
        assert_eq!(ev_dc.kind, "message");
        assert_eq!(ev_dc.app, "discord");
        assert_eq!(ev_dc.sender, "Alex (#general)");
        assert_eq!(ev_dc.body, "Join voice chat!");

        let tg = r#"<toast launch="tg://resolve?domain=bob"><visual><binding template="ToastGeneric"><text>Bob</text><text>Sent a photo</text></binding></visual></toast>"#;
        let ev_tg = parse_toast_xml(tg).expect("should parse Telegram toast");
        assert_eq!(ev_tg.kind, "message");
        assert_eq!(ev_tg.app, "telegram");
        assert_eq!(ev_tg.sender, "Bob");

        let ln = r#"<toast launch="line://msg/text/hi"><visual><binding template="ToastGeneric"><text>Siti</text><text>Otw sekarang</text></binding></visual></toast>"#;
        let ev_ln = parse_toast_xml(ln).expect("should parse LINE toast");
        assert_eq!(ev_ln.kind, "message");
        assert_eq!(ev_ln.app, "line");
        assert_eq!(ev_ln.sender, "Siti");
        assert_eq!(ev_ln.body, "Otw sekarang");
    }
}
