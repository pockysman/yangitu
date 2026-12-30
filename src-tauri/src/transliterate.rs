use crate::lyrics::LyricLine;

fn is_kana(c: char) -> bool {
    matches!(c as u32, 0x3040..=0x309F | 0x30A0..=0x30FF | 0x31F0..=0x31FF | 0xFF65..=0xFF9F)
}

fn is_cjk(c: char) -> bool {
    matches!(c as u32, 0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0xF900..=0xFAFF)
}

fn is_hangul_syllable(c: char) -> bool {
    matches!(c as u32, 0xAC00..=0xD7A3)
}

fn is_hangul_jamo(c: char) -> bool {
    matches!(c as u32, 0x1100..=0x11FF | 0x3130..=0x318F)
}

fn is_arabic(c: char) -> bool {
    matches!(c as u32, 0x0600..=0x06FF | 0x0750..=0x077F | 0x08A0..=0x08FF | 0xFB50..=0xFDFF | 0xFE70..=0xFEFF)
}

fn is_cyrillic(c: char) -> bool {
    matches!(c as u32, 0x0400..=0x04FF | 0x0500..=0x052F)
}

fn is_greek(c: char) -> bool {
    matches!(c as u32, 0x0370..=0x03FF)
}

fn is_thai(c: char) -> bool {
    matches!(c as u32, 0x0E00..=0x0E7F)
}

fn is_devanagari(c: char) -> bool {
    matches!(c as u32, 0x0900..=0x097F)
}

pub fn needs_romanization(s: &str) -> bool {
    s.chars().any(|c| {
        is_kana(c)
            || is_cjk(c)
            || is_hangul_syllable(c)
            || is_hangul_jamo(c)
            || is_arabic(c)
            || is_cyrillic(c)
            || is_greek(c)
            || is_thai(c)
            || is_devanagari(c)
    })
}

fn romanize_hangul_char(c: char) -> Option<&'static str> {
    let _ = c;
    None
}

fn push_hangul_syllable(out: &mut String, c: char) {
    const INITIALS: [&str; 19] = [
        "g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t",
        "p", "h",
    ];
    const MEDIALS: [&str; 21] = [
        "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo",
        "we", "wi", "yu", "eu", "ui", "i",
    ];
    const FINALS: [&str; 28] = [
        "", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p",
        "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t",
    ];

    let code = (c as u32) - 0xAC00;
    let lead = (code / 588) as usize;
    let vowel = ((code % 588) / 28) as usize;
    let tail = (code % 28) as usize;

    if lead < INITIALS.len() {
        out.push_str(INITIALS[lead]);
    }
    if vowel < MEDIALS.len() {
        out.push_str(MEDIALS[vowel]);
    }
    if tail < FINALS.len() {
        out.push_str(FINALS[tail]);
    }
}

fn romanize_arabic_char(c: char) -> Option<&'static str> {
    let s = match c {
        'ا' | 'أ' | 'إ' | 'آ' | 'ٱ' => "a",
        'ب' => "b",
        'ت' => "t",
        'ث' => "th",
        'ج' => "j",
        'ح' => "h",
        'خ' => "kh",
        'د' => "d",
        'ذ' => "dh",
        'ر' => "r",
        'ز' => "z",
        'س' => "s",
        'ش' => "sh",
        'ص' => "s",
        'ض' => "d",
        'ط' => "t",
        'ظ' => "z",
        'ع' => "'",
        'غ' => "gh",
        'ف' => "f",
        'ق' => "q",
        'ك' | 'ک' => "k",
        'ل' => "l",
        'م' => "m",
        'ن' => "n",
        'ه' => "h",
        'ة' => "a",
        'و' | 'ؤ' => "w",
        'ي' | 'ى' | 'ئ' | 'ی' => "y",
        'ء' => "'",
        '\u{064E}' | '\u{064B}' => "a", // fatha / fathatan
        '\u{064F}' | '\u{064C}' => "u", // damma / dammatan
        '\u{0650}' | '\u{064D}' => "i", // kasra / kasratan
        '\u{0640}' | '\u{0651}' | '\u{0652}' | '\u{0670}' => "", // tatweel, shadda, sukun
        '،' => ",",
        '؛' => ";",
        '؟' => "?",
        _ => return None,
    };
    Some(s)
}

