use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    pub download_url: String,
    pub release_notes: String,
    pub checked: bool,
    pub error: Option<String>,
}

impl Default for UpdateInfo {
    fn default() -> Self {
        Self {
            current_version: env!("CARGO_PKG_VERSION").to_string(),
            latest_version: String::new(),
            has_update: false,
            release_url: String::new(),
            download_url: String::new(),
            release_notes: String::new(),
            checked: false,
            error: None,
        }
    }
}

fn parse_semver(raw: &str) -> (u64, u64, u64) {
    let trimmed = raw.trim().trim_start_matches('v').trim_start_matches('V');
    let core = trimmed
        .split(|c| c == '-' || c == '+')
        .next()
        .unwrap_or(trimmed);
    let mut parts = core.split('.');
    let major = parts
        .next()
        .and_then(|s| s.trim().parse::<u64>().ok())
        .unwrap_or(0);
    let minor = parts
        .next()
        .and_then(|s| s.trim().parse::<u64>().ok())
        .unwrap_or(0);
    let patch = parts
        .next()
        .and_then(|s| s.trim().parse::<u64>().ok())
        .unwrap_or(0);
    (major, minor, patch)
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    let l = parse_semver(latest);
    let c = parse_semver(current);
    l > c
}

fn clean_version_tag(tag: &str) -> String {
    tag.trim()
        .trim_start_matches('v')
        .trim_start_matches('V')
        .to_string()
}

pub fn parse_release_json(raw: &str, current: &str) -> Option<UpdateInfo> {
    let val: serde_json::Value = serde_json::from_str(raw).ok()?;
    let rel = if val.is_array() {
        val.as_array()?.first()?
    } else {
        &val
    };

    let tag = rel
        .get("tag_name")
        .or_else(|| rel.get("name"))
        .and_then(|v| v.as_str())?;
    let latest_version = clean_version_tag(tag);
    if latest_version.is_empty() {
        return None;
    }

    let release_url = rel
        .get("html_url")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let mut download_url = String::new();
    if let Some(assets) = rel.get("assets").and_then(|v| v.as_array()) {
        for asset in assets {
            let name = asset
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_lowercase();
            if name.ends_with(".exe") {
                if let Some(url) = asset.get("browser_download_url").and_then(|v| v.as_str()) {
                    download_url = url.to_string();
                    break;
                }
            }
        }
    }
    if download_url.is_empty() {
        download_url = release_url.clone();
    }

    let notes_raw = rel
        .get("body")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let release_notes: String = notes_raw.chars().take(280).collect();

    Some(UpdateInfo {
        current_version: clean_version_tag(current),
        has_update: is_newer_version(&latest_version, current),
        latest_version,
        release_url,
        download_url,
        release_notes,
        checked: true,
        error: None,
    })
}

#[cfg(windows)]
fn github_get_json(path: &str, token: &str) -> Result<String, String> {
    use std::ffi::c_void;
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
        WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_STATUS_CODE,
    };

    let ua = HSTRING::from(format!("Yangitu/{} Updater", env!("CARGO_PKG_VERSION")));
    let host_h = HSTRING::from("api.github.com");
    let verb_h = HSTRING::from("GET");
    let path_h = HSTRING::from(path);

    let mut headers_str =
        "Accept: application/vnd.github+json\r\nX-GitHub-Api-Version: 2022-11-28\r\n".to_string();
    let tok = token.trim();
    if !tok.is_empty() {
        headers_str.push_str(&format!("Authorization: Bearer {tok}\r\n"));
    }
    let headers_h = HSTRING::from(headers_str);

    unsafe {
        let session = WinHttpOpen(
            PCWSTR(ua.as_ptr()),
            WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        );
        if session.is_null() {
            return Err("WinHttpOpen failed".into());
        }
        let _ = WinHttpSetTimeouts(session, 4000, 4000, 5000, 5000);

        let connect = WinHttpConnect(session, PCWSTR(host_h.as_ptr()), 443, 0);
        if connect.is_null() {
            let _ = WinHttpCloseHandle(session);
            return Err("WinHttpConnect failed".into());
        }

        let request = WinHttpOpenRequest(
            connect,
            PCWSTR(verb_h.as_ptr()),
            PCWSTR(path_h.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        );
        if request.is_null() {
            let _ = WinHttpCloseHandle(connect);
            let _ = WinHttpCloseHandle(session);
            return Err("WinHttpOpenRequest failed".into());
        }

        let sent = WinHttpSendRequest(request, Some(headers_h.as_wide()), None, 0, 0, 0).is_ok();
        let recv = sent && WinHttpReceiveResponse(request, std::ptr::null_mut()).is_ok();

        let mut status_code: u32 = 0;
        let mut status_size = std::mem::size_of::<u32>() as u32;
        if recv {
            let _ = WinHttpQueryHeaders(
                request,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                PCWSTR::null(),
                Some(&mut status_code as *mut _ as *mut c_void),
                &mut status_size,
                std::ptr::null_mut(),
            );
        }

        let mut body = Vec::new();
        if recv {
            loop {
                let mut avail: u32 = 0;
                if WinHttpQueryDataAvailable(request, &mut avail).is_err() || avail == 0 {
                    break;
                }
                let to_read = avail.min(65536);
                let mut chunk = vec![0u8; to_read as usize];
                let mut read: u32 = 0;
                if WinHttpReadData(
                    request,
                    chunk.as_mut_ptr() as *mut c_void,
                    to_read,
                    &mut read,
                )
                .is_err()
                    || read == 0
                {
                    break;
                }
                body.extend_from_slice(&chunk[..read as usize]);
                if body.len() > 512 * 1024 {
                    break;
                }
            }
        }

        let _ = WinHttpCloseHandle(request);
        let _ = WinHttpCloseHandle(connect);
        let _ = WinHttpCloseHandle(session);

        if !recv {
            return Err("Could not reach GitHub Releases".into());
        }
        if status_code >= 400 {
            return Err(format!("GitHub HTTP {status_code}"));
        }
        String::from_utf8(body).map_err(|e| format!("Invalid UTF-8: {e}"))
    }
}

