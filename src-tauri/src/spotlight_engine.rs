use crate::app_tracker::InstalledApp;
use serde::Serialize;
use std::sync::{Mutex, OnceLock};
use walkdir::WalkDir;

#[derive(Debug, Clone, Serialize)]
pub struct ClipboardEntry {
    pub id: String,
    pub text: String,
    pub timestamp: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct SpotlightResult {
    pub id: String,
    pub kind: String, // "calc" | "app" | "file" | "action" | "clipboard"
    pub title: String,
    pub subtitle: String,
    pub payload: String,
    pub score: i32,
}

static CLIPBOARD_HISTORY: OnceLock<Mutex<Vec<ClipboardEntry>>> = OnceLock::new();

fn clipboard_store() -> &'static Mutex<Vec<ClipboardEntry>> {
    CLIPBOARD_HISTORY.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn get_clipboard_history() -> Vec<ClipboardEntry> {
    clipboard_store()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

pub fn push_clipboard_text(text: String) {
    let trimmed = text.trim();
    if trimmed.is_empty() || trimmed.len() > 2000 {
        return;
    }
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Ok(mut list) = clipboard_store().lock() {
        if list.first().map(|e| e.text == trimmed).unwrap_or(false) {
            return;
        }
        list.retain(|e| e.text != trimmed);
        list.insert(
            0,
            ClipboardEntry {
                id: format!("clip-{}", ts),
                text: trimmed.to_string(),
                timestamp: ts,
            },
        );
        if list.len() > 30 {
            list.truncate(30);
        }
    }
}

pub fn copy_to_clipboard(text: &str) -> Result<(), String> {
    let mut cb = arboard::Clipboard::new().map_err(|e| format!("clipboard init error: {e}"))?;
    cb.set_text(text.to_string())
        .map_err(|e| format!("clipboard set error: {e}"))?;
    push_clipboard_text(text.to_string());
    Ok(())
}

pub fn spawn_clipboard_watcher() {
    std::thread::spawn(|| {
        let mut last = String::new();
        loop {
            if let Ok(mut cb) = arboard::Clipboard::new() {
                if let Ok(text) = cb.get_text() {
                    if text != last && !text.trim().is_empty() {
                        last = text.clone();
                        push_clipboard_text(text);
                    }
                }
            }
            std::thread::sleep(std::time::Duration::from_millis(900));
        }
    });
}

// Fuzzy scoring: higher is better, None if no match
pub fn fuzzy_score(query: &str, candidate: &str) -> Option<i32> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Some(1);
    }
    let c = candidate.to_lowercase();
    if c == q {
        return Some(1000);
    }
    if c.starts_with(&q) {
        return Some(800 - (c.len() as i32 - q.len() as i32).min(150));
    }
    if let Some(pos) = c.find(&q) {
        let bonus = if pos == 0 || c.as_bytes().get(pos - 1) == Some(&b' ') {
            120
        } else {
            0
        };
        return Some(600 + bonus - pos as i32 * 2);
    }

    // Subsequence match
    let mut score = 0i32;
    let mut qi = q.chars().peekable();
    let mut prev_matched = false;
    let mut prev_boundary = true;
    for ch in c.chars() {
        if let Some(&target) = qi.peek() {
            if ch == target {
                score += 18;
                if prev_matched {
                    score += 12;
                }
                if prev_boundary {
                    score += 15;
                }
                qi.next();
                prev_matched = true;
            } else {
                prev_matched = false;
            }
        }
        prev_boundary = ch == ' ' || ch == '-' || ch == '_' || ch == '\\' || ch == '/';
    }

    if qi.peek().is_none() {
        Some(score.max(1))
    } else {
        None
    }
}

// --- Pure Rust Math & Unit Conversion Evaluator ---

pub fn evaluate_query(input: &str) -> Option<(String, String)> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return None;
    }

    if let Some(res) = evaluate_unit_conversion(trimmed) {
        return Some(res);
    }

    // Only attempt math evaluation if query contains digits and looks like an expression
    if !trimmed.chars().any(|c| c.is_ascii_digit()) {
        return None;
    }
    if !trimmed
        .chars()
        .any(|c| matches!(c, '+' | '-' | '*' | '/' | '^' | '%' | '(' | ')'))
        && !trimmed.to_lowercase().contains("sqrt")
    {
        return None;
    }

    let mut parser = MathParser::new(trimmed);
    let val = parser.parse_expr()?;
    parser.skip_ws();
    if parser.pos != parser.chars.len() || !val.is_finite() {
        return None;
    }

    let formatted = format_number(val);
    Some((formatted, format!("= {}", trimmed)))
}

