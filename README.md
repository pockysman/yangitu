<div align="center">

<img src="src-tauri/icons/128x128.png" width="96" height="96" alt="Yangitu Icon" />

# Yangitu

**A lightweight, native Rust macOS-inspired Liquid Glass desktop shell for Windows 11 — featuring an OLED Dynamic Island, smooth Dock, and unified Status Pills.**

[![Latest Release](https://img.shields.io/badge/release-v1.3.0-0A84FF?style=flat-square&logo=github)](https://github.com/pockysman/yangitu/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-30D158?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2011%20(x64)-0078D4?style=flat-square&logo=windows11)](https://github.com/pockysman/yangitu/releases/latest)
[![Built with Rust & Tauri 2](https://img.shields.io/badge/built%20with-Rust%20%2B%20Tauri%202-DEA584?style=flat-square&logo=rust)](src-tauri/Cargo.toml)

[Preview](#preview) · [Features](#key-features) · [How It Works](#how-it-works) · [Why Yangitu](#why-choose-yangitu) · [Installation](#installation) · [Build from Source](#build-from-source) · [License](#license)

</div>

---

<p align="center">
  <img src="docs/screenshots/hero-desktop.png" alt="Yangitu Desktop Preview showing OLED Dynamic Island, Top-Right Status Pills, Liquid Glass Settings, and Dock" width="100%" />
</p>

## Preview

| Liquid Glass Dock | Top-Right Status Pills & Power Menu |
| :---: | :---: |
| ![Liquid Glass Dock](docs/screenshots/dock-hover.png) | ![Top-Right Status Pills and Power Menu](docs/screenshots/status-pills.png) |

| Dynamic Island & Synced Lyrics | Dock & Taskbar Customization |
| :---: | :---: |
| ![Dynamic Island Settings](docs/screenshots/settings-dynamic-island.png) | ![Dock and Taskbar Settings](docs/screenshots/settings-dock.png) |

| Status Pills & Power Menu Styles | About & Update Checker |
| :---: | :---: |
| ![Status and Share Settings](docs/screenshots/settings-status.png) | ![About and Update Checker](docs/screenshots/settings-about.png) |

---

## Key Features

### OLED Dynamic Island
- **True Matte-Black (`#000000`) Floating Pill** with GPU-accelerated spring morphing, smart auto-hide, and top-center hover reveal.
- **5 Customizable Tabs**: **Media**, **Notification History**, **Focus**, **Quick Share**, and **Calendar** (with Google Calendar `.ics` sync).
- **Live Synced Karaoke Lyrics**: Supports Indonesian, Dangdut, Japanese, Korean, Chinese, and Arabic tracks with **offline Romanization**, adjustable font size, word/line highlight color, and optional artwork color matching.
- **Compact Alcove Mode & Idle Clock**: Collapses to a sleek pill showing either a mini player or a toggleable idle clock when status pills are hidden.
- **Interactive Media Controls**: Drag-to-seek progress bar, album-artwork-colored visualizer bars, and auto-scrolling track title.
- **Smart System HUDs**: Replaces native Windows OSD for Volume and Brightness, plus live banners for **Charging**, **Unplugged**, **Low Battery**, **Energy Saver**, **WhatsApp & Calls**, **Screenshot Previews** (auto-dismiss or click to open), and **Update Available** reminders.

### Liquid Glass Dock
- **120fps GPU-Scaled Magnification**: Smooth spring-damped hover scaling using mathematical rest centers with zero layout jitter.
- **Full Customization**: `Small`, `Medium`, and `Large` icon sizes; selectable Files icon (`Finder`, `Blue Folder`, or `Windows`); customizable running-app dot color; and `Launchpad` vs `Windows Home` launcher action.
- **Smart Auto-Hide & Animations**: Adjustable auto-hide delay (`0.5–10s`, default `3.0s`), smooth slide-down hiding, and `Genie` or `Slide` window transition styles.
- **Fail-Safe Taskbar Toggle**: Optionally hide the native Windows Taskbar with automatic multi-layer restoration on exit, crash, uninstall, or hotkey.

### Top-Right Status Pills
- **Unified Glass Capsules**:
  - **USB External Drive**: Appears dynamically only when removable storage is attached, with one-click safe **Eject**.
  - **Wi-Fi**: Native Win32 WLAN scanner, live signal strength bars, network switching, and quick access to system settings.
  - **Volume**: Clean per-app **Core Audio Volume Mixer** popover.
  - **Date & Clock**: `12h` or `24h` format with quick jump to Calendar and Date & Time settings.
  - **Battery**: Live percentage with green plug charging icon, yellow Energy Saver indicator, and red alert below `10%`.
  - **System Tray**: Animated popover listing minimized tray items right inside the pill bar.
  - **Power Menu**: Choose a `Windows` or `Apple` icon and `macOS Cards` or `Classic Menu` style for Sleep, Restart, and Shut Down.
- **Fullscreen Aware**: Automatically hides when apps are maximized or fullscreen so window close buttons stay clickable.

### Themes, Performance & Peace of Mind
- **3 Clean Themes**: `Liquid Glass`, `Dark Mode`, and `Light Mode` — paired with **Adaptive Wallpaper Color**, custom **Accent Color**, and **Liquid Glass Opacity (`15–95%`)**.
- **Native Look & Feel**: Bundled display/text typography and crisp modern desktop icons.
- **Turbo Mode**: Drops memory usage dramatically (down to ~11.8 MB RAM in Turbo Mode) while keeping features intact.
- **Bilingual UI**: Switch seamlessly between **English** and **Bahasa Indonesia**.
- **Background-Friendly**: Closes cleanly to the System Tray (`Yangitu Settings` & `Quit Yangitu`), supports **Start with Windows**, includes an **opt-in GitHub Crash Reporter**, and checks **GitHub Releases** automatically to notify you when a newer version is available.

---

## How It Works

Yangitu pairs a lightweight **Rust + Win32/WinRT core engine** with **GPU-composited transparent WebView2 overlay windows**. Instead of modifying Windows system files or replacing `explorer.exe`, it listens to native Windows APIs in the background and renders reactive floating glass surfaces on top of your desktop.

```mermaid
flowchart TD
    subgraph OS["Windows 11 Native OS Layer"]
        SMTC["SMTC Media Sessions"]
        AUDIO["Core Audio & Endpoints"]
        WLAN["Win32 WLAN API"]
        PWR["Power, Battery & Display API"]
        NOTIF["Notifications & Screenshots"]
        SHELL["Win32 Shell, DWM & Taskbar"]
        USB["Removable Drive IOCTL"]
    end

    subgraph CORE["Rust Core Engine (src-tauri/src)"]
        MEDIA["media_smtc.rs & lyrics.rs"]
        TRANS["transliterate.rs (Offline Romanizer)"]
        MIX["audio_mixer.rs"]
        WIFI["wifi_manager.rs"]
        SYS["system_control.rs & wallpaper.rs"]
        WATCH["social_notif.rs & screenshot_watcher.rs"]
        DRV["usb_drives.rs & tray_items.rs"]
        GUARD["win32_shell.rs (Taskbar Safety Guard)"]
        UPD["updater.rs & crash_reporter.rs"]
    end

    subgraph IPC["Tauri 2 Bridge"]
        BUS["Typed Commands & Push Events"]
    end

    subgraph UI["Transparent WebView2 Overlays (src/windows)"]
        ISLAND["NotchWindow (Dynamic Island)"]
        DOCK["DockWindow (Liquid Glass Dock)"]
        PILLS["StatusPillsWindow & Popovers"]
        SET["SettingsWindow (Live Previews)"]
    end

    SMTC --> MEDIA
    MEDIA --> TRANS
    AUDIO --> MIX
    WLAN --> WIFI
    PWR --> SYS
    NOTIF --> WATCH
    USB --> DRV
    SHELL --> GUARD

    MEDIA --> BUS
    TRANS --> BUS
    MIX --> BUS
    WIFI --> BUS
    SYS --> BUS
    WATCH --> BUS
    DRV --> BUS
    GUARD --> BUS
    UPD --> BUS

    BUS --> ISLAND
    BUS --> DOCK
    BUS --> PILLS
    BUS --> SET
```

### Runtime Lifecycle
1. **Launch & Guard**: Starts as a single-instance background tray app, loads UTF-8 config (`%APPDATA%\yangitu\config.json`), samples your wallpaper palette, and arms the Taskbar Safety Guard.
2. **Native Monitoring**: Rust background tasks listen to Windows media, audio, Wi-Fi, USB, battery, screenshot, and notification events with minimal CPU overhead.
3. **Reactive Overlays**: State updates flow over Tauri 2 IPC into independent transparent overlay windows animated on the GPU with spring physics.
4. **Clean Shutdown**: Closing Settings minimizes to the tray; quitting via the tray menu, uninstalling, or pressing the emergency shortcut always restores the native Windows Taskbar.

---

## Why Choose Yangitu?

| Capability | Yangitu | Typical Desktop Customizers |
| :--- | :--- | :--- |
| **Core Engine** | Compiled **native Rust + Win32/WinRT APIs** | Heavy interpreted scripts or bulky runtimes |
| **Memory Footprint** | Ultra-lightweight (~11–50 MB RAM with Turbo Mode) | Often 200–500+ MB idle memory |
| **System Safety** | **Zero DLL injection or system-file patching**; fail-safe auto-restoring Taskbar Guard | Invasive shell hooking or manual file edits |
| **All-in-One Package** | Dynamic Island, Dock, Status Pills, Per-App Volume Mixer, Wi-Fi Manager, USB Eject & Offline Romanized Lyrics in one **11.7 MB installer** | Requires juggling 4–6 separate utilities and plugins |
| **Lyrics & Global Scripts** | Built-in synced lyrics with **offline JP/KR/ZH/AR Romanization** | Usually unavailable or online-only |
| **Privacy & Licensing** | **100% free & open-source (MIT)**, zero ads, opt-in crash reports, direct update checks | Closed-source, ad-supported, or paid add-ons |

---

## Installation

1. Download **`Yangitu-Setup-1.3.0.exe`** from the [Latest Release](https://github.com/pockysman/yangitu/releases/latest).
2. Run the installer — no administrator privileges are required.
   - Upgrading from an older version automatically removes the previous build before installing the new release.
   - When setup finishes, Yangitu launches directly into **Quick Start Settings**.
3. If Windows SmartScreen appears for an unsigned open-source installer, click **More info** → **Run anyway**.

**Release Checksum (`v1.3.0`):**
- File: `Yangitu-Setup-1.3.0.exe` (`11.76 MB` / `12,330,035 bytes`)
- SHA-256: `C67767EBD8C04BC55E7A67D51304C47B24099DF58FA08EEF312BE77E9CAF7A19`

**Requirements:** Windows 11 (64-bit) with Microsoft Edge WebView2 Runtime (pre-installed on Windows 11).

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + Space` | Open Spotlight search / app launcher |
| `Ctrl + Alt + Shift + T` | Emergency restore native Windows Taskbar |

---

## Safety & Taskbar Recovery

Yangitu **never modifies Windows system files**. If the Windows Taskbar ever remains hidden after a force-kill or unexpected power loss:
- Press **`Ctrl + Alt + Shift + T`**, or
- Open **Yangitu Settings → Restore Taskbar**, or
- Run [`Restore-Windows-Taskbar.bat`](Restore-Windows-Taskbar.bat) from the repository or install folder.

---

## Build from Source

### Prerequisites
- [Node.js](https://nodejs.org/) 18+
- [Rust](https://rustup.rs/) (stable MSVC or GNU toolchain)
- [Inno Setup 6](https://jrsoftware.org/isinfo.php) (only needed for building the Windows Setup `.exe`)

### Commands
```bash
# Install frontend dependencies
npm install

# Type-check React/TypeScript UI
npm run typecheck

# Run Rust unit tests
cargo test --lib --manifest-path src-tauri/Cargo.toml

# Build production frontend bundle
npm run build

# Build Windows Setup installer (dist-installer/Yangitu-Setup-1.3.0.exe)
npm run build:installer
```

---

## License

This project is open-source and released under the **[MIT License](LICENSE)**.
Copyright © 2026 [pockysman](https://github.com/pockysman).
