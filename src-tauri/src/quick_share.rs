use serde::Serialize;
use std::io::{Read, Write};
use std::net::{TcpListener, UdpSocket};
use std::path::Path;
use std::sync::{Arc, Mutex, OnceLock};

#[derive(Debug, Clone, Serialize)]
pub struct QuickShareStatus {
    pub google_quick_share_path: Option<String>,
    pub lan_ip: Option<String>,
    pub active_share_url: Option<String>,
    pub active_share_file: Option<String>,
}

struct LanShareState {
    port: u16,
    file_path: String,
    file_name: String,
    url: String,
}

static LAN_SHARE: OnceLock<Arc<Mutex<Option<LanShareState>>>> = OnceLock::new();

fn share_state() -> &'static Arc<Mutex<Option<LanShareState>>> {
    LAN_SHARE.get_or_init(|| Arc::new(Mutex::new(None)))
}

pub fn detect_google_quick_share() -> Option<String> {
    let pf = std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into());
    let pf86 =
        std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| r"C:\Program Files (x86)".into());
    let local = std::env::var("LOCALAPPDATA").unwrap_or_default();

    let candidates = [
        format!(r"{}\Google\NearbyShare\nearby_share.exe", pf),
        format!(r"{}\Google\NearbyShare\nearby_share.exe", pf86),
        format!(r"{}\Google\NearbyShare\nearby_share.exe", local),
    ];

    candidates.into_iter().find(|p| Path::new(p).exists())
}

pub fn detect_lan_ipv4() -> Option<String> {
    let sock = UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("1.1.1.1:80").ok()?;
    let ip = sock.local_addr().ok()?.ip();
    if ip.is_ipv4() && !ip.is_loopback() {
        Some(ip.to_string())
    } else {
        Some("127.0.0.1".into())
    }
}

pub fn sanitize_url_filename(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    for b in name.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' => out.push(b as char),
            b' ' => out.push_str("%20"),
            _ => out.push('_'),
        }
    }
    if out.is_empty() {
        "file".into()
    } else {
        out
    }
}

pub fn launch_quick_share_app(file_path: Option<&str>) -> Result<String, String> {
    if let Some(exe) = detect_google_quick_share() {
        let mut cmd = std::process::Command::new(&exe);
        if let Some(fp) = file_path {
            if !fp.trim().is_empty() && Path::new(fp).exists() {
                cmd.arg(fp);
            }
        }
        cmd.spawn()
            .map_err(|e| format!("Failed to launch Google Quick Share: {e}"))?;
        return Ok("Google Quick Share".into());
    }

    crate::win32_shell::shell_open("ms-settings:nearbysharing", &[])?;
    Ok("Windows Nearby Sharing".into())
}

fn ensure_lan_server() -> Result<u16, String> {
    {
        let g = share_state().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(s) = g.as_ref() {
            return Ok(s.port);
        }
    }

    let listener = TcpListener::bind("0.0.0.0:0")
        .map_err(|e| format!("LAN share bind failed: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("LAN share addr failed: {e}"))?
        .port();

    let state_clone = share_state().clone();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let st = state_clone.clone();
            std::thread::spawn(move || {
                handle_http_client(stream, st);
            });
        }
    });

    Ok(port)
}

fn handle_http_client(
    mut stream: std::net::TcpStream,
    state: Arc<Mutex<Option<LanShareState>>>,
) {
    let mut req_buf = [0u8; 1024];
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(3)));
    let _ = stream.read(&mut req_buf);

    let active = state
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        .map(|s| (s.file_path.clone(), s.file_name.clone()));

    let Some((path, name)) = active else {
        let resp = b"HTTP/1.1 404 Not Found\r\nContent-Length: 16\r\nConnection: close\r\n\r\nNo active share.";
        let _ = stream.write_all(resp);
        return;
    };

    let Ok(mut file) = std::fs::File::open(&path) else {
        let resp = b"HTTP/1.1 404 Not Found\r\nContent-Length: 14\r\nConnection: close\r\n\r\nFile missing.\n";
        let _ = stream.write_all(resp);
        return;
    };

    let len = file.metadata().map(|m| m.len()).unwrap_or(0);
    let safe_hdr_name = name.replace('"', "_").replace('\r', "").replace('\n', "");
    let header = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=\"{safe_hdr_name}\"\r\nContent-Length: {len}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(header.as_bytes()).is_err() {
        return;
    }
    let _ = std::io::copy(&mut file, &mut stream);
    let _ = stream.flush();
}

pub fn start_lan_file_share(path: &str) -> Result<String, String> {
    let p = Path::new(path);
    if !p.exists() || !p.is_file() {
        return Err("Selected file does not exist".into());
    }
    let port = ensure_lan_server()?;
    let ip = detect_lan_ipv4().unwrap_or_else(|| "127.0.0.1".into());
    let file_name = p
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("shared-file")
        .to_string();
    let encoded = sanitize_url_filename(&file_name);
    let url = format!("http://{ip}:{port}/{encoded}");

    {
        let mut g = share_state().lock().unwrap_or_else(|e| e.into_inner());
        *g = Some(LanShareState {
            port,
            file_path: path.to_string(),
            file_name,
            url: url.clone(),
        });
    }

    Ok(url)
}

pub fn get_quick_share_status() -> QuickShareStatus {
    let (active_share_url, active_share_file) = share_state()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        .map(|s| (Some(s.url.clone()), Some(s.file_name.clone())))
        .unwrap_or((None, None));

    QuickShareStatus {
        google_quick_share_path: detect_google_quick_share(),
        lan_ip: detect_lan_ipv4(),
        active_share_url,
        active_share_file,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_filename_for_lan_url() {
        assert_eq!(sanitize_url_filename("My Photo (1).png"), "My%20Photo%20_1_.png");
        assert_eq!(sanitize_url_filename("report-2026_v2.pdf"), "report-2026_v2.pdf");
        assert_eq!(sanitize_url_filename(""), "file");
    }

    #[test]
    fn status_struct_initializes_cleanly() {
        let st = get_quick_share_status();
        // Either detected or None — must never panic
        assert!(st.lan_ip.is_none() || !st.lan_ip.unwrap().is_empty());
    }
}