fn format_number(v: f64) -> String {
    if (v - v.round()).abs() < 1e-9 && v.abs() < 1e15 {
        format!("{}", v.round() as i64)
    } else {
        let s = format!("{:.6}", v);
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    }
}

fn evaluate_unit_conversion(input: &str) -> Option<(String, String)> {
    let lower = input.to_lowercase();
    let parts: Vec<&str> = lower.split_whitespace().collect();
    // Support forms: "100 km to mi" or "30 c in f"
    if parts.len() != 4 || (parts[2] != "to" && parts[2] != "in") {
        return None;
    }
    let val: f64 = parts[0].parse().ok()?;
    let from = parts[1];
    let to = parts[3];

    let result = match (from, to) {
        ("km", "mi") | ("km", "miles") => Some((val * 0.621371, "mi")),
        ("mi", "km") | ("miles", "km") => Some((val * 1.609344, "km")),
        ("m", "ft") | ("meters", "feet") => Some((val * 3.28084, "ft")),
        ("ft", "m") | ("feet", "meters") => Some((val * 0.3048, "m")),
        ("cm", "in") => Some((val / 2.54, "in")),
        ("in", "cm") => Some((val * 2.54, "cm")),
        ("kg", "lb") | ("kg", "lbs") => Some((val * 2.20462262, "lb")),
        ("lb", "kg") | ("lbs", "kg") => Some((val * 0.45359237, "kg")),
        ("g", "oz") => Some((val * 0.03527396, "oz")),
        ("oz", "g") => Some((val * 28.349523, "g")),
        ("c", "f") => Some((val * 9.0 / 5.0 + 32.0, "°F")),
        ("f", "c") => Some(((val - 32.0) * 5.0 / 9.0, "°C")),
        ("gb", "mb") => Some((val * 1024.0, "MB")),
        ("mb", "gb") => Some((val / 1024.0, "GB")),
        ("tb", "gb") => Some((val * 1024.0, "GB")),
        ("gb", "tb") => Some((val / 1024.0, "TB")),
        ("hr", "min") | ("h", "m") | ("hours", "min") => Some((val * 60.0, "min")),
        ("min", "sec") | ("m", "s") => Some((val * 60.0, "sec")),
        _ => None,
    }?;

    Some((
        format!("{} {}", format_number(result.0), result.1),
        format!("Converted from {} {}", format_number(val), from),
    ))
}

struct MathParser {
    chars: Vec<char>,
    pos: usize,
}

