use crate::config::{config_dir, load_config, CrashReportingConfig};
use crate::win32_shell::restore_taskbar_emergency;
use serde::Serialize;
use std::collections::VecDeque;
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize)]
pub struct CrashLogStatus {
    pub logs_dir: String,
    pub pending_count: usize,
    pub sent_count: usize,
    pub has_auth_token: bool,
    pub auth_source: String,
    pub last_comment_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TestCrashResult {
    pub ok: bool,
    pub message: String,
    pub comment_url: Option<String>,
}

fn breadcrumbs() -> &'static Mutex<VecDeque<String>> {
    static BC: OnceLock<Mutex<VecDeque<String>>> = OnceLock::new();
    BC.get_or_init(|| Mutex::new(VecDeque::with_capacity(32)))
}

fn last_uploaded_url() -> &'static Mutex<Option<String>> {
    static URL: OnceLock<Mutex<Option<String>>> = OnceLock::new();
    URL.get_or_init(|| Mutex::new(None))
}

fn active_crash_cfg() -> &'static Mutex<CrashReportingConfig> {
    static CFG: OnceLock<Mutex<CrashReportingConfig>> = OnceLock::new();
    CFG.get_or_init(|| Mutex::new(load_config().crash_reporting))
}

pub fn update_active_crash_cfg(cfg: CrashReportingConfig) {
    if let Ok(mut g) = active_crash_cfg().lock() {
        *g = cfg;
    }
}

fn now_unix_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn now_utc_iso() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    // Civil date conversion from Unix timestamp (Howard Hinnant algorithm)
    let z = (secs / 86400) as i64 + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let yr = if m <= 2 { y + 1 } else { y };
    let sod = secs % 86400;
    let hh = sod / 3600;
    let mm = (sod % 3600) / 60;
    let ss = sod % 60;
    format!("{yr:04}-{m:02}-{d:02}T{hh:02}:{mm:02}:{ss:02}Z")
}

pub fn record_breadcrumb(msg: &str) {
    let entry = format!("[{}] {}", now_utc_iso(), msg);
    if let Ok(mut q) = breadcrumbs().lock() {
        while q.len() >= 30 {
            q.pop_front();
        }
        q.push_back(entry);
    }
}

pub fn get_breadcrumbs_snapshot() -> Vec<String> {
    breadcrumbs()
        .lock()
        .map(|q| q.iter().cloned().collect())
        .unwrap_or_default()
}

pub fn crash_logs_dir() -> PathBuf {
    config_dir().join("crash-logs")
}

pub fn crash_sent_dir() -> PathBuf {
    crash_logs_dir().join("sent")
}

pub fn format_crash_markdown(
    kind: &str,
    summary: &str,
    detail: &str,
    crumbs: &[String],
) -> String {
    let version = env!("CARGO_PKG_VERSION");
    let ts = now_utc_iso();
    let os = std::env::consts::OS;
    let arch = std::env::consts::ARCH;
    let crumb_block = if crumbs.is_empty() {
        "(no breadcrumbs)".to_string()
    } else {
        crumbs.join("\n")
    };
    format!(
        "### Crash Report — Yangitu v{version} (`{kind}`)\n\
- **Time (UTC)**: `{ts}`\n\
- **Platform**: `{os}/{arch}`\n\
- **Summary**: {summary}\n\n\
#### Details\n\
```\n{detail}\n```\n\n\
#### Recent Breadcrumbs ({})\n\
```\n{crumb_block}\n```\n",
        crumbs.len()
    )
}

fn write_pending_report(prefix: &str, content: &str) -> Option<PathBuf> {
    let dir = crash_logs_dir();
    let _ = fs::create_dir_all(&dir);
    let path = dir.join(format!("pending-{prefix}-{}.md", now_unix_ms()));
    fs::write(&path, content).ok()?;
    Some(path)
}

