use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::png::PngEncoder;
use image::{ColorType, ImageEncoder};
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

#[cfg(windows)]
fn extract_icon_png_data_url(path: &str) -> Option<String> {
    use std::ffi::{c_void, OsStr};
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
    };
    use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;
    use windows::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};
    use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, ICONINFO};

    let wide: Vec<u16> = OsStr::new(path).encode_wide().chain(Some(0)).collect();
    let mut shfi = SHFILEINFOW::default();
    let ok = unsafe {
        SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            FILE_FLAGS_AND_ATTRIBUTES(0),
            Some(&mut shfi),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        )
    };
    if ok == 0 || shfi.hIcon.is_invalid() {
        return None;
    }

    let hicon = shfi.hIcon;
    let mut info = ICONINFO::default();
    let got_info = unsafe { GetIconInfo(hicon, &mut info) };
    if got_info.is_err() {
        unsafe {
            let _ = DestroyIcon(hicon);
        }
        return None;
    }

    let result = (|| -> Option<String> {
        let mut bm = BITMAP::default();
        let bm_bytes = unsafe {
            GetObjectW(
                info.hbmColor,
                std::mem::size_of::<BITMAP>() as i32,
                Some(&mut bm as *mut _ as *mut c_void),
            )
        };
        if bm_bytes == 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0 {
            return None;
        }
        let w = bm.bmWidth as usize;
        let h = bm.bmHeight as usize;
        if w > 256 || h > 256 {
            return None;
        }

        let hdc = unsafe { CreateCompatibleDC(None) };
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
        let lines = unsafe {
            GetDIBits(
                hdc,
                info.hbmColor,
                0,
                h as u32,
                Some(color_buf.as_mut_ptr() as *mut c_void),
                &mut bmi,
                DIB_RGB_COLORS,
            )
        };

        let mut has_alpha = false;
        if lines > 0 {
            for px in color_buf.chunks_exact(4) {
                if px[3] != 0 {
                    has_alpha = true;
                    break;
                }
            }
        }

        // If color bitmap has zero alpha everywhere, pull transparency from mask bitmap
        let mut mask_buf = vec![0u8; w * h * 4];
        let got_mask = if !has_alpha && !info.hbmMask.is_invalid() {
            unsafe {
                GetDIBits(
                    hdc,
                    info.hbmMask,
                    0,
                    h as u32,
                    Some(mask_buf.as_mut_ptr() as *mut c_void),
                    &mut bmi,
                    DIB_RGB_COLORS,
                ) > 0
            }
        } else {
            false
        };

        unsafe {
            let _ = DeleteDC(hdc);
        }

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

        let mut png_bytes = Vec::with_capacity(4096);
        let encoder = PngEncoder::new(&mut png_bytes);
        encoder
            .write_image(&color_buf, w as u32, h as u32, ColorType::Rgba8.into())
            .ok()?;
        Some(format!("data:image/png;base64,{}", BASE64.encode(png_bytes)))
    })();

    unsafe {
        if !info.hbmColor.is_invalid() {
            let _ = DeleteObject(info.hbmColor);
        }
        if !info.hbmMask.is_invalid() {
            let _ = DeleteObject(info.hbmMask);
        }
        let _ = DestroyIcon(hicon);
    }

    result
}

#[cfg(not(windows))]
fn extract_icon_png_data_url(_path: &str) -> Option<String> {
    None
}
