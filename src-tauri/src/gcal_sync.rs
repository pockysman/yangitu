use crate::config::AppointmentItem;
use std::collections::HashSet;

fn unfold_ics_lines(ics: &str) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for raw in ics.lines() {
        let clean = raw.trim_end_matches('\r');
        if (clean.starts_with(' ') || clean.starts_with('\t')) && !lines.is_empty() {
            if let Some(last) = lines.last_mut() {
                last.push_str(&clean[1..]);
            }
        } else {
            lines.push(clean.to_string());
        }
    }
    lines
}

fn unescape_ics_text(input: &str) -> String {
    input
        .replace("\\n", " ")
        .replace("\\N", " ")
        .replace("\\,", ",")
        .replace("\\;", ";")
        .replace("\\\\", "\\")
        .trim()
        .to_string()
}

fn is_leap_year(y: i32) -> bool {
    (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0)
}

fn days_in_month(y: i32, m: i32) -> i32 {
    match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if is_leap_year(y) {
                29
            } else {
                28
            }
        }
        _ => 30,
    }
}

fn shift_datetime(mut y: i32, mut m: i32, mut d: i32, hh: i32, mm: i32, offset_mins: i32) -> (String, String) {
    let mut total = hh * 60 + mm + offset_mins;
    while total >= 1440 {
        total -= 1440;
        d += 1;
        if d > days_in_month(y, m) {
            d = 1;
            m += 1;
            if m > 12 {
                m = 1;
                y += 1;
            }
        }
    }
    while total < 0 {
        total += 1440;
        d -= 1;
        if d < 1 {
            m -= 1;
            if m < 1 {
                m = 12;
                y -= 1;
            }
            d = days_in_month(y, m);
        }
    }
    let date = format!("{y:04}-{m:02}-{d:02}");
    let time = format!("{:02}:{:02}", total / 60, total % 60);
    (date, time)
}

fn parse_dtstart(line: &str, tz_offset_mins: i32) -> Option<(String, String)> {
    let (lhs, val_raw) = line.split_once(':')?;
    let val = val_raw.trim();
    if lhs.to_uppercase().contains("VALUE=DATE") || (val.len() == 8 && val.bytes().all(|b| b.is_ascii_digit())) {
        if val.len() >= 8 {
            let y: i32 = val[0..4].parse().ok()?;
            let m: i32 = val[4..6].parse().ok()?;
            let d: i32 = val[6..8].parse().ok()?;
            return Some((format!("{y:04}-{m:02}-{d:02}"), "All day".to_string()));
        }
        return None;
    }

    if val.len() >= 15 && val.as_bytes()[8] == b'T' {
        let y: i32 = val[0..4].parse().ok()?;
        let m: i32 = val[4..6].parse().ok()?;
        let d: i32 = val[6..8].parse().ok()?;
        let hh: i32 = val[9..11].parse().ok()?;
        let mm: i32 = val[11..13].parse().ok()?;
        if val.ends_with('Z') {
            return Some(shift_datetime(y, m, d, hh, mm, tz_offset_mins));
        }
        return Some((format!("{y:04}-{m:02}-{d:02}"), format!("{hh:02}:{mm:02}")));
    }
    None
}