fn mark_report_sent(path: &PathBuf) {
    let sent_dir = crash_sent_dir();
    let _ = fs::create_dir_all(&sent_dir);
    if let Some(name) = path.file_name() {
        let _ = fs::rename(path, sent_dir.join(name));
    }
}

pub fn resolve_github_token(cfg_token: &str) -> (Option<String>, String) {
    let trimmed = cfg_token.trim();
    if !trimmed.is_empty() {
        return (Some(trimmed.to_string()), "Settings token".into());
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;

        let mut candidates: Vec<PathBuf> = Vec::new();
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            candidates.push(
                PathBuf::from(local)
                    .join("Programs")
                    .join("gh-cli")
                    .join("bin")
                    .join("gh.exe"),
            );
        }
        candidates.push(PathBuf::from("gh.exe"));
        candidates.push(PathBuf::from("gh"));

        for bin in candidates {
            if let Ok(out) = std::process::Command::new(&bin)
                .args(["auth", "token"])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                if out.status.success() {
                    let tok = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !tok.is_empty() {
                        return (Some(tok), "gh CLI".into());
                    }
                }
            }
        }
    }

    (None, "none".into())
}

#[cfg(windows)]
pub fn post_github_comment(
    repo: &str,
    issue_number: u32,
    token: &str,
    body: &str,
) -> Result<String, String> {
    use std::ffi::c_void;
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
        WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_STATUS_CODE,
    };

    let clean_repo = repo.trim().trim_matches('/');
    if clean_repo.is_empty() || !clean_repo.contains('/') {
        return Err("Invalid GitHub repository (expected owner/repo)".into());
    }
    if issue_number == 0 {
        return Err("Invalid GitHub issue number".into());
    }

    let payload = serde_json::json!({ "body": body }).to_string();
    let payload_bytes = payload.as_bytes();
    let path = format!("/repos/{clean_repo}/issues/{issue_number}/comments");
    let headers_str = format!(
        "Accept: application/vnd.github+json\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nX-GitHub-Api-Version: 2022-11-28\r\n"
    );

    let ua = HSTRING::from(format!("Yangitu/{} CrashReporter", env!("CARGO_PKG_VERSION")));
    let host_h = HSTRING::from("api.github.com");
    let verb_h = HSTRING::from("POST");
    let path_h = HSTRING::from(path);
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
        let _ = WinHttpSetTimeouts(session, 5000, 5000, 6000, 6000);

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

        let sent = WinHttpSendRequest(
            request,
            Some(headers_h.as_wide()),
            Some(payload_bytes.as_ptr() as *const c_void),
            payload_bytes.len() as u32,
            payload_bytes.len() as u32,
            0,
        )
        .is_ok();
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

        let mut resp_body = Vec::new();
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
                resp_body.extend_from_slice(&chunk[..read as usize]);
                if resp_body.len() > 512 * 1024 {
                    break;
                }
            }
        }

        let _ = WinHttpCloseHandle(request);
        let _ = WinHttpCloseHandle(connect);
        let _ = WinHttpCloseHandle(session);

        if !recv {
            return Err("Failed to send HTTPS request to api.github.com".into());
        }
        let resp_text = String::from_utf8_lossy(&resp_body).to_string();
        if status_code == 200 || status_code == 201 {
            let url = serde_json::from_str::<serde_json::Value>(&resp_text)
                .ok()
                .and_then(|v| v.get("html_url").and_then(|u| u.as_str()).map(|s| s.to_string()))
                .unwrap_or_else(|| format!("https://github.com/{clean_repo}/issues/{issue_number}"));
            if let Ok(mut g) = last_uploaded_url().lock() {
                *g = Some(url.clone());
            }
            Ok(url)
        } else {
            Err(format!("GitHub API HTTP {status_code}: {}", resp_text.chars().take(240).collect::<String>()))
        }
    }
}

