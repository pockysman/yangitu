use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::png::PngEncoder;
use image::imageops::{resize, FilterType};
use image::{ColorType, ImageEncoder, RgbaImage};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

fn cache() -> &'static Mutex<HashMap<String, Option<String>>> {
    ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn get_file_icon_data_url(path: &str) -> Option<String> {
    if path.is_empty() || path.starts_with("builtin:") || path.starts_with("spotlight:") {
        return None;
    }
    let key = path.to_lowercase();
    if let Ok(guard) = cache().lock() {
        if let Some(hit) = guard.get(&key) {
            return hit.clone();
        }
    }

    let extracted = extract_icon_png_data_url(path);
    if let Ok(mut guard) = cache().lock() {
        guard.insert(key, extracted.clone());
    }
    extracted
}

/// Returns (min_x, min_y, max_x, max_y) of non-transparent pixels in RGBA buffer.
pub fn content_alpha_bbox(rgba: &[u8], w: usize, h: usize) -> Option<(usize, usize, usize, usize)> {
    let mut min_x = w;
    let mut min_y = h;
    let mut max_x = 0usize;
    let mut max_y = 0usize;
    let mut found = false;
    for y in 0..h {
        let row = y * w * 4;
        for x in 0..w {
            let a = rgba[row + x * 4 + 3];
            if a > 8 {
                if x < min_x {
                    min_x = x;
                }
                if y < min_y {
                    min_y = y;
                }
                if x > max_x {
                    max_x = x;
                }
                if y > max_y {
                    max_y = y;
                }
                found = true;
            }
        }
    }
    if found {
        Some((min_x, min_y, max_x, max_y))
    } else {
        None
    }
}

/// Detects Windows Jumbo (256x256) fallback icons where a tiny 16-48px glyph sits in the top-left corner.
pub fn is_corner_inset_jumbo(bbox: (usize, usize, usize, usize), w: usize, h: usize) -> bool {
    let (_min_x, _min_y, max_x, max_y) = bbox;
    w >= 128 && h >= 128 && max_x < w / 2 && max_y < h / 2
}

#[cfg(windows)]
unsafe fn hicon_to_rgba(
    hicon: windows::Win32::UI::WindowsAndMessaging::HICON,
) -> Option<(usize, usize, Vec<u8>)> {
    use std::ffi::c_void;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetIconInfo, ICONINFO};

    let mut info = ICONINFO::default();
    if GetIconInfo(hicon, &mut info).is_err() {
        return None;
    }

    let result = (|| -> Option<(usize, usize, Vec<u8>)> {
        let mut bm = BITMAP::default();
        let bm_bytes = GetObjectW(
            info.hbmColor,
            std::mem::size_of::<BITMAP>() as i32,
            Some(&mut bm as *mut _ as *mut c_void),
        );
        if bm_bytes == 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0 {
            return None;
        }
        let w = bm.bmWidth as usize;
        let h = bm.bmHeight as usize;
        if w > 512 || h > 512 {
            return None;
        }

        let hdc = CreateCompatibleDC(None);
        if hdc.is_invalid() {
            return None;
        }

        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w as i32,
                biHeight: -(h as i32), // top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut color_buf = vec![0u8; w * h * 4];
        let lines = GetDIBits(
            hdc,
            info.hbmColor,
            0,
            h as u32,
            Some(color_buf.as_mut_ptr() as *mut c_void),
            &mut bmi,
            DIB_RGB_COLORS,
        );

        let mut has_alpha = false;
        if lines > 0 {
            for px in color_buf.chunks_exact(4) {
                if px[3] != 0 {
                    has_alpha = true;
                    break;
                }
            }
        }

        let mut mask_buf = vec![0u8; w * h * 4];
        let got_mask = if !has_alpha && !info.hbmMask.is_invalid() {
            GetDIBits(
                hdc,
                info.hbmMask,
                0,
                h as u32,
                Some(mask_buf.as_mut_ptr() as *mut c_void),
                &mut bmi,
                DIB_RGB_COLORS,
            ) > 0
        } else {
            false
        };

        let _ = DeleteDC(hdc);
        if lines <= 0 {
            return None;
        }

        // Convert BGRA -> RGBA
        for (i, px) in color_buf.chunks_exact_mut(4).enumerate() {
            px.swap(0, 2);
            if !has_alpha {
                if got_mask {
                    let m = mask_buf[i * 4];
                    px[3] = if m == 0 { 255 } else { 0 };
                } else {
                    px[3] = 255;
                }
            }
        }

        Some((w, h, color_buf))
    })();

    if !info.hbmColor.is_invalid() {
        let _ = DeleteObject(info.hbmColor);
    }
    if !info.hbmMask.is_invalid() {
        let _ = DeleteObject(info.hbmMask);
    }
    result
}

