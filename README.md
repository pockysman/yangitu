# Yangitu — macOS 26 Tahoe ("Liquid Glass") Desktop Shell for Windows

**Yangitu** adalah aplikasi kustomisasi desktop Windows bergaya **macOS 26 Tahoe ("Liquid Glass")** — dibangun dengan **Rust**, **Tauri 2**, **Win32/WinRT native API**, dan **React + TypeScript**.

## Fitur Utama

- **Transparent Menu Bar (Top Edge)**: Menampilkan nama aplikasi aktif secara real-time, menu cepat (`File`, `Edit`, `View`, `Window`, `Help`), indikator Wi-Fi, **Volume (scroll mouse di ikon speaker untuk naik/turunkan volume)**, Baterai, Spotlight, Control Center, dan jam bergaya macOS.
- **Dynamic Island / Notch**: Pil kaca interaktif di tengah atas layar yang otomatis melebar saat di-hover dengan 3 tab:
  - **Media** — Kontrol media Windows SMTC (Spotify, Chrome, Edge, YouTube Music, VLC) + cover art + animated 5-bar equalizer.
  - **Drop Shelf** — Rak sementara untuk file yang sering dibuka.
  - **System** — Cincin monitor CPU, Memory, dan Battery/Storage real-time.
- **Liquid Glass Dock**: Dock melayang di bawah layar dengan efek **real wallpaper refraction**, **magnification wave** super halus, bounce animation saat dibuka, indikator titik aplikasi aktif, klik kanan menu (*Open / Keep in Dock / Quit / Empty Trash*), dan opsi *Auto-Hide* saat jendela maximized.
- **Spotlight Search (`Alt + Space`)**: Pencarian cepat lintas kategori (**All**, **Apps** `Ctrl+1`, **Files** `Ctrl+2`, **Actions** `Ctrl+3`, **Clipboard** `Ctrl+4`), dilengkapi **Kalkulator instan & Konversi Unit** (`128 * 3.5`, `sqrt(144)`, `100 km to mi`, `30 c to f`) serta **Clipboard History** otomatis.
- **Control Center**: Bento grid bergaya macOS Tahoe dengan toggle Wi-Fi/Bluetooth/Focus, slider **Display Brightness** & **Sound Volume** asli Windows, kartu **Now Playing**, dan 4 tema cepat.
- **Desktop Widgets**: Widget kaca melayang di sisi kanan desktop (berada di belakang jendela aplikasi biasa): **Analog + Digital Clock**, **System Activity**, **Calendar**, dan **Quick Notes**.
- **System Settings & About This PC**: Panel pengaturan 2 kolom bergaya macOS dengan 4 tema **Liquid Glass** (`Liquid Glass`, `Frosted Dark`, `Frosted Light`, `Clear Tahoe`), pilihan accent color, slider blur, pengelola *Pinned Apps* dari Start Menu, serta spesifikasi hardware PC.

## Instalasi

### Menggunakan Windows Setup Installer (Direkomendasikan)
1. Unduh **`Yangitu-Setup-1.0.0.exe`** dari halaman [Releases](https://github.com/pockysman/yangitu/releases).
2. Jalankan installer tersebut (tidak memerlukan hak administrator) dan ikuti wizard hingga selesai.
3. Buka **Yangitu** dari Start Menu atau shortcut Desktop.

### Menjalankan Versi Portable
1. **Double-click** `Launch Yangitu.bat` di folder ini (atau jalankan `dist-app\yangitu.exe`).

## Shortcut & Kontrol Cepat
- Tekan **`Alt + Space`** kapan saja untuk membuka **Spotlight Search**.
- Klik kanan ikon **Yangitu** di System Tray Windows untuk kontrol cepat (Show/Hide Dock, Notch, Widgets, Settings, Restore Taskbar, Quit).

## Keamanan Windows Taskbar

Secara default, Yangitu **tidak menyembunyikan Taskbar Windows**. Jika kamu mengaktifkan opsi *Hide Windows Taskbar* di Settings, Taskbar akan otomatis dikembalikan saat Yangitu ditutup, mengalami crash, atau di-uninstall. Jika suatu saat perlu pemulihan manual, cukup **double-click `Restore-Windows-Taskbar.bat`**.

## Perintah Developer

```powershell
# Build ulang aplikasi portable (dist-app\yangitu.exe)
powershell -ExecutionPolicy Bypass -File scripts/package-portable.ps1

# Build installer setup Windows (dist-installer\Yangitu-Setup-1.0.0.exe)
powershell -ExecutionPolicy Bypass -File scripts/build-installer.ps1

# Jalankan unit test Rust (math/unit parser, fuzzy search, config)
cargo test --lib --manifest-path src-tauri/Cargo.toml
```