#[cfg(not(windows))]
pub fn post_github_comment(
    _repo: &str,
    _issue_number: u32,
    _token: &str,
    _body: &str,
) -> Result<String, String> {
    Err("Unsupported platform".into())
}

#[cfg(windows)]
fn exception_code_name(code: u32) -> &'static str {
    match code {
        0xC0000005 => "EXCEPTION_ACCESS_VIOLATION",
        0xC00000FD => "EXCEPTION_STACK_OVERFLOW",
        0xC0000094 => "EXCEPTION_INT_DIVIDE_BY_ZERO",
        0xC000001D => "EXCEPTION_ILLEGAL_INSTRUCTION",
        0x80000003 => "EXCEPTION_BREAKPOINT",
        0xC0000409 => "STATUS_STACK_BUFFER_OVERRUN",
        _ => "WINDOWS_SEH_EXCEPTION",
    }
}

#[cfg(windows)]
unsafe extern "system" fn seh_filter(
    info: *const windows::Win32::System::Diagnostics::Debug::EXCEPTION_POINTERS,
) -> i32 {
    restore_taskbar_emergency();
    let (code, addr) = if !info.is_null() && !(*info).ExceptionRecord.is_null() {
        let rec = &*(*info).ExceptionRecord;
        (rec.ExceptionCode.0 as u32, rec.ExceptionAddress as usize)
    } else {
        (0u32, 0usize)
    };
    let summary = format!("Native SEH crash: 0x{code:08X} ({})", exception_code_name(code));
    let detail = format!("ExceptionCode: 0x{code:08X}\nExceptionAddress: 0x{addr:016X}");
    let crumbs = get_breadcrumbs_snapshot();
    let md = format_crash_markdown("native-seh", &summary, &detail, &crumbs);
    let _ = write_pending_report("seh", &md);
    // EXCEPTION_EXECUTE_HANDLER / continue default Windows termination
    0
}

pub fn install_crash_handlers() {
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        restore_taskbar_emergency();
        let bt = std::backtrace::Backtrace::force_capture();
        let msg = info.to_string();
        let loc = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "unknown".into());
        let detail = format!("Location: {loc}\nPanic: {msg}\n\nBacktrace:\n{bt}");
        let crumbs = get_breadcrumbs_snapshot();
        let md = format_crash_markdown("rust-panic", &msg, &detail, &crumbs);
        let saved = write_pending_report("panic", &md);

        if let Ok(cfg) = active_crash_cfg().lock() {
            if cfg.enabled {
                let (tok_opt, _) = resolve_github_token(&cfg.github_token);
                if let Some(tok) = tok_opt {
                    if post_github_comment(&cfg.github_repo, cfg.github_issue_number, &tok, &md)
                        .is_ok()
                    {
                        if let Some(p) = saved {
                            mark_report_sent(&p);
                        }
                    }
                }
            }
        }
        prev(info);
    }));

    #[cfg(windows)]
    unsafe {
        use windows::Win32::System::Diagnostics::Debug::SetUnhandledExceptionFilter;
        let _ = SetUnhandledExceptionFilter(Some(seh_filter));
    }
}

pub fn flush_pending_crash_reports(cfg: CrashReportingConfig) {
    update_active_crash_cfg(cfg.clone());
    if !cfg.enabled {
        return;
    }
    std::thread::spawn(move || {
        let dir = crash_logs_dir();
        let Ok(entries) = fs::read_dir(&dir) else {
            return;
        };
        let (tok_opt, _) = resolve_github_token(&cfg.github_token);
        let Some(token) = tok_opt else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let name = path.file_name().and_then(|s| s.to_str()).unwrap_or("");
            if !path.is_file() || !name.starts_with("pending-") || !name.ends_with(".md") {
                continue;
            }
            if let Ok(body) = fs::read_to_string(&path) {
                if post_github_comment(&cfg.github_repo, cfg.github_issue_number, &token, &body)
                    .is_ok()
                {
                    mark_report_sent(&path);
                }
            }
        }
    });
}

