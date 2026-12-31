use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct LyricLine {
    pub time_secs: f64,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub romanized: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LyricsPayload {
    pub track_key: String,
    pub lines: Vec<LyricLine>,
    pub found: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lrc_duration_secs: Option<f64>,
    pub is_music_video: bool,
    pub auto_sync_offset_secs: f64,
}

pub fn compute_auto_sync_offset(media_dur: f64, lrc_dur: Option<f64>, is_mv: bool) -> f64 {
    if is_mv {
        if let Some(ld) = lrc_dur {
            let diff = media_dur - ld;
            if ld > 20.0 && diff > 4.0 && diff <= 55.0 {
                // MVs typically have cinematic intros accounting for ~62% of the extra runtime
                let est = -(diff * 0.62).clamp(0.0, 26.0);
                return (est * 10.0).round() / 10.0;
            }
        }
    }
    // Standard subtle lead to compensate Windows SMTC timeline polling latency
    0.3
}

fn cache() -> &'static Mutex<HashMap<String, LyricsPayload>> {
    static CACHE: OnceLock<Mutex<HashMap<String, LyricsPayload>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn in_flight() -> &'static Mutex<HashSet<String>> {
    static FLIGHT: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    FLIGHT.get_or_init(|| Mutex::new(HashSet::new()))
}

pub fn is_likely_non_music_media(title: &str, artist: &str) -> bool {
    let combined = format!("{} {}", title, artist).to_lowercase();
    const NON_MUSIC_KEYWORDS: &[&str] = &[
        "highlight",
        "highlights",
        "full match",
        "extended highlights",
        "sepak bola",
        "football",
        "soccer",
        "timnas",
        "premier league",
        "champions league",
        "europa league",
        "la liga",
        "serie a",
        "bundesliga",
        "liga 1",
        "liga champions",
        "piala dunia",
        "world cup",
        "euro 20",
        "copa america",
        "afc asian",
        "matchday",
        "all goals",
        "goals & highlights",
        "goal highlight",
        "penalty shootout",
        "efootball",
        "ea fc",
        "fifa 2",
        "nba highlight",
        "basketball highlight",
        "motogp",
        "formula 1",
        "f1 highlight",
        "ufc ",
        "badminton highlight",
        "podcast",
        "gameplay",
        "walkthrough",
        "playthrough",
        "tutorial",
        "how to ",
        "cara membuat",
        "cara ",
        "unboxing",
        "review ",
        "vlog",
        "daily vlog",
        "reaction",
        "reacts to",
        "interview",
        "wawancara",
        "press conference",
        "official trailer",
        "teaser trailer",
        "movie trailer",
        "film trailer",
        "breaking news",
        "berita terbaru",
        "livestream",
        "live stream",
        "asmr",
        "mukbang",
        "funny moments",
        "compilation",
        "top 10 ",
        "documentary",
        "explainer",
        "stand up comedy",
    ];
    if NON_MUSIC_KEYWORDS.iter().any(|kw| combined.contains(kw)) {
        return true;
    }

    // Detect sports scorelines like "Arsenal vs Chelsea 2-1" or "Indonesia 3 - 0 Vietnam"
    let has_vs = combined.contains(" vs ") || combined.contains(" vs. ") || combined.contains(" v ");
    let bytes = combined.as_bytes();
    let has_scoreline = bytes.windows(3).any(|w| {
        w[0].is_ascii_digit() && w[1] == b'-' && w[2].is_ascii_digit()
    }) || bytes.windows(5).any(|w| {
        w[0].is_ascii_digit()
            && w[1] == b' '
            && w[2] == b'-'
            && w[3] == b' '
            && w[4].is_ascii_digit()
    });
    if has_vs && has_scoreline {
        return true;
    }
    false
}

pub fn is_music_video_title(title: &str) -> bool {
    let l = title.to_lowercase();
    l.contains("official music video")
        || l.contains("music video")
        || l.contains("official video")
        || l.contains("official mv")
        || l.contains("m/v")
        || l.contains("[mv]")
        || l.contains("(mv)")
        || l.contains("【mv】")
        || l.ends_with(" mv")
        || l.contains(" mv ")
        || l.contains(" pv")
}

fn normalized_tokens(s: &str) -> HashSet<String> {
    s.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|tok| tok.chars().count() >= 2)
        .filter(|tok| {
            !matches!(
                *tok,
                "the" | "and" | "for" | "with" | "from" | "feat" | "ft" | "official" | "video"
                    | "music" | "lyric" | "lyrics" | "lirik" | "audio" | "mv" | "hd" | "4k"
            )
        })
        .map(|tok| tok.to_string())
        .collect()
}

fn title_token_overlap(query_title: &str, candidate_title: &str) -> f32 {
    let qt = normalized_tokens(query_title);
    let ct = normalized_tokens(candidate_title);
    if qt.is_empty() || ct.is_empty() {
        let ql = query_title.trim().to_lowercase();
        let cl = candidate_title.trim().to_lowercase();
        if !ql.is_empty() && !cl.is_empty() && ql == cl {
            return 1.0;
        }
        return 0.0;
    }
    let shared = qt.intersection(&ct).count() as f32;
    let denom = qt.len().max(ct.len()) as f32;
    shared / denom
}

pub fn make_track_key(title: &str, artist: &str) -> String {
    format!("{}|{}", title.trim().to_lowercase(), artist.trim().to_lowercase())
}