fn encode_rgba_hd_png(mut w: usize, mut h: usize, rgba: Vec<u8>) -> Option<String> {
    let img = if let Some((min_x, min_y, max_x, max_y)) = content_alpha_bbox(&rgba, w, h) {
        let bw = max_x - min_x + 1;
        let bh = max_y - min_y + 1;
        let raw = RgbaImage::from_raw(w as u32, h as u32, rgba)?;
        // Trim excessive transparent padding only when icon content is cleanly centered/smaller
        if bw < w * 8 / 10 && bh < h * 8 / 10 && bw >= 16 && bh >= 16 {
            let side = bw.max(bh);
            let mut canvas = RgbaImage::new(side as u32, side as u32);
            let ox = ((side - bw) / 2) as i64;
            let oy = ((side - bh) / 2) as i64;
            let cropped = image::imageops::crop_imm(&raw, min_x as u32, min_y as u32, bw as u32, bh as u32).to_image();
            image::imageops::overlay(&mut canvas, &cropped, ox, oy);
            w = side;
            h = side;
            canvas
        } else {
            raw
        }
    } else {
        return None;
    };

    // High-quality Lanczos3 downsample to 128x128 for crisp Retina/4K icons without noise
    let final_img = if w > 128 || h > 128 {
        resize(&img, 128, 128, FilterType::Lanczos3)
    } else {
        img
    };

    let mut png_bytes = Vec::with_capacity(8192);
    let encoder = PngEncoder::new(&mut png_bytes);
    encoder
        .write_image(
            final_img.as_raw(),
            final_img.width(),
            final_img.height(),
            ColorType::Rgba8.into(),
        )
        .ok()?;
    Some(format!("data:image/png;base64,{}", BASE64.encode(png_bytes)))
}

#[cfg(windows)]
unsafe fn extract_shell_imagelist_icon(wide: &[u16], shil: i32) -> Option<(usize, usize, Vec<u8>)> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;
    use windows::Win32::UI::Controls::{IImageList, ILD_TRANSPARENT};
    use windows::Win32::UI::Shell::{SHGetFileInfoW, SHGetImageList, SHFILEINFOW, SHGFI_SYSICONINDEX};
    use windows::Win32::UI::WindowsAndMessaging::DestroyIcon;

    let mut shfi = SHFILEINFOW::default();
    let ok = SHGetFileInfoW(
        PCWSTR(wide.as_ptr()),
        FILE_FLAGS_AND_ATTRIBUTES(0),
        Some(&mut shfi),
        std::mem::size_of::<SHFILEINFOW>() as u32,
        SHGFI_SYSICONINDEX,
    );
    if ok == 0 {
        return None;
    }

    let iml: IImageList = SHGetImageList(shil).ok()?;
    let hicon = iml.GetIcon(shfi.iIcon, ILD_TRANSPARENT.0).ok()?;
    if hicon.is_invalid() {
        return None;
    }
    let out = hicon_to_rgba(hicon);
    let _ = DestroyIcon(hicon);
    out
}