pub fn report_frontend_crash_impl(
    cfg: CrashReportingConfig,
    source: String,
    message: String,
    stack: String,
) {
    let crumbs = get_breadcrumbs_snapshot();
    let detail = format!("Source: {source}\nMessage: {message}\n\nStack:\n{stack}");
    let md = format_crash_markdown("frontend-js", &message, &detail, &crumbs);
    let saved = write_pending_report("js", &md);
    if !cfg.enabled {
        return;
    }
    std::thread::spawn(move || {
        let (tok_opt, _) = resolve_github_token(&cfg.github_token);
        if let Some(token) = tok_opt {
            if post_github_comment(&cfg.github_repo, cfg.github_issue_number, &token, &md).is_ok() {
                if let Some(p) = saved {
                    mark_report_sent(&p);
                }
            }
        }
    });
}

pub fn send_test_report_impl(cfg: CrashReportingConfig) -> TestCrashResult {
    let (tok_opt, source) = resolve_github_token(&cfg.github_token);
    let Some(token) = tok_opt else {
        return TestCrashResult {
            ok: false,
            message: "No GitHub token found. Sign in with `gh auth login` or paste a token above.".into(),
            comment_url: None,
        };
    };
    let crumbs = get_breadcrumbs_snapshot();
    let md = format_crash_markdown(
        "test-report",
        "Manual test crash report from Yangitu Settings",
        &format!("Auth source: {source}\nThis confirms Yangitu can automatically post crash logs to this issue."),
        &crumbs,
    );
    match post_github_comment(&cfg.github_repo, cfg.github_issue_number, &token, &md) {
        Ok(url) => TestCrashResult {
            ok: true,
            message: "Test report posted to GitHub successfully!".into(),
            comment_url: Some(url),
        },
        Err(e) => TestCrashResult {
            ok: false,
            message: e,
            comment_url: None,
        },
    }
}

pub fn get_crash_status_impl(cfg: &CrashReportingConfig) -> CrashLogStatus {
    let count_md = |dir: PathBuf, prefix: &str| -> usize {
        fs::read_dir(dir)
            .ok()
            .map(|rd| {
                rd.flatten()
                    .filter(|e| {
                        let p = e.path();
                        let n = p.file_name().and_then(|s| s.to_str()).unwrap_or("");
                        p.is_file() && n.starts_with(prefix) && n.ends_with(".md")
                    })
                    .count()
            })
            .unwrap_or(0)
    };
    let pending_count = count_md(crash_logs_dir(), "pending-");
    let sent_count = count_md(crash_sent_dir(), "");
    let (tok_opt, auth_source) = resolve_github_token(&cfg.github_token);
    CrashLogStatus {
        logs_dir: crash_logs_dir().to_string_lossy().to_string(),
        pending_count,
        sent_count,
        has_auth_token: tok_opt.is_some(),
        auth_source,
        last_comment_url: last_uploaded_url().lock().ok().and_then(|g| g.clone()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn breadcrumb_ring_buffer_caps_at_30() {
        if let Ok(mut q) = breadcrumbs().lock() {
            q.clear();
        }
        for i in 0..45 {
            record_breadcrumb(&format!("step-{i}"));
        }
        let snap = get_breadcrumbs_snapshot();
        assert_eq!(snap.len(), 30);
        assert!(snap.first().unwrap().contains("step-15"));
        assert!(snap.last().unwrap().contains("step-44"));
    }

    #[test]
    fn crash_markdown_contains_diagnostics() {
        let md = format_crash_markdown(
            "rust-panic",
            "boom",
            "Location: main.rs:1",
            &["[2026-12-30T00:00:00Z] open:settings".into()],
        );
        assert!(md.contains("Yangitu v"));
        assert!(md.contains("rust-panic"));
        assert!(md.contains("boom"));
        assert!(md.contains("Location: main.rs:1"));
        assert!(md.contains("open:settings"));
    }
}