impl MathParser {
    fn new(s: &str) -> Self {
        Self {
            chars: s.chars().collect(),
            pos: 0,
        }
    }
    fn skip_ws(&mut self) {
        while self.pos < self.chars.len() && self.chars[self.pos].is_whitespace() {
            self.pos += 1;
        }
    }
    fn peek(&mut self) -> Option<char> {
        self.skip_ws();
        self.chars.get(self.pos).copied()
    }
    fn parse_expr(&mut self) -> Option<f64> {
        let mut left = self.parse_term()?;
        while let Some(op) = self.peek() {
            if op == '+' || op == '-' {
                self.pos += 1;
                let right = self.parse_term()?;
                left = if op == '+' { left + right } else { left - right };
            } else {
                break;
            }
        }
        Some(left)
    }
    fn parse_term(&mut self) -> Option<f64> {
        let mut left = self.parse_power()?;
        while let Some(op) = self.peek() {
            if op == '*' || op == '/' || op == '%' {
                self.pos += 1;
                let right = self.parse_power()?;
                left = match op {
                    '*' => left * right,
                    '/' => {
                        if right.abs() < 1e-15 {
                            return None;
                        }
                        left / right
                    }
                    '%' => left % right,
                    _ => unreachable!(),
                };
            } else {
                break;
            }
        }
        Some(left)
    }
    fn parse_power(&mut self) -> Option<f64> {
        let base = self.parse_unary()?;
        if self.peek() == Some('^') {
            self.pos += 1;
            let exp = self.parse_power()?;
            Some(base.powf(exp))
        } else {
            Some(base)
        }
    }
    fn parse_unary(&mut self) -> Option<f64> {
        match self.peek() {
            Some('-') => {
                self.pos += 1;
                Some(-self.parse_unary()?)
            }
            Some('+') => {
                self.pos += 1;
                self.parse_unary()
            }
            _ => self.parse_primary(),
        }
    }
    fn parse_primary(&mut self) -> Option<f64> {
        self.skip_ws();
        // Handle sqrt(...)
        if self.pos + 4 <= self.chars.len() {
            let slice: String = self.chars[self.pos..self.pos + 4].iter().collect();
            if slice.eq_ignore_ascii_case("sqrt") {
                self.pos += 4;
                if self.peek() == Some('(') {
                    self.pos += 1;
                    let v = self.parse_expr()?;
                    if self.peek() != Some(')') || v < 0.0 {
                        return None;
                    }
                    self.pos += 1;
                    return Some(v.sqrt());
                }
                return None;
            }
        }
        if self.peek() == Some('(') {
            self.pos += 1;
            let v = self.parse_expr()?;
            if self.peek() != Some(')') {
                return None;
            }
            self.pos += 1;
            return Some(v);
        }
        let start = self.pos;
        while self.pos < self.chars.len()
            && (self.chars[self.pos].is_ascii_digit() || self.chars[self.pos] == '.')
        {
            self.pos += 1;
        }
        if self.pos == start {
            return None;
        }
        let num_str: String = self.chars[start..self.pos].iter().collect();
        num_str.parse::<f64>().ok()
    }
}

pub fn builtin_actions() -> Vec<(&'static str, &'static str, &'static str)> {
    vec![
        ("settings", "Yangitu Settings", "Customize Liquid Glass, Dock, Notch & Widgets"),
        ("theme:liquid-glass", "Theme: Liquid Glass", "Switch to macOS 26 Tahoe Liquid Glass"),
        ("theme:frosted-dark", "Theme: Frosted Dark", "Switch to deep dark frosted glass"),
        ("theme:frosted-light", "Theme: Frosted Light", "Switch to crisp light frosted glass"),
        ("theme:clear-tahoe", "Theme: Clear Tahoe", "Switch to ultra-clear optical glass"),
        ("toggle-autohide", "Toggle Dock Auto-Hide", "Show or auto-hide Dock on maximized windows"),
        ("toggle-taskbar", "Toggle Windows Taskbar", "Safely hide or restore the Windows Taskbar"),
        ("toggle-widgets", "Toggle Desktop Widgets", "Show or hide desktop glass widgets"),
        ("toggle-mute", "Toggle Mute Audio", "Mute or unmute master system volume"),
        ("empty-trash", "Empty Recycle Bin", "Permanently remove items from Recycle Bin"),
        ("open_explorer", "Open Finder (File Explorer)", "Browse your files and folders"),
        ("open_task_manager", "Open Activity Monitor", "Launch Windows Task Manager"),
        ("open_win_settings", "Open Windows Settings", "Open system preferences"),
        ("lock", "Lock Screen", "Lock your Windows session immediately"),
        ("sleep", "Sleep", "Put your PC to sleep"),
    ]
}

pub fn search_user_files(query: &str, max_results: usize) -> Vec<SpotlightResult> {
    let q = query.trim().to_lowercase();
    if q.len() < 2 {
        return Vec::new();
    }

    let roots = [
        dirs::desktop_dir(),
        dirs::document_dir(),
        dirs::download_dir(),
    ];
    let mut hits = Vec::new();
    for root in roots.into_iter().flatten() {
        for entry in WalkDir::new(&root)
            .max_depth(3)
            .into_iter()
            .flatten()
        {
            if hits.len() >= max_results * 3 {
                break;
            }
            let p = entry.path();
            let Some(name) = p.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            if name.starts_with('.') {
                continue;
            }
            if let Some(score) = fuzzy_score(&q, name) {
                let path_str = p.to_string_lossy().to_string();
                let parent = p
                    .parent()
                    .and_then(|pr| pr.file_name())
                    .and_then(|s| s.to_str())
                    .unwrap_or("Folder");
                hits.push(SpotlightResult {
                    id: format!("file:{}", path_str),
                    kind: "file".into(),
                    title: name.to_string(),
                    subtitle: format!("{} • {}", parent, path_str),
                    payload: path_str,
                    score,
                });
            }
        }
    }
    hits.sort_by(|a, b| b.score.cmp(&a.score));
    hits.truncate(max_results);
    hits
}