fn romanize_cyrillic_char(c: char) -> Option<&'static str> {
    let s = match c {
        'А' => "A", 'а' => "a",
        'Б' => "B", 'б' => "b",
        'В' => "V", 'в' => "v",
        'Г' => "G", 'г' => "g",
        'Д' => "D", 'д' => "d",
        'Е' => "E", 'е' => "e",
        'Ё' => "Yo", 'ё' => "yo",
        'Ж' => "Zh", 'ж' => "zh",
        'З' => "Z", 'з' => "z",
        'И' => "I", 'и' => "i",
        'Й' => "Y", 'й' => "y",
        'К' => "K", 'к' => "k",
        'Л' => "L", 'л' => "l",
        'М' => "M", 'м' => "m",
        'Н' => "N", 'н' => "n",
        'О' => "O", 'о' => "o",
        'П' => "P", 'п' => "p",
        'Р' => "R", 'р' => "r",
        'С' => "S", 'с' => "s",
        'Т' => "T", 'т' => "t",
        'У' => "U", 'у' => "u",
        'Ф' => "F", 'ф' => "f",
        'Х' => "Kh", 'х' => "kh",
        'Ц' => "Ts", 'ц' => "ts",
        'Ч' => "Ch", 'ч' => "ch",
        'Ш' => "Sh", 'ш' => "sh",
        'Щ' => "Shch", 'щ' => "shch",
        'Ъ' | 'ъ' | 'Ь' | 'ь' => "",
        'Ы' => "Y", 'ы' => "y",
        'Э' => "E", 'э' => "e",
        'Ю' => "Yu", 'ю' => "yu",
        'Я' => "Ya", 'я' => "ya",
        'І' => "I", 'і' => "i",
        'Ї' => "Yi", 'ї' => "yi",
        'Є' => "Ye", 'є' => "ye",
        'Ґ' => "G", 'ґ' => "g",
        _ => return None,
    };
    Some(s)
}

fn romanize_greek_char(c: char) -> Option<&'static str> {
    let s = match c {
        'Α' | 'Ά' => "A", 'α' | 'ά' => "a",
        'Β' => "V", 'β' => "v",
        'Γ' => "G", 'γ' => "g",
        'Δ' => "D", 'δ' => "d",
        'Ε' | 'Έ' => "E", 'ε' | 'έ' => "e",
        'Ζ' => "Z", 'ζ' => "z",
        'Η' | 'Ή' => "I", 'η' | 'ή' => "i",
        'Θ' => "Th", 'θ' => "th",
        'Ι' | 'Ί' | 'Ϊ' => "I", 'ι' | 'ί' | 'ϊ' | 'ΐ' => "i",
        'Κ' => "K", 'κ' => "k",
        'Λ' => "L", 'λ' => "l",
        'Μ' => "M", 'μ' => "m",
        'Ν' => "N", 'ν' => "n",
        'Ξ' => "X", 'ξ' => "x",
        'Ο' | 'Ό' => "O", 'ο' | 'ό' => "o",
        'Π' => "P", 'π' => "p",
        'Ρ' => "R", 'ρ' => "r",
        'Σ' => "S", 'σ' | 'ς' => "s",
        'Τ' => "T", 'τ' => "t",
        'Υ' | 'Ύ' | 'Ϋ' => "Y", 'υ' | 'ύ' | 'ϋ' | 'ΰ' => "y",
        'Φ' => "F", 'φ' => "f",
        'Χ' => "Ch", 'χ' => "ch",
        'Ψ' => "Ps", 'ψ' => "ps",
        'Ω' | 'Ώ' => "O", 'ω' | 'ώ' => "o",
        _ => return None,
    };
    Some(s)
}