fn strip_noise_brackets(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut depth_paren = 0usize;
    let mut depth_brack = 0usize;
    let mut depth_cjk = 0usize;
    let mut buf = String::new();
    let mut chars = input.chars().peekable();

    let is_noise = |s: &str| {
        let l = s.to_lowercase();
        l.contains("official")
            || l.contains("music video")
            || l.contains("lyric")
            || l.contains("lirik")
            || l.contains("terjemahan")
            || l.contains("indo sub")
            || l.contains("indosub")
            || l.contains("sub indo")
            || l.contains("audio")
            || l.contains("visualizer")
            || l.contains("visualiser")
            || l.contains("mv")
            || l.contains("m/v")
            || l.contains("hd")
            || l.contains("4k")
            || l.contains("feat")
            || l.contains("ft.")
            || l.contains("remaster")
            || l.contains("video")
            || l.contains("cover")
            || l.contains("live")
            || l.contains("sped up")
            || l.contains("slowed")
            || l.contains("reverb")
            || l.contains("color coded")
            || l.contains("han/rom")
            || l.contains("rom/eng")
            || l.contains("dangdut")
            || l.contains("koplo")
            || l.contains("hiphop dangdut")
            || l.contains("campursari")
            || l.contains("om adella")
            || l.contains("om monata")
            || l.contains("new pallapa")
            || l.contains("ageng music")
            || l.contains("dc musik")
            || l.contains("rc music")
            || l.contains("aneka safari")
            || l.contains("live music")
            || l.contains("akustik")
            || l.contains("versi")
            || l.contains("version")
            || l.contains("remix")
            || l.contains("full album")
            || l.contains("karaoke")
            || l.contains("terbaru")
            || l.contains("viral")
            || l.contains("tiktok")
            || l.contains("ft.")
            || l.contains("feat.")
            || l.contains("kendang")
            || l.contains("歌詞")
            || l.contains("公式")
    };

    while let Some(c) = chars.next() {
        match c {
            '【' | '《' | '〈' if depth_paren == 0 && depth_brack == 0 => {
                if depth_cjk == 0 {
                    buf.clear();
                } else {
                    buf.push(c);
                }
                depth_cjk += 1;
            }
            '】' | '》' | '〉' if depth_cjk > 0 && depth_paren == 0 && depth_brack == 0 => {
                depth_cjk -= 1;
                if depth_cjk == 0 {
                    // CJK decorative prefixes like 【MV】 / 【Official】 / 【歌詞】 are dropped
                    if !is_noise(&buf) && !buf.trim().is_empty() && buf.chars().count() > 6 {
                        out.push(' ');
                        out.push_str(buf.trim());
                        out.push(' ');
                    }
                    buf.clear();
                } else {
                    buf.push(c);
                }
            }
            '「' | '『' if depth_paren == 0 && depth_brack == 0 && depth_cjk == 0 => {
                out.push(' ');
            }
            '」' | '』' if depth_paren == 0 && depth_brack == 0 && depth_cjk == 0 => {
                out.push(' ');
            }
            '(' if depth_brack == 0 && depth_cjk == 0 => {
                if depth_paren == 0 {
                    buf.clear();
                } else {
                    buf.push(c);
                }
                depth_paren += 1;
            }
            ')' if depth_paren > 0 && depth_brack == 0 && depth_cjk == 0 => {
                depth_paren -= 1;
                if depth_paren == 0 {
                    if !is_noise(&buf) {
                        out.push('(');
                        out.push_str(&buf);
                        out.push(')');
                    }
                    buf.clear();
                } else {
                    buf.push(c);
                }
            }
            '[' if depth_paren == 0 && depth_cjk == 0 => {
                if depth_brack == 0 {
                    buf.clear();
                } else {
                    buf.push(c);
                }
                depth_brack += 1;
            }
            ']' if depth_brack > 0 && depth_paren == 0 && depth_cjk == 0 => {
                depth_brack -= 1;
                if depth_brack == 0 {
                    if !is_noise(&buf) {
                        out.push('[');
                        out.push_str(&buf);
                        out.push(']');
                    }
                    buf.clear();
                } else {
                    buf.push(c);
                }
            }
            _ => {
                if depth_paren > 0 || depth_brack > 0 || depth_cjk > 0 {
                    buf.push(c);
                } else {
                    out.push(c);
                }
            }
        }
    }

    // Flush unclosed bracket if any
    if depth_paren > 0 || depth_brack > 0 || depth_cjk > 0 {
        out.push_str(&buf);
    }

    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn strip_pipe_suffix(s: &str) -> String {
    let mut cur = s.trim().to_string();
    for sep in [" | ", " // ", "｜"] {
        if let Some((left, _)) = cur.split_once(sep) {
            let l = left.trim();
            if !l.is_empty() {
                cur = l.to_string();
            }
        }
    }
    cur
}

fn strip_trailing_noise_words(s: &str) -> String {
    let mut cur = s.trim().to_string();
    for pat in [
        " Official Music Video",
        " official music video",
        " Official Lyric Video",
        " official lyric video",
        " Official Audio",
        " official audio",
        " Official Video",
        " official video",
        " Official MV",
        " official mv",
        " Music Video",
        " music video",
        " Lyric Video",
        " lyric video",
        " Lirik Lagu",
        " lirik lagu",
        " Lirik Terjemahan",
        " lirik terjemahan",
        " Lirik",
        " lirik",
        " M/V",
        " MV",
        " - YouTube Music",
        " - YouTube",
        " | YouTube",
        " Official Live Music",
        " Live Music",
        " HipHop Dangdut Version",
        " Dangdut Koplo",
        " Koplo Version",
        " Full Album",
        " Karaoke",
        " Terbaru",
        " Viral",
    ] {
        if let Some(stripped) = cur.strip_suffix(pat) {
            cur = stripped.trim().to_string();
        }
    }
    let lower = cur.to_lowercase();
    for pat_l in [
        " - om adella",
        " - om monata",
        " - new pallapa",
        " - ageng music",
        " - dc musik",
        " - rc music",
        " - aneka safari",
        " om adella",
        " om monata",
        " new pallapa",
        " ageng music",
        " dc musik",
        " rc music",
        " aneka safari",
        " official live music",
        " live music",
        " dangdut koplo",
        " hiphop dangdut",
        " akustik",
        " karaoke",
        " full album",
    ] {
        if lower.ends_with(pat_l) && cur.len() > pat_l.len() + 2 {
            cur = cur[..cur.len() - pat_l.len()].trim().to_string();
            break;
        }
    }
    cur
}

fn is_dangdut_noise_segment(seg: &str) -> bool {
    let l = seg.trim().to_lowercase();
    if l.is_empty() || l.chars().count() < 2 {
        return true;
    }
    if l.chars().all(|c| c.is_ascii_digit() || c == ' ' || c == '.') {
        return true;
    }
    const NOISE_KEYWORDS: &[&str] = &[
        "om adella",
        "om monata",
        "new pallapa",
        "ageng music",
        "dc musik",
        "rc music",
        "aneka safari",
        "simpatik musik",
        "mahesa musik",
        "royal music",
        "gasentra",
        "safira inema",
        "dangdut koplo",
        "hiphop dangdut",
        "full album",
        "official live",
        "live music",
        "music video",
        "lyric video",
        "official audio",
        "official video",
        "official mv",
        "karaoke",
        "koplo viral",
        "viral terbaru",
        "terbaru",
        "youtube",
        "channel",
        "records",
        "entertainment",
        "production",
        "musikindo",
    ];
    if NOISE_KEYWORDS.iter().any(|k| l.contains(k)) {
        return true;
    }
    matches!(
        l.as_str(),
        "dangdut"
            | "koplo"
            | "campursari"
            | "akustik"
            | "remix"
            | "live"
            | "official"
            | "music"
            | "musik"
            | "audio"
            | "video"
            | "mv"
            | "lirik"
            | "lyrics"
            | "viral"
            | "tiktok"
            | "versi"
            | "version"
            | "cover"
            | "hd"
            | "4k"
    )
}

fn strip_leading_feat(s: &str) -> String {
    let l = s.to_lowercase();
    for sep in [" feat. ", " ft. ", " feat ", " ft ", " featuring ", " x "] {
        if let Some(idx) = l.find(sep) {
            let left = s[..idx].trim();
            if !left.is_empty() {
                return left.to_string();
            }
        }
    }
    s.trim().to_string()
}

fn strip_dangdut_artist_suffix(s: &str) -> String {
    let mut cur = strip_leading_feat(s);
    let lower = cur.to_lowercase();
    for suf in [
        " adella",
        " pallapa",
        " monata",
        " koplo",
        " dangdut",
        " campursari",
        " official",
        " music",
        " musik",
    ] {
        if lower.ends_with(suf) && cur.len() > suf.len() + 2 {
            cur = cur[..cur.len() - suf.len()].trim().to_string();
            break;
        }
    }
    cur
}

pub fn extract_dangdut_candidates(raw_title: &str, raw_artist: &str) -> Vec<(String, String)> {
    let cleaned_title = strip_noise_brackets(raw_title)
        .replace('"', "")
        .replace('\u{201C}', "")
        .replace('\u{201D}', "");
    let cleaned_artist = strip_noise_brackets(raw_artist)
        .replace(" - Topic", "")
        .replace("Official Channel", "")
        .replace("VEVO", "")
        .replace("vevo", "");

    let mut normalized = cleaned_title;
    for sep in [" — ", " – ", " | ", "｜", " _ ", " // ", " - "] {
        normalized = normalized.replace(sep, "\u{001F}");
    }

    let mut parts: Vec<String> = Vec::new();
    for seg in normalized.split('\u{001F}') {
        let s = strip_trailing_noise_words(seg)
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        if !s.is_empty() && !is_dangdut_noise_segment(&s) {
            parts.push(s);
        }
    }

    let clean_art = strip_dangdut_artist_suffix(&cleaned_artist);
    let art_usable = !clean_art.is_empty() && !is_dangdut_noise_segment(&clean_art);

    let mut out: Vec<(String, String)> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    let mut push_unique = |t: String, a: String| {
        let tt = t.trim().to_string();
        let aa = a.trim().to_string();
        if tt.is_empty() || is_dangdut_noise_segment(&tt) {
            return;
        }
        let k = format!("{}|{}", tt.to_lowercase(), aa.to_lowercase());
        if seen.insert(k) {
            out.push((tt, aa));
        }
    };

    if parts.len() >= 2 {
        // Common Indonesian/Dangdut YouTube format: "Artist - Song Title - Orchestra"
        let p0_art = strip_dangdut_artist_suffix(&parts[0]);
        let p1_title = strip_trailing_noise_words(&parts[1]);
        push_unique(p1_title.clone(), p0_art.clone());
        // Reverse order: "Song Title - Artist - Orchestra"
        let p0_title = strip_trailing_noise_words(&parts[0]);
        let p1_art = strip_dangdut_artist_suffix(&parts[1]);
        push_unique(p0_title.clone(), p1_art.clone());
        // Title-only candidates for every clean segment (e.g. "Bojo Loro", "Satru", "Nemen")
        for seg in &parts {
            let s = strip_trailing_noise_words(seg);
            if art_usable {
                push_unique(s.clone(), clean_art.clone());
            }
            push_unique(s, String::new());
        }
        // Also try stripping "ft." / "feat." from segment 0/1
        let p0_stripped = strip_leading_feat(&parts[0]);
        let p1_stripped = strip_leading_feat(&parts[1]);
        if p0_stripped != parts[0] {
            push_unique(p1_title.clone(), p0_stripped.clone());
            push_unique(p0_stripped, String::new());
        }
        if p1_stripped != parts[1] {
            push_unique(p0_title, p1_stripped.clone());
            push_unique(p1_stripped, String::new());
        }
    } else if parts.len() == 1 {
        let s = strip_trailing_noise_words(&parts[0]);
        if art_usable {
            push_unique(s.clone(), clean_art);
        }
        push_unique(s, String::new());
    }

    out
}

pub fn clean_media_query(title: &str, artist: &str) -> (String, String, String) {
    let mut t = strip_trailing_noise_words(&strip_pipe_suffix(&strip_noise_brackets(title)))
        .replace('"', "")
        .replace('\u{201C}', "")
        .replace('\u{201D}', "")
        .trim()
        .to_string();

    let mut a = strip_noise_brackets(artist)
        .replace(" - Topic", "")
        .replace("Official Channel", "")
        .replace("VEVO", "")
        .replace("vevo", "")
        .trim()
        .to_string();

    for art_suffix in [" Official", " official", " Music", " Records", " Entertainment"] {
        if a.len() > art_suffix.len() + 2 {
            if let Some(stripped) = a.strip_suffix(art_suffix) {
                a = stripped.trim().to_string();
            }
        }
    }

    // Handle YouTube titles like "Song Name - Artist", "Artist - Song Name", or "Artist _ Song"
    let is_underscore_split = t.contains(" _ ");
    let split = t.split_once(" - ").or_else(|| t.split_once(" _ "));
    if let Some((left, right)) = split {
        let p0 = strip_trailing_noise_words(left);
        let p1 = strip_trailing_noise_words(right);
        let al = a.to_lowercase();
        let is_uploader_channel = a.is_empty()
            || al == "youtube"
            || al == "brave"
            || al == "chrome"
            || al == "edge"
            || al.contains("1thek")
            || al.contains("smtown")
            || al.contains("hybe")
            || al.contains("jyp entertainment")
            || al.contains("yg entertainment")
            || al.contains("musica studio")
            || al.contains("aquarius musikindo")
            || al.contains("sony music")
            || al.contains("warner music")
            || al.contains("universal music");
        if !p0.is_empty() && !p1.is_empty() {
            if is_underscore_split && is_uploader_channel {
                // Classic K-pop "[MV] Artist _ Song" format
                t = p1;
                a = p0;
            } else if is_uploader_channel {
                t = p0;
                a = p1;
            } else {
                // If artist already matches one side, keep the other as track title
                if p0.to_lowercase().contains(&al) {
                    t = p1;
                } else if p1.to_lowercase().contains(&al) {
                    t = p0;
                }
            }
        }
    }

    t = t.split_whitespace().collect::<Vec<_>>().join(" ");
    a = a.split_whitespace().collect::<Vec<_>>().join(" ");

    let combined = if a.is_empty() || t.to_lowercase().contains(&a.to_lowercase()) {
        t.clone()
    } else {
        format!("{} {}", t, a)
    };

    (t, a, combined)
}

pub fn parse_lrc(lrc: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();
    let mut offset_ms = 0.0f64;
    for raw in lrc.lines() {
        let mut rest = raw.trim();
        let mut stamps = Vec::new();
        while rest.starts_with('[') {
            let Some(close) = rest.find(']') else {
                break;
            };
            let tag = &rest[1..close];
            if let Some(off_val) = tag
                .strip_prefix("offset:")
                .or_else(|| tag.strip_prefix("OFFSET:"))
            {
                if let Ok(ms) = off_val.trim().parse::<f64>() {
                    offset_ms = ms;
                }
                rest = "";
                break;
            }
            if let Some((m_str, s_str)) = tag.split_once(':') {
                if let (Ok(m), Ok(s)) = (m_str.trim().parse::<f64>(), s_str.trim().parse::<f64>()) {
                    stamps.push((m * 60.0 + s).max(0.0));
                    rest = rest[close + 1..].trim();
                    continue;
                }
            }
            // Non-timestamp metadata tag (e.g. [ar:...], [ti:...])
            rest = "";
            break;
        }
        let text = rest.trim();
        if text.is_empty() || stamps.is_empty() {
            continue;
        }
        for time_secs in stamps {
            lines.push(LyricLine {
                time_secs,
                text: text.to_string(),
                romanized: None,
            });
        }
    }
    if offset_ms.abs() > 0.01 {
        let shift = offset_ms / 1000.0;
        for line in &mut lines {
            line.time_secs = (line.time_secs - shift).max(0.0);
        }
    }
    lines.sort_by(|a, b| {
        a.time_secs
            .partial_cmp(&b.time_secs)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    lines
}

fn percent_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

#[cfg(windows)]
fn http_get_https(host: &str, path_and_query: &str) -> Option<String> {
    use std::ffi::c_void;
    use windows::core::{PCWSTR, HSTRING};
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpReadData, WinHttpReceiveResponse, WinHttpSendRequest,
        WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE,
    };

    let ua = HSTRING::from("Yangitu/2.1.0 (https://github.com/pockysman/yangitu)");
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
            return None;
        }
        let _ = WinHttpSetTimeouts(session, 4000, 4000, 4000, 5000);

        let connect = WinHttpConnect(session, PCWSTR(host_h.as_ptr()), 443, 0);
        if connect.is_null() {
            let _ = WinHttpCloseHandle(session);
            return None;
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
            return None;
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
                if body.len() > 2 * 1024 * 1024 {
                    break;
                }
            }
        }

        let _ = WinHttpCloseHandle(request);
        let _ = WinHttpCloseHandle(connect);
        let _ = WinHttpCloseHandle(session);

        if body.is_empty() {
            None
        } else {
            String::from_utf8(body).ok()
        }
    }
}