#[cfg(not(windows))]
fn github_get_json(_path: &str, _token: &str) -> Result<String, String> {
    Err("Update check is Windows-only".into())
}

pub fn check_for_update(repo: &str, configured_token: &str) -> UpdateInfo {
    let current = env!("CARGO_PKG_VERSION");
    let clean_repo = if repo.trim().is_empty() {
        "pockysman/yangitu"
    } else {
        repo.trim().trim_matches('/')
    };

    let token = if !configured_token.trim().is_empty() {
        configured_token.trim().to_string()
    } else {
        std::env::var("YANGITU_GITHUB_TOKEN")
            .or_else(|_| std::env::var("GH_TOKEN"))
            .unwrap_or_default()
    };

    let latest_path = format!("/repos/{clean_repo}/releases/latest");
    let list_path = format!("/repos/{clean_repo}/releases?per_page=1");

    match github_get_json(&latest_path, &token).or_else(|_| github_get_json(&list_path, &token)) {
        Ok(raw) => parse_release_json(&raw, current).unwrap_or_else(|| UpdateInfo {
            current_version: current.to_string(),
            checked: true,
            error: Some("No release published yet".into()),
            ..Default::default()
        }),
        Err(err) => UpdateInfo {
            current_version: current.to_string(),
            checked: true,
            error: Some(err),
            ..Default::default()
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_comparison_works() {
        assert!(is_newer_version("1.3.0", "1.2.0"));
        assert!(is_newer_version("v2.0.0", "1.9.9"));
        assert!(is_newer_version("1.2.1", "1.2.0"));
        assert!(!is_newer_version("1.2.0", "1.2.0"));
        assert!(!is_newer_version("v1.1.0", "1.2.0"));
        assert!(!is_newer_version("1.2.0-beta.1", "1.2.0"));
    }

    #[test]
    fn parses_github_release_json() {
        let sample = r#"{
            "tag_name": "v1.3.0",
            "html_url": "https://github.com/pockysman/yangitu/releases/tag/v1.3.0",
            "body": "Bug fixes and smoother Dock.",
            "assets": [
                {
                    "name": "Yangitu-Setup-1.3.0.exe",
                    "browser_download_url": "https://github.com/pockysman/yangitu/releases/download/v1.3.0/Yangitu-Setup-1.3.0.exe"
                }
            ]
        }"#;
        let info = parse_release_json(sample, "1.2.0").expect("parse release");
        assert!(info.has_update);
        assert_eq!(info.current_version, "1.2.0");
        assert_eq!(info.latest_version, "1.3.0");
        assert!(info.download_url.ends_with("Yangitu-Setup-1.3.0.exe"));
        assert!(info.release_notes.contains("smoother Dock"));

        let list_sample = r#"[{ "tag_name": "v1.1.0", "html_url": "https://example.com/r", "body": "", "assets": [] }]"#;
        let info2 = parse_release_json(list_sample, "1.2.0").expect("parse list");
        assert!(!info2.has_update);
        assert_eq!(info2.latest_version, "1.1.0");
        assert_eq!(info2.download_url, "https://example.com/r");
    }
}