fn romanize_thai_char(c: char) -> Option<&'static str> {
    let s = match c {
        'ก' => "k", 'ข' | 'ฃ' | 'ค' | 'ฅ' | 'ฆ' => "kh",
        'ง' => "ng", 'จ' => "ch", 'ฉ' | 'ช' | 'ฌ' => "ch",
        'ซ' | 'ศ' | 'ษ' | 'ส' => "s", 'ญ' | 'ย' => "y",
        'ฎ' | 'ด' => "d", 'ฏ' | 'ต' => "t",
        'ฐ' | 'ฑ' | 'ฒ' | 'ถ' | 'ท' | 'ธ' => "th",
        'ณ' | 'น' => "n", 'บ' => "b", 'ป' => "p",
        'ผ' | 'พ' | 'ภ' => "ph", 'ฝ' | 'ฟ' => "f",
        'ม' => "m", 'ร' => "r", 'ล' | 'ฬ' => "l",
        'ว' => "w", 'ห' | 'ฮ' => "h", 'อ' => "",
        'ะ' | 'ั' | 'า' | 'ำ' => "a", 'ิ' | 'ี' => "i",
        'ึ' | 'ื' => "ue", 'ุ' | 'ู' => "u", 'เ' => "e",
        'แ' => "ae", 'โ' => "o", 'ใ' | 'ไ' => "ai",
        '่' | '้' | '๊' | '๋' | '์' => "",
        _ => return None,
    };
    Some(s)
}

fn romanize_devanagari_char(c: char) -> Option<&'static str> {
    let s = match c {
        'अ' => "a", 'आ' | 'ा' => "aa", 'इ' | 'ि' => "i", 'ई' | 'ी' => "ee",
        'उ' | 'ु' => "u", 'ऊ' | 'ू' => "oo", 'ए' | 'े' => "e", 'ऐ' | 'ै' => "ai",
        'ओ' | 'ो' => "o", 'औ' | 'ौ' => "au", 'ं' => "n", 'ः' => "h", '्' => "",
        'क' => "ka", 'ख' => "kha", 'ग' => "ga", 'घ' => "gha", 'ङ' => "nga",
        'च' => "cha", 'छ' => "chha", 'ज' => "ja", 'झ' => "jha", 'ञ' => "nya",
        'ट' => "ta", 'ठ' => "tha", 'ड' => "da", 'ढ' => "dha", 'ण' => "na",
        'त' => "ta", 'थ' => "tha", 'द' => "da", 'ध' => "dha", 'न' => "na",
        'प' => "pa", 'फ' => "pha", 'ब' => "ba", 'भ' => "bha", 'म' => "ma",
        'य' => "ya", 'र' => "ra", 'ल' => "la", 'व' => "va",
        'श' => "sha", 'ष' => "sha", 'स' => "sa", 'ह' => "ha",
        '।' => ".",
        _ => return None,
    };
    Some(s)
}

fn normalize_spaces(s: &str) -> String {
    let mut out = s.split_whitespace().collect::<Vec<_>>().join(" ");
    for p in [" ,", " .", " !", " ?", " ;", " :", " )", " ]"] {
        let rep = p.trim();
        while out.contains(p) {
            out = out.replace(p, rep);
        }
    }
    for p in ["( ", "[ "] {
        let rep = p.trim();
        while out.contains(p) {
            out = out.replace(p, rep);
        }
    }
    out.trim().to_string()
}

/// Convert non-Latin text to Latin/Romaji offline. Returns `None` if already Latin.
pub fn romanize_text(input: &str) -> Option<String> {
    romanize_text_with_hint(input, false)
}