pub fn search_spotlight(
    query: &str,
    category: &str,
    installed_apps: &[InstalledApp],
) -> Vec<SpotlightResult> {
    let q = query.trim();
    let mut results = Vec::new();

    if category == "all" || category == "calc" {
        if let Some((val, expr)) = evaluate_query(q) {
            results.push(SpotlightResult {
                id: "calc-result".into(),
                kind: "calc".into(),
                title: val,
                subtitle: format!("{} — Press Enter to copy", expr),
                payload: evaluate_query(q).map(|(v, _)| v).unwrap_or_default(),
                score: 2000,
            });
        }
    }

    if category == "all" || category == "apps" {
        let mut app_hits = Vec::new();
        for app in installed_apps {
            if let Some(score) = fuzzy_score(q, &app.name) {
                app_hits.push(SpotlightResult {
                    id: format!("app:{}", app.path),
                    kind: "app".into(),
                    title: app.name.clone(),
                    subtitle: "Application".into(),
                    payload: app.path.clone(),
                    score: score + 100,
                });
            }
        }
        app_hits.sort_by(|a, b| b.score.cmp(&a.score));
        app_hits.truncate(if category == "apps" { 32 } else { 8 });
        results.extend(app_hits);
    }

    if category == "all" || category == "actions" {
        for (id, title, sub) in builtin_actions() {
            if let Some(score) = fuzzy_score(q, title) {
                results.push(SpotlightResult {
                    id: format!("action:{}", id),
                    kind: "action".into(),
                    title: title.into(),
                    subtitle: sub.into(),
                    payload: id.into(),
                    score: score + 50,
                });
            }
        }
    }

    if (category == "all" || category == "files") && q.len() >= 2 {
        results.extend(search_user_files(q, if category == "files" { 24 } else { 8 }));
    }

    if category == "clipboard" || (category == "all" && !q.is_empty()) {
        let clips = get_clipboard_history();
        for entry in clips {
            if let Some(score) = fuzzy_score(q, &entry.text) {
                let preview: String = entry.text.replace('\n', " ").chars().take(72).collect();
                results.push(SpotlightResult {
                    id: entry.id,
                    kind: "clipboard".into(),
                    title: preview,
                    subtitle: "Clipboard History — Enter to copy".into(),
                    payload: entry.text,
                    score: if category == "clipboard" { 500 } else { score },
                });
            }
        }
    }

    results.sort_by(|a, b| b.score.cmp(&a.score));
    results.truncate(40);
    results
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn math_evaluator_works() {
        assert_eq!(evaluate_query("2 + 3 * 4").unwrap().0, "14");
        assert_eq!(evaluate_query("(10 + 5) * 2").unwrap().0, "30");
        assert_eq!(evaluate_query("sqrt(144)").unwrap().0, "12");
        assert_eq!(evaluate_query("2^10").unwrap().0, "1024");
        assert_eq!(evaluate_query("128 * 3.5").unwrap().0, "448");
        assert!(evaluate_query("hello world").is_none());
        assert!(evaluate_query("10 / 0").is_none());
    }

    #[test]
    fn unit_conversions_work() {
        assert_eq!(evaluate_query("100 km to mi").unwrap().0, "62.1371 mi");
        assert_eq!(evaluate_query("0 c to f").unwrap().0, "32 °F");
        assert_eq!(evaluate_query("100 c to f").unwrap().0, "212 °F");
        assert_eq!(evaluate_query("1 gb to mb").unwrap().0, "1024 MB");
    }

    #[test]
    fn fuzzy_matcher_ranks_prefix_higher() {
        let exact = fuzzy_score("chrome", "Chrome").unwrap();
        let prefix = fuzzy_score("chr", "Chrome").unwrap();
        let subseq = fuzzy_score("chm", "Chrome").unwrap();
        assert!(exact > prefix);
        assert!(prefix > subseq);
        assert!(fuzzy_score("zzz", "Chrome").is_none());
    }
}