#[cfg(not(windows))]
fn http_get_https(_host: &str, _path_and_query: &str) -> Option<String> {
    None
}

pub fn synthesize_timed_lines_from_plain(plain: &str, duration_secs: f64) -> Vec<LyricLine> {
    let raw_lines: Vec<String> = plain
        .lines()
        .map(|l| l.trim())
        .filter(|l| {
            if l.is_empty() {
                return false;
            }
            // Drop common plain-lyrics section headers like [Chorus], [Verse 1], [Intro]
            if l.starts_with('[') && l.ends_with(']') {
                return false;
            }
            true
        })
        .map(|l| l.to_string())
        .collect();

    if raw_lines.is_empty() {
        return Vec::new();
    }

    let total_dur = if duration_secs > 20.0 {
        duration_secs
    } else {
        (raw_lines.len() as f64 * 3.5).max(20.0)
    };
    let intro_pad = (total_dur * 0.05).min(12.0);
    let outro_pad = (total_dur * 0.05).min(10.0);
    let span = (total_dur - intro_pad - outro_pad).max(raw_lines.len() as f64 * 1.5);
    let step = span / (raw_lines.len() as f64);

    raw_lines
        .into_iter()
        .enumerate()
        .map(|(i, text)| LyricLine {
            time_secs: ((intro_pad + (i as f64) * step) * 100.0).round() / 100.0,
            text,
            romanized: None,
        })
        .collect()
}