pub fn romanize_text_with_hint(input: &str, song_has_kana: bool) -> Option<String> {
    if !needs_romanization(input) {
        return None;
    }

    let line_has_kana = input.chars().any(is_kana);
    let use_japanese = line_has_kana || song_has_kana;

    // Fast path for Japanese (Kanji + Hiragana + Katakana) via pure-Rust offline kakasi
    let working = if use_japanese && input.chars().any(|c| is_kana(c) || is_cjk(c)) {
        kakasi::convert(input).romaji
    } else {
        input.to_string()
    };

    let mut out = String::with_capacity(working.len() + 16);
    for c in working.chars() {
        if is_hangul_syllable(c) {
            push_hangul_syllable(&mut out, c);
        } else if let Some(h) = romanize_hangul_char(c) {
            out.push_str(h);
        } else if is_cjk(c) && !use_japanese {
            use pinyin::ToPinyin;
            if let Some(p) = c.to_pinyin() {
                if !out.is_empty() && !out.ends_with(' ') && !out.ends_with('(') {
                    out.push(' ');
                }
                out.push_str(p.plain());
                out.push(' ');
            } else {
                out.push(c);
            }
        } else if let Some(ar) = romanize_arabic_char(c) {
            out.push_str(ar);
        } else if let Some(cy) = romanize_cyrillic_char(c) {
            out.push_str(cy);
        } else if let Some(gr) = romanize_greek_char(c) {
            out.push_str(gr);
        } else if let Some(th) = romanize_thai_char(c) {
            out.push_str(th);
        } else if let Some(dv) = romanize_devanagari_char(c) {
            out.push_str(dv);
        } else if c == '　' {
            out.push(' ');
        } else if c == '、' {
            out.push_str(", ");
        } else if c == '。' {
            out.push_str(". ");
        } else if c == '！' {
            out.push('!');
        } else if c == '？' {
            out.push('?');
        } else if c == 'ー' {
            // Long vowel mark fallback if any stray Katakana mark remained
            if let Some(last) = out.chars().last() {
                if matches!(last.to_ascii_lowercase(), 'a' | 'e' | 'i' | 'o' | 'u') {
                    out.push(last);
                }
            }
        } else {
            out.push(c);
        }
    }

    let cleaned = normalize_spaces(&out);
    if cleaned.is_empty() || cleaned == input.trim() {
        None
    } else {
        Some(cleaned)
    }
}

/// Populate `romanized` on every non-Latin line in a song, detecting Japanese songs
/// across all lines so Kanji-only lines inside a Japanese song use kakasi Romaji.
pub fn romanize_song_lines(lines: &mut [LyricLine]) {
    let song_has_kana = lines.iter().any(|l| l.text.chars().any(is_kana));
    for line in lines.iter_mut() {
        line.romanized = romanize_text_with_hint(&line.text, song_has_kana);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn latin_text_returns_none() {
        assert!(!needs_romanization("Hati-Hati di Jalan"));
        assert_eq!(romanize_text("But you were born 19th of June"), None);
        assert_eq!(romanize_text("Indonesia Raya"), None);
    }

    #[test]
    fn japanese_kanji_and_kana_romanize() {
        let r1 = romanize_text("さくら").expect("hiragana should romanize");
        assert!(r1.to_lowercase().contains("sakura"), "got {r1}");

        let r2 = romanize_text("カタカナ").expect("katakana should romanize");
        assert!(r2.to_lowercase().contains("katakana"), "got {r2}");

        let r3 = romanize_text("東京タワーで愛してる").expect("kanji+kana should romanize");
        let l3 = r3.to_lowercase();
        assert!(!needs_romanization(&r3), "should be fully romanized, got {r3}");
        assert!(l3.contains("toukyou") || l3.contains("tokyo") || l3.contains("aishite"), "got {r3}");
    }

    #[test]
    fn korean_hangul_romanizes() {
        let r = romanize_text("사랑해요").expect("hangul should romanize");
        assert_eq!(r, "saranghaeyo");
    }

    #[test]
    fn arabic_and_cyrillic_romanize() {
        let ar = romanize_text("مرحبا").expect("arabic should romanize");
        assert_eq!(ar, "mrhba");

        let cy = romanize_text("Привет").expect("cyrillic should romanize");
        assert_eq!(cy, "Privet");
    }

    #[test]
    fn chinese_cjk_falls_back_to_pinyin() {
        let zh = romanize_text("你好世界").expect("chinese should romanize");
        let zl = zh.to_lowercase();
        assert!(zl.contains("ni") && zl.contains("hao"), "got {zh}");
    }
}
