# Yangitu — macOS 26 Tahoe ("Liquid Glass") Desktop Shell for Windows

**Yangitu** adalah aplikasi kustomisasi desktop Windows bergaya **macOS 26 Tahoe ("Liquid Glass")** — dibangun dengan **Rust**, **Tauri 2**, **Win32/WinRT native API**, dan **React + TypeScript**.

## Fitur Utama (v1.1.0)

- **Clean Mode (Default)**: Sudut kiri atas dan kanan atas layar bersih tanpa menu bar atau widget yang menutupi aplikasi lain (keduanya tetap dapat diaktifkan opsional di **Settings** atau **System Tray**).
- **Minimize to Tray**: Menutup jendela mana pun (`×` / `Alt+F4`) hanya menyembunyikannya ke **System Tray**. Aplikasi baru benar-benar keluar saat memilih **Quit Yangitu** dari menu klik kanan ikon tray.
- **OLED True Matte-Black Dynamic Island**: Pil kaca di tengah atas berwarna hitam doff murni (`#000000`) tanpa border/glow di semua tema sehingga menyatu di layar OLED. Mendukung **Media** (SMTC + equalizer), **Drop Shelf**, dan **System** ring, dengan ukuran otomatis menyesuaikan status idle/media serta slider skala (`0.80×–1.35×`).
- **Liquid Glass Dock (Dynamic Sizing)**: Dock melayang di bawah layar dengan efek **real wallpaper refraction**, **magnification wave** halus, ikon otomatis mengecil saat banyak aplikasi terbuka agar tidak terpotong, plus slider **Icon Size (`32–72px`)**, **Magnification (`1.0×–2.0×`)**, dan **Bottom Margin (`0–28px`)**.
- **Toggle Sembunyikan Taskbar Windows Asli**: Tombol langsung di **Settings** (Appearance & Dock), **Control Center**, dan **System Tray** untuk menyembunyikan/mengembalikan Taskbar Windows secara instan & aman (termasuk multi-monitor). Otomatis pulih saat **Quit**, crash, atau uninstall.
- **Spotlight Search (`Alt + Space`)**: Pencarian cepat (**All**, **Apps** `Ctrl+1`, **Files** `Ctrl+2`, **Actions** `Ctrl+3`, **Clipboard** `Ctrl+4`), kalkulator & konversi unit instan, serta riwayat clipboard otomatis.
- **Control Center & Settings**: 4 tema Liquid Glass (`Liquid Glass`, `Frosted Dark`, `Frosted Light`, `Clear Tahoe`), accent color, slider blur, slider volume & brightness asli Windows, serta info spesifikasi PC.

## Instalasi

### Menggunakan Windows Setup Installer (Direkomendasikan)
1. Unduh **`Yangitu-Setup-1.1.0.exe`** dari halaman [Releases](https://github.com/pockysman/yangitu/releases).
2. Jalankan installer (tidak memerlukan hak administrator) dan ikuti wizard hingga selesai.
3. Buka **Yangitu** dari Start Menu atau shortcut Desktop.

### Menjalankan Versi Portable
1. **Double-click** `Launch Yangitu.bat` di folder ini (atau jalankan `dist-app\yangitu.exe`).

## Shortcut & Kontrol Cepat
- **`Alt + Space`** — Buka / tutup **Spotlight Search**.
- **Klik ikon Yangitu di System Tray** — Buka **Settings**.
- **Klik kanan ikon Yangitu di System Tray** — Kontrol cepat (Spotlight, Control Center, Show/Hide Dock/Notch/Menu Bar/Widgets, Minimize All to Tray, Hide/Show Windows Taskbar, Restore Taskbar, Quit Yangitu).

## Keamanan Windows Taskbar
Secara default, Yangitu **tidak menyembunyikan Taskbar Windows**. Jika diaktifkan, Taskbar otomatis dipulihkan saat **Quit**, crash, atau uninstall. Pemulihan manual tersedia lewat **`Restore-Windows-Taskbar.bat`**.

## Perintah Developer

```powershell
# Build aplikasi portable (dist-app\yangitu.exe)
powershell -ExecutionPolicy Bypass -File scripts/package-portable.ps1

# Build installer setup Windows (dist-installer\Yangitu-Setup-1.1.0.exe)
powershell -ExecutionPolicy Bypass -File scripts/build-installer.ps1

# Jalankan unit test Rust
cargo test --lib --manifest-path src-tauri/Cargo.toml
```