fn hash_uid(s: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for &b in s.as_bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

pub fn parse_ics_events(ics: &str, tz_offset_mins: i32) -> Vec<AppointmentItem> {
    let lines = unfold_ics_lines(ics);
    let mut events = Vec::new();
    let mut seen: HashSet<(String, String, String)> = HashSet::new();

    let mut in_event = false;
    let mut uid = String::new();
    let mut summary = String::new();
    let mut dtstart: Option<(String, String)> = None;

    for line in lines {
        let upper = line.to_uppercase();
        if upper == "BEGIN:VEVENT" {
            in_event = true;
            uid.clear();
            summary.clear();
            dtstart = None;
            continue;
        }
        if upper == "END:VEVENT" {
            if in_event {
                if let Some((date, time)) = dtstart.take() {
                    let title = if summary.is_empty() {
                        "Google Event".to_string()
                    } else {
                        summary.clone()
                    };
                    let key = (date.clone(), time.clone(), title.clone());
                    if seen.insert(key) {
                        let id_seed = if uid.is_empty() {
                            format!("{date}|{time}|{title}")
                        } else {
                            uid.clone()
                        };
                        events.push(AppointmentItem {
                            id: format!("gcal-{:x}", hash_uid(&id_seed)),
                            date,
                            time,
                            title,
                            source: "google".to_string(),
                        });
                    }
                }
            }
            in_event = false;
            continue;
        }
        if !in_event {
            continue;
        }
        if upper.starts_with("UID:") {
            uid = line[4..].trim().to_string();
        } else if upper.starts_with("SUMMARY:") || upper.starts_with("SUMMARY;") {
            if let Some((_, val)) = line.split_once(':') {
                summary = unescape_ics_text(val);
            }
        } else if upper.starts_with("DTSTART:") || upper.starts_with("DTSTART;") {
            dtstart = parse_dtstart(&line, tz_offset_mins);
        }
    }

    events.sort_by(|a, b| a.date.cmp(&b.date).then_with(|| a.time.cmp(&b.time)));
    events.truncate(250);
    events
}

#[cfg(windows)]
fn local_tz_offset_mins() -> i32 {
    use windows::Win32::System::Time::{GetTimeZoneInformation, TIME_ZONE_INFORMATION};
    let mut tzi = TIME_ZONE_INFORMATION::default();
    let res = unsafe { GetTimeZoneInformation(&mut tzi) };
    // Bias is minutes WEST of UTC (e.g., WIB UTC+7 has Bias = -420)
    let bias = match res {
        2 => tzi.Bias + tzi.DaylightBias,
        1 => tzi.Bias + tzi.StandardBias,
        _ => tzi.Bias,
    };
    -bias
}

#[cfg(not(windows))]
fn local_tz_offset_mins() -> i32 {
    420
}

#[cfg(windows)]
fn winhttp_get_https(host: &str, path_and_query: &str) -> Result<String, String> {
    use std::ffi::c_void;
    use windows::core::{PCWSTR, HSTRING};
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpReadData, WinHttpReceiveResponse, WinHttpSendRequest,
        WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE,
    };

    let ua = HSTRING::from("Yangitu/2.7.0 (https://github.com/pockysman/yangitu)");
    let host_h = HSTRING::from(host);
    let verb_h = HSTRING::from("GET");
    let path_h = HSTRING::from(path_and_query);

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
        let _ = WinHttpSetTimeouts(session, 5000, 5000, 6000, 8000);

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

        let sent = WinHttpSendRequest(request, None, None, 0, 0, 0).is_ok();
        let recv = sent && WinHttpReceiveResponse(request, std::ptr::null_mut()).is_ok();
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
                if body.len() > 4 * 1024 * 1024 {
                    break;
                }
            }
        }

        let _ = WinHttpCloseHandle(request);
        let _ = WinHttpCloseHandle(connect);
        let _ = WinHttpCloseHandle(session);

        if !recv || body.is_empty() {
            return Err("Could not fetch calendar .ics feed".into());
        }
        String::from_utf8(body).map_err(|e| format!("Invalid UTF-8 in calendar feed: {e}"))
    }
}

#[cfg(windows)]
pub fn fetch_google_calendar_events(ics_url: &str) -> Result<Vec<AppointmentItem>, String> {
    let mut url = ics_url.trim().to_string();
    if url.is_empty() {
        return Err("Google Calendar iCal (.ics) URL is empty".into());
    }
    if let Some(rest) = url.strip_prefix("webcal://") {
        url = format!("https://{rest}");
    }
    let Some(without_scheme) = url.strip_prefix("https://") else {
        return Err("URL must start with https:// or webcal://".into());
    };
    let (host, path_and_query) = match without_scheme.find('/') {
        Some(idx) => (&without_scheme[..idx], &without_scheme[idx..]),
        None => (without_scheme, "/"),
    };
    if host.is_empty() {
        return Err("Invalid Google Calendar host".into());
    }

    let body = winhttp_get_https(host, path_and_query)?;
    if !body.contains("BEGIN:VCALENDAR") {
        return Err("Response is not a valid iCal (.ics) calendar".into());
    }
    let tz_mins = local_tz_offset_mins();
    Ok(parse_ics_events(&body, tz_mins))
}

#[cfg(not(windows))]
pub fn fetch_google_calendar_events(_ics_url: &str) -> Result<Vec<AppointmentItem>, String> {
    Ok(Vec::new())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_utc_and_all_day_ics_events() {
        let ics = "\
BEGIN:VCALENDAR\r\n\
BEGIN:VEVENT\r\n\
UID:abc-1\r\n\
DTSTART:20261230T143000Z\r\n\
SUMMARY:Sync meeting with \r\n Craig Federighi\\, Tahoe\r\n\
END:VEVENT\r\n\
BEGIN:VEVENT\r\n\
UID:abc-2\r\n\
DTSTART;VALUE=DATE:20261231\r\n\
SUMMARY:New Year Eve\r\n\
END:VEVENT\r\n\
END:VCALENDAR\r\n";
        let events = parse_ics_events(ics, 420); // WIB UTC+7
        assert_eq!(events.len(), 2);
        assert_eq!(events[0].date, "2026-12-30");
        assert_eq!(events[0].time, "21:30");
        assert_eq!(events[0].title, "Sync meeting with Craig Federighi, Tahoe");
        assert_eq!(events[0].source, "google");
        assert_eq!(events[1].date, "2026-12-31");
        assert_eq!(events[1].time, "All day");
        assert_eq!(events[1].title, "New Year Eve");
    }
}