#[cfg(windows)]
unsafe fn extract_private_icon(wide: &[u16], size: i32) -> Option<(usize, usize, Vec<u8>)> {
    use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, PrivateExtractIconsW, HICON};

    if wide.len() > 260 {
        return None;
    }
    let mut path_buf = [0u16; 260];
    path_buf[..wide.len()].copy_from_slice(wide);

    let mut hicon = HICON::default();
    let mut id: u32 = 0;
    let count = PrivateExtractIconsW(
        &path_buf,
        0,
        size,
        size,
        Some(std::slice::from_mut(&mut hicon)),
        Some(&mut id),
        0,
    );
    if count == 0 || count == u32::MAX || hicon.is_invalid() {
        return None;
    }
    let out = hicon_to_rgba(hicon);
    let _ = DestroyIcon(hicon);
    out
}

#[cfg(windows)]
fn extract_icon_png_data_url(path: &str) -> Option<String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;
    use windows::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};
    use windows::Win32::UI::WindowsAndMessaging::DestroyIcon;

    const SHIL_EXTRALARGE: i32 = 0x2;
    const SHIL_JUMBO: i32 = 0x4;

    let wide: Vec<u16> = OsStr::new(path).encode_wide().chain(Some(0)).collect();

    unsafe {
        // Tier 1: Shell Jumbo 256x256 icon (reject sparse top-left fallback glyphs)
        if let Some((w, h, rgba)) = extract_shell_imagelist_icon(&wide, SHIL_JUMBO) {
            if let Some(bbox) = content_alpha_bbox(&rgba, w, h) {
                if !is_corner_inset_jumbo(bbox, w, h) {
                    if let Some(url) = encode_rgba_hd_png(w, h, rgba) {
                        return Some(url);
                    }
                }
            }
        }

        // Tier 2: Direct PrivateExtractIconsW at 128px, then 64px (great for .exe/.ico)
        for sz in [128, 64] {
            if let Some((w, h, rgba)) = extract_private_icon(&wide, sz) {
                if let Some(url) = encode_rgba_hd_png(w, h, rgba) {
                    return Some(url);
                }
            }
        }

        // Tier 3: ExtraLarge (48x48) shell image list
        if let Some((w, h, rgba)) = extract_shell_imagelist_icon(&wide, SHIL_EXTRALARGE) {
            if let Some(url) = encode_rgba_hd_png(w, h, rgba) {
                return Some(url);
            }
        }

        // Fallback: classic SHGFI_LARGEICON (32x32)
        let mut shfi = SHFILEINFOW::default();
        let ok = SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            FILE_FLAGS_AND_ATTRIBUTES(0),
            Some(&mut shfi),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        if ok != 0 && !shfi.hIcon.is_invalid() {
            let out = hicon_to_rgba(shfi.hIcon);
            let _ = DestroyIcon(shfi.hIcon);
            if let Some((w, h, rgba)) = out {
                return encode_rgba_hd_png(w, h, rgba);
            }
        }
    }
    None
}

#[cfg(not(windows))]
fn extract_icon_png_data_url(_path: &str) -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_corner_inset_jumbo_icon() {
        let mut buf = vec![0u8; 256 * 256 * 4];
        // Tiny 32x32 glyph stuck in top-left corner of 256x256 Jumbo canvas
        for y in 4..36 {
            for x in 4..36 {
                buf[(y * 256 + x) * 4 + 3] = 255;
            }
        }
        let bbox = content_alpha_bbox(&buf, 256, 256).expect("bbox");
        assert!(is_corner_inset_jumbo(bbox, 256, 256));

        // Proper full-canvas icon
        let mut full = vec![0u8; 256 * 256 * 4];
        for y in 16..240 {
            for x in 16..240 {
                full[(y * 256 + x) * 4 + 3] = 255;
            }
        }
        let full_bbox = content_alpha_bbox(&full, 256, 256).expect("full bbox");
        assert!(!is_corner_inset_jumbo(full_bbox, 256, 256));
    }
}