fn fetch_lrclib_exact(
    track: &str,
    artist: &str,
    duration_secs: f64,
) -> Option<(Vec<LyricLine>, Option<f64>)> {
    if track.trim().is_empty() || artist.trim().is_empty() || duration_secs <= 5.0 {
        return None;
    }
    let dur = duration_secs.round() as i64;
    let pq = format!(
        "/api/get?track_name={}&artist_name={}&duration={dur}",
        percent_encode(track),
        percent_encode(artist),
    );
    let raw = http_get_https("lrclib.net", &pq)?;
    let item: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let lrc_dur = item.get("duration").and_then(|v| v.as_f64()).filter(|&d| d > 0.0);
    if let Some(synced) = item.get("syncedLyrics").and_then(|v| v.as_str()) {
        if !synced.trim().is_empty() {
            let parsed = parse_lrc(synced);
            if !parsed.is_empty() {
                return Some((parsed, lrc_dur));
            }
        }
    }
    if let Some(plain) = item.get("plainLyrics").and_then(|v| v.as_str()) {
        if !plain.trim().is_empty() {
            let parsed = synthesize_timed_lines_from_plain(plain, duration_secs);
            if !parsed.is_empty() {
                return Some((parsed, lrc_dur));
            }
        }
    }
    None
}

fn pick_best_lrclib_items(
    items: &[serde_json::Value],
    track_hint: &str,
    artist_hint: &str,
    duration_secs: f64,
    allow_plain_fallback: bool,
    is_mv: bool,
) -> Option<(Vec<LyricLine>, Option<f64>)> {
    let tl = track_hint.trim().to_lowercase();
    let al = artist_hint.trim().to_lowercase();
    let max_dur_diff = if is_mv { 55.0 } else { 22.0 };
    const MIN_CONFIDENCE_SCORE: i32 = 45;

    let mut best_synced_score = i32::MIN;
    let mut best_synced: Option<(String, Option<f64>)> = None;
    let mut best_plain_score = i32::MIN;
    let mut best_plain: Option<(String, Option<f64>)> = None;

    for item in items {
        let name = item
            .get("trackName")
            .or_else(|| item.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_lowercase();
        let art = item
            .get("artistName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_lowercase();
        if name.is_empty() {
            continue;
        }

        // Strict duration sanity check to prevent unrelated songs/highlights matching
        let mut dur_score = 0i32;
        let item_dur = item.get("duration").and_then(|v| v.as_f64()).filter(|&d| d > 0.0);
        if duration_secs > 15.0 {
            if let Some(d) = item_dur {
                let diff = (d - duration_secs).abs();
                if diff > max_dur_diff {
                    continue;
                }
                dur_score = if diff <= 3.0 {
                    35
                } else if diff <= 10.0 {
                    22
                } else if diff <= 20.0 {
                    12
                } else {
                    -8
                };
            }
        }

        // Strict title token overlap / exact containment
        let overlap = title_token_overlap(&tl, &name);
        let exact_match = !tl.is_empty() && name == tl;
        let safe_contain = !tl.is_empty()
            && tl.chars().count() >= 4
            && name.chars().count() >= 4
            && (name.contains(&tl) || tl.contains(&name));

        if !exact_match && !safe_contain && overlap < 0.50 {
            continue;
        }

        let mut score = dur_score;
        if exact_match {
            score += 55;
        } else if safe_contain {
            score += 42;
        } else {
            score += (overlap * 40.0).round() as i32;
        }
        if !al.is_empty()
            && !art.is_empty()
            && (art.contains(&al) || name.contains(&al) || al.contains(&art))
        {
            score += 30;
        }

        if score < MIN_CONFIDENCE_SCORE {
            continue;
        }

        if let Some(synced) = item.get("syncedLyrics").and_then(|v| v.as_str()) {
            if !synced.trim().is_empty() && score > best_synced_score {
                best_synced_score = score;
                best_synced = Some((synced.to_string(), item_dur));
            }
        }
        if allow_plain_fallback {
            if let Some(plain) = item.get("plainLyrics").and_then(|v| v.as_str()) {
                if !plain.trim().is_empty() && score > best_plain_score {
                    best_plain_score = score;
                    best_plain = Some((plain.to_string(), item_dur));
                }
            }
        }
    }

    if let Some((lrc, dur)) = best_synced {
        let parsed = parse_lrc(&lrc);
        if !parsed.is_empty() {
            return Some((parsed, dur));
        }
    }
    if allow_plain_fallback {
        if let Some((plain, dur)) = best_plain {
            let parsed = synthesize_timed_lines_from_plain(&plain, duration_secs);
            if !parsed.is_empty() {
                return Some((parsed, dur));
            }
        }
    }
    None
}

fn search_lrclib_path(
    pq: &str,
    track_hint: &str,
    artist_hint: &str,
    duration_secs: f64,
    allow_plain_fallback: bool,
    is_mv: bool,
) -> Option<(Vec<LyricLine>, Option<f64>)> {
    let raw = http_get_https("lrclib.net", pq)?;
    let arr: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let items = arr.as_array()?;
    pick_best_lrclib_items(
        items,
        track_hint,
        artist_hint,
        duration_secs,
        allow_plain_fallback,
        is_mv,
    )
}

fn fetch_lyrics_ovh(artist: &str, track: &str, duration_secs: f64) -> Option<Vec<LyricLine>> {
    if artist.trim().is_empty() || track.trim().is_empty() {
        return None;
    }
    let pq = format!("/v1/{}/{}", percent_encode(artist), percent_encode(track));
    let raw = http_get_https("api.lyrics.ovh", &pq)?;
    let v: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let plain = v.get("lyrics").and_then(|x| x.as_str())?;
    let parsed = synthesize_timed_lines_from_plain(plain, duration_secs);
    if parsed.is_empty() {
        None
    } else {
        Some(parsed)
    }
}

pub fn strip_parenthetical(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut depth = 0usize;
    for c in input.chars() {
        match c {
            '(' | '[' => depth += 1,
            ')' | ']' if depth > 0 => depth -= 1,
            _ if depth == 0 => out.push(c),
            _ => {}
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn get_cached_lyrics(title: &str, artist: &str) -> Option<LyricsPayload> {
    let key = make_track_key(title, artist);
    cache().lock().ok()?.get(&key).cloned()
}

pub fn request_lyrics_async(app: AppHandle, title: String, artist: String, duration_secs: f64) {
    let key = make_track_key(&title, &artist);
    if key == "|" {
        return;
    }
    if let Ok(c) = cache().lock() {
        if c.contains_key(&key) {
            return;
        }
    }
    if is_likely_non_music_media(&title, &artist) {
        let payload = LyricsPayload {
            track_key: key.clone(),
            lines: Vec::new(),
            found: false,
            lrc_duration_secs: None,
            is_music_video: false,
            auto_sync_offset_secs: 0.0,
        };
        if let Ok(mut c) = cache().lock() {
            c.insert(key.clone(), payload.clone());
        }
        let _ = app.emit("yangitu:lyrics-updated", payload);
        return;
    }

    if let Ok(mut fl) = in_flight().lock() {
        if !fl.insert(key.clone()) {
            return;
        }
    }

    std::thread::spawn(move || {
        let is_mv = is_music_video_title(&title);
        let (clean_track, clean_artist, combined) = clean_media_query(&title, &artist);
        let bare_track = strip_parenthetical(&clean_track);
        let bare_artist = strip_parenthetical(&clean_artist);

        // Stage 1: Exact match on LRCLIB
        let mut lines = fetch_lrclib_exact(&clean_track, &clean_artist, duration_secs);

        // Stage 2: Search by track_name + artist_name (prefer synced first)
        if lines.is_none() && !clean_track.is_empty() && !clean_artist.is_empty() {
            let pq = format!(
                "/api/search?track_name={}&artist_name={}",
                percent_encode(&clean_track),
                percent_encode(&clean_artist)
            );
            lines = search_lrclib_path(&pq, &clean_track, &clean_artist, duration_secs, false, is_mv);
        }

        // Stage 3: Swapped artist/title order (fixes YouTube "Song - Artist" vs "Artist - Song")
        if lines.is_none() && !clean_track.is_empty() && !clean_artist.is_empty() {
            let pq = format!(
                "/api/search?track_name={}&artist_name={}",
                percent_encode(&clean_artist),
                percent_encode(&clean_track)
            );
            lines = search_lrclib_path(&pq, &clean_artist, &clean_track, duration_secs, false, is_mv);
        }

        // Stage 4: Combined search query (allow plainLyrics fallback if no synced found)
        if lines.is_none() && !combined.is_empty() {
            let pq = format!("/api/search?q={}", percent_encode(&combined));
            lines = search_lrclib_path(&pq, &clean_track, &clean_artist, duration_secs, true, is_mv);
        }

        // Stage 5: Title-only duration-matched search (great for ID/JP/KR YouTube channel uploaders!)
        if lines.is_none() && !bare_track.is_empty() {
            let pq = format!("/api/search?track_name={}", percent_encode(&bare_track));
            lines = search_lrclib_path(&pq, &bare_track, &bare_artist, duration_secs, true, is_mv);
        }

        // Stage 5b: Swapped bare artist as title-only search
        if lines.is_none() && !bare_artist.is_empty() && bare_artist != bare_track {
            let pq = format!("/api/search?track_name={}", percent_encode(&bare_artist));
            lines = search_lrclib_path(&pq, &bare_artist, &bare_track, duration_secs, true, is_mv);
        }

        // Stage 5c: Multi-segment Dangdut / Koplo / Indonesian YouTube candidates
        if lines.is_none() {
            let candidates = extract_dangdut_candidates(&title, &artist);
            for (cand_track, cand_artist) in candidates.iter().take(6) {
                if lines.is_some() {
                    break;
                }
                if !cand_artist.is_empty() {
                    let pq = format!(
                        "/api/search?track_name={}&artist_name={}",
                        percent_encode(cand_track),
                        percent_encode(cand_artist)
                    );
                    lines = search_lrclib_path(&pq, cand_track, cand_artist, duration_secs, false, is_mv);
                    if lines.is_none() {
                        let q = format!("{} {}", cand_track, cand_artist);
                        let pq_q = format!("/api/search?q={}", percent_encode(&q));
                        lines = search_lrclib_path(&pq_q, cand_track, cand_artist, duration_secs, true, is_mv);
                    }
                } else {
                    let pq = format!("/api/search?q={}", percent_encode(cand_track));
                    lines = search_lrclib_path(&pq, cand_track, "", duration_secs, true, is_mv);
                    if lines.is_none() {
                        let pq_t = format!("/api/search?track_name={}", percent_encode(cand_track));
                        lines = search_lrclib_path(&pq_t, cand_track, "", duration_secs, true, is_mv);
                    }
                }
            }
        }

        // Stage 6: Secondary clean API fallback (lyrics.ovh) for Indonesian / Japanese / Korean songs
        if lines.is_none() && !bare_artist.is_empty() && !bare_track.is_empty() {
            lines = fetch_lyrics_ovh(&bare_artist, &bare_track, duration_secs)
                .or_else(|| fetch_lyrics_ovh(&bare_track, &bare_artist, duration_secs))
                .map(|l| (l, None));
        }

        if let Some((ref mut l, _)) = lines {
            crate::transliterate::romanize_song_lines(l);
        }

        let payload = match lines {
            Some((l, lrc_dur)) => LyricsPayload {
                track_key: key.clone(),
                lines: l,
                found: true,
                lrc_duration_secs: lrc_dur,
                is_music_video: is_mv,
                auto_sync_offset_secs: compute_auto_sync_offset(duration_secs, lrc_dur, is_mv),
            },
            None => LyricsPayload {
                track_key: key.clone(),
                lines: Vec::new(),
                found: false,
                lrc_duration_secs: None,
                is_music_video: is_mv,
                auto_sync_offset_secs: 0.0,
            },
        };

        if let Ok(mut c) = cache().lock() {
            c.insert(key.clone(), payload.clone());
        }
        if let Ok(mut fl) = in_flight().lock() {
            fl.remove(&key);
        }
        let _ = app.emit("yangitu:lyrics-updated", payload);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_lrc_timestamps_and_sorting() {
        let sample = "[ar:Artist]\n[00:10.50] Second line\n[00:02.00][00:25.25] First or chorus\n[00:05.125] Middle\n";
        let lines = parse_lrc(sample);
        assert_eq!(lines.len(), 4);
        assert!((lines[0].time_secs - 2.0).abs() < 0.01);
        assert_eq!(lines[0].text, "First or chorus");
        assert!((lines[1].time_secs - 5.125).abs() < 0.01);
        assert_eq!(lines[1].text, "Middle");
        assert!((lines[2].time_secs - 10.5).abs() < 0.01);
        assert!((lines[3].time_secs - 25.25).abs() < 0.01);
    }

    #[test]
    fn clean_youtube_media_title() {
        let (t, a, q) = clean_media_query(
            "Sweet Boy - Malcolm Todd (Music Video) [HD]",
            "Malcolm Todd - Topic",
        );
        assert_eq!(t, "Sweet Boy");
        assert_eq!(a, "Malcolm Todd");
        assert_eq!(q, "Sweet Boy Malcolm Todd");

        let (t2, a2, q2) = clean_media_query("Late Night Drive (Official Audio)", "");
        assert_eq!(t2, "Late Night Drive");
        assert_eq!(a2, "");
        assert_eq!(q2, "Late Night Drive");
    }

    #[test]
    fn parse_lrc_applies_offset_tag() {
        let sample = "[offset:500]\n[00:10.00] Hello\n[00:00.20] Intro\n";
        let lines = parse_lrc(sample);
        assert_eq!(lines.len(), 2);
        assert!((lines[0].time_secs - 0.0).abs() < 0.01);
        assert!((lines[1].time_secs - 9.5).abs() < 0.01);
    }

    #[test]
    fn clean_id_jp_kr_titles() {
        let (t1, a1, _) = clean_media_query("Tulus - Hati-Hati di Jalan (Official Lyric Video)", "");
        assert_eq!(t1, "Tulus");
        assert_eq!(a1, "Hati-Hati di Jalan");

        let (t2, _, _) = clean_media_query("【MV】YOASOBI「アイドル」Official Music Video", "YOASOBI");
        assert!(t2.contains("アイドル"), "got {t2}");
        assert!(!t2.contains("MV") && !t2.contains("Official"), "got {t2}");

        let (t3, a3, _) = clean_media_query("[MV] IU(아이유) _ Blueming(블루밍)", "1theK");
        assert_eq!(t3, "Blueming(블루밍)");
        assert_eq!(a3, "IU(아이유)");
        assert_eq!(strip_parenthetical("Blueming(블루밍)"), "Blueming");
    }

    #[test]
    fn plain_lyrics_synthesizes_timed_lines() {
        let plain = "[Intro]\nLine one\n\n[Chorus]\nLine two\nLine three\nLine four";
        let lines = synthesize_timed_lines_from_plain(plain, 100.0);
        assert_eq!(lines.len(), 4);
        assert!(lines[0].time_secs > 0.0);
        assert!(lines[3].time_secs > lines[0].time_secs);
        assert!(lines[3].time_secs < 100.0);
        assert_eq!(lines[0].text, "Line one");
    }

    #[test]
    fn clean_dangdut_multi_segment_titles() {
        let c1 = extract_dangdut_candidates(
            "Difarina Indra Adella - Bojo Loro - OM ADELLA (Official Live Music)",
            "Henny Adella",
        );
        assert!(
            c1.iter().any(|(t, _)| t == "Bojo Loro"),
            "expected Bojo Loro in {c1:?}"
        );
        assert!(
            !c1.iter().any(|(t, _)| t.to_lowercase().contains("om adella")),
            "OM ADELLA should be filtered: {c1:?}"
        );

        let c2 = extract_dangdut_candidates(
            "Denny Caknan Ft. Happy Asmara - Satru (Official Music Video)",
            "Denny Caknan Official",
        );
        assert!(
            c2.iter().any(|(t, a)| t == "Satru" && a == "Denny Caknan"),
            "expected (Satru, Denny Caknan) in {c2:?}"
        );

        let c3 = extract_dangdut_candidates(
            "NDX A.K.A - Nemen (HipHop Dangdut Version)",
            "NDX A.K.A",
        );
        assert!(
            c3.iter().any(|(t, _)| t == "Nemen"),
            "expected Nemen in {c3:?}"
        );

        let c4 = extract_dangdut_candidates(
            "Kartonyono Medot Janji | Denny Caknan | Koplo Viral Terbaru",
            "",
        );
        assert!(
            c4.iter().any(|(t, _)| t == "Kartonyono Medot Janji"),
            "expected Kartonyono Medot Janji in {c4:?}"
        );
        assert!(
            !c4.iter().any(|(t, _)| t.to_lowercase().contains("koplo")),
            "koplo segment should be filtered: {c4:?}"
        );
    }

    #[test]
    fn rejects_football_highlights_and_non_music_videos() {
        assert!(is_likely_non_music_media(
            "Arsenal vs Chelsea 2-1 | Extended Highlights | Premier League",
            "Sky Sports"
        ));
        assert!(is_likely_non_music_media(
            "HIGHLIGHT Timnas Indonesia U23 vs Australia Full Match",
            "RCTI"
        ));
        assert!(is_likely_non_music_media(
            "Rust Async Tutorial - Complete Walkthrough",
            "Tech Channel"
        ));
        assert!(is_likely_non_music_media(
            "Podcast Malam Bersama Teman",
            "YouTube"
        ));
        assert!(!is_likely_non_music_media(
            "Hati-Hati di Jalan (Official Music Video)",
            "Tulus"
        ));
        assert!(is_music_video_title(
            "Hati-Hati di Jalan (Official Music Video)"
        ));
        assert!(!is_music_video_title("Hati-Hati di Jalan"));
    }

    #[test]
    fn rejects_unrelated_foreign_lrclib_candidates() {
        let items = vec![
            serde_json::json!({
                "trackName": "La Vie En Rose",
                "artistName": "Edith Piaf",
                "duration": 200.0,
                "syncedLyrics": "[00:01.00] Des yeux qui font baisser les miens"
            }),
            serde_json::json!({
                "trackName": "Goal",
                "artistName": "Random Band",
                "duration": 180.0,
                "syncedLyrics": "[00:01.00] Wrong duration song"
            }),
        ];
        // Unrelated French song must be rejected even if duration is close
        assert!(
            pick_best_lrclib_items(&items, "Barcelona vs Madrid", "Sports", 200.0, true, false)
                .is_none()
        );
        // Huge duration mismatch must be rejected
        assert!(
            pick_best_lrclib_items(&items, "La Vie En Rose", "Edith Piaf", 480.0, true, false)
                .is_none()
        );
        // Legitimate close MV match must succeed
        let ok = pick_best_lrclib_items(&items, "La Vie En Rose", "Edith Piaf", 240.0, true, true);
        assert!(ok.is_some());
        let (_, lrc_dur) = ok.unwrap();
        assert_eq!(lrc_dur, Some(200.0));
    }

    #[test]
    fn computes_auto_sync_offset_for_mv_and_audio() {
        let mv_off = compute_auto_sync_offset(240.0, Some(200.0), true);
        assert!(mv_off < -20.0 && mv_off >= -26.0, "got {mv_off}");
        let audio_off = compute_auto_sync_offset(200.0, Some(200.0), false);
        assert!((audio_off - 0.3).abs() < 0.01, "got {audio_off}");
    }
}
