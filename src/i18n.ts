export type Lang = "en" | "id";

const STRINGS: Record<string, { en: string; id: string }> = {
  // Sidebar groups & tabs
  "group.notifications": { en: "Notifications", id: "Notifikasi" },
  "group.liveActivities": { en: "Live Activities", id: "Aktivitas Langsung" },
  "group.yangitu": { en: "Yangitu", id: "Yangitu" },

  "tab.home": { en: "Quick Start", id: "Beranda" },
  "tab.status": { en: "Status & Share", id: "Kanan Atas & Berbagi" },
  "tab.safety": { en: "Safety & Crash", id: "Keamanan & Crash" },
  "tab.general": { en: "General", id: "Umum" },
  "tab.sound": { en: "Sound", id: "Suara" },
  "tab.display": { en: "Display", id: "Layar" },
  "tab.dock": { en: "Dock & Taskbar", id: "Dock & Taskbar" },
  "tab.dynamicIsland": { en: "Dynamic Island", id: "Dynamic Island" },
  "tab.nowPlaying": { en: "Now Playing", id: "Sedang Diputar" },
  "tab.shelf": { en: "Quick Share", id: "Quick Share" },
  "tab.widgets": { en: "Widgets & Spotlight", id: "Widget & Spotlight" },
  "tab.appearance": { en: "Appearance", id: "Tampilan" },
  "tab.notifications": { en: "Notifications", id: "Notifikasi" },
  "tab.crashReports": { en: "Crash Reports", id: "Laporan Crash" },
  "tab.about": { en: "About", id: "Tentang" },

  // Sidebar footer
  "btn.restoreTaskbar": { en: "Restore Taskbar", id: "Pulihkan Taskbar" },
  "btn.closeToTray": { en: "Close to Tray", id: "Tutup ke Tray" },
  "btn.quitYangitu": { en: "Quit Yangitu", id: "Keluar Yangitu" },
  "quit.title": { en: "Quit Yangitu?", id: "Keluar dari Yangitu?" },
  "quit.desc": {
    en: "All overlays will close and your original Windows Taskbar & notification banners will be restored.",
    id: "Semua overlay akan ditutup dan Taskbar serta notifikasi bawaan Windows akan dikembalikan.",
  },
  "quit.confirm": { en: "Quit App", id: "Keluar Aplikasi" },

  // Icon & Widget Style (#1)
  "iconStyle.title": { en: "Icon & widget style", id: "Gaya ikon & widget" },
  "iconStyle.default": { en: "Default", id: "Default" },
  "iconStyle.dark": { en: "Dark", id: "Gelap" },
  "iconStyle.clear": { en: "Clear", id: "Bening" },
  "iconStyle.tinted": { en: "Tinted", id: "Berwarna" },
  "iconStyle.light": { en: "Light", id: "Terang" },
  "iconStyle.auto": { en: "Auto", id: "Otomatis" },
  "iconStyle.colorLabel": {
    en: "Icon, widget & folder color",
    id: "Warna ikon, widget & folder",
  },

  // Lyrics Auto-Sync (#4)
  "di.autoSync": { en: "Auto-Sync Lyrics", id: "Auto-Sync Lirik" },
  "di.autoSyncDesc": {
    en: "Auto-adjusts timing for music videos & playback lag",
    id: "Otomatis sesuaikan timing lirik untuk MV & jeda pemutaran",
  },

  // Status Pills Position & Split (#6, #7, #8)
  "status.position": { en: "Corner Position", id: "Posisi Sudut" },
  "status.posTopLeft": { en: "Top Left", id: "Kiri Atas" },
  "status.posTopRight": { en: "Top Right", id: "Kanan Atas" },
  "status.posBottomLeft": { en: "Bottom Left", id: "Kiri Bawah" },
  "status.posBottomRight": { en: "Bottom Right", id: "Kanan Bawah" },
  "status.splitMode": { en: "Split Mode (Left & Right)", id: "Mode Split (Kiri & Kanan)" },
  "status.splitModeDesc": {
    en: "Choose which pills sit on the left and right edges",
    id: "Atur pil mana yang tampil di sisi kiri dan kanan",
  },
  "status.splitEdge": { en: "Split Edge", id: "Tepi Layar" },
  "status.edgeTop": { en: "Top", id: "Atas" },
  "status.edgeBottom": { en: "Bottom", id: "Bawah" },

  // General
  "general.language": { en: "Language", id: "Bahasa" },
  "general.languageDesc": {
    en: "App display language",
    id: "Bahasa tampilan aplikasi",
  },
  "general.autostart": {
    en: "Start with Windows",
    id: "Nyala Saat Windows Hidup",
  },
  "general.autostartDesc": {
    en: "Auto-open after restart",
    id: "Buka otomatis setelah restart",
  },
  "general.turboMode": { en: "Turbo Mode", id: "Mode Turbo" },
  "general.turboModeDesc": {
    en: "Lower RAM & fewer animations",
    id: "Hemat RAM & minim animasi",
  },
  "di.lyricColor": { en: "Lyric Highlight Color", id: "Warna Sorotan Lirik" },
  "di.lyricColorDesc": {
    en: "Active karaoke text color",
    id: "Warna teks lirik aktif",
  },
  "di.romanize": {
    en: "Romanize Lyrics",
    id: "Ubah Lirik ke Latin",
  },
  "di.romanizeDesc": {
    en: "JP, KR, AR & CN to Latin",
    id: "Jepang, Korea & Arab ke Latin",
  },
  "di.lyricMatchArt": {
    en: "Match Lyric to Artwork",
    id: "Warna Lirik Ikuti Lagu",
  },
  "di.lyricMatchArtDesc": {
    en: "Auto-color from album cover",
    id: "Otomatis dari sampul lagu",
  },
  "di.lyricSize": { en: "Lyric Text Size", id: "Ukuran Teks Lirik" },
  "di.lyricSizeHint": {
    en: "Default: 12 px • Max: 18 px",
    id: "Bawaan: 12 px • Maks: 18 px",
  },
  "di.screenshotHud": {
    en: "Screenshot Alerts",
    id: "Notif Screenshot",
  },
  "di.screenshotHudDesc": {
    en: "Preview inside Dynamic Island",
    id: "Pratinjau di Dynamic Island",
  },
  "dock.finderIcon": { en: "Files Icon", id: "Ikon Files" },
  "dock.finderIconDesc": {
    en: "Pick your folder style",
    id: "Pilih gaya ikon folder",
  },
  "dock.iconFinder": { en: "Finder", id: "Finder" },
  "dock.iconBlueFolder": { en: "Blue Folder", id: "Folder Biru" },
  "dock.iconWindows": { en: "Windows", id: "Windows" },
  "status.customPills": { en: "Status Pills", id: "Isi Status Pill" },
  "status.customPillsDesc": {
    en: "Show or hide top-right pills",
    id: "Pilih ikon di kanan atas",
  },
  "status.powerLogo": { en: "Power Icon", id: "Ikon Daya" },
  "status.powerLogoDesc": {
    en: "Windows or Apple logo",
    id: "Logo Windows atau Apple",
  },
  "status.clickPowerTo": {
    en: "Sleep, Restart & Shut Down",
    id: "Menu Sleep, Restart & Shut Down",
  },
  "power.title": { en: "Power", id: "Daya" },
  "power.sleep": { en: "Sleep", id: "Tidur (Sleep)" },
  "power.restart": { en: "Restart", id: "Mulai Ulang (Restart)" },
  "power.shutdown": { en: "Shut Down", id: "Matikan (Shut Down)" },
  "ss.saved": { en: "Screenshot Saved", id: "Tangkapan Layar" },
  "ss.open": { en: "Open", id: "Buka" },
  "bat.lowPowerEnabled": { en: "Low Power Mode enabled", id: "Mode Hemat Daya aktif" },
  "bat.lowBattery": { en: "Low Battery", id: "Baterai lemah" },
  "bat.batteryLabel": { en: "Battery", id: "Baterai" },
  "di.customTabs": {
    en: "Dynamic Island Tabs",
    id: "Tab Dynamic Island",
  },
  "di.customTabsDesc": {
    en: "Choose tabs when opened",
    id: "Pilih tab saat dibuka",
  },
  "dock.animStyle": {
    en: "Window Animation",
    id: "Animasi Jendela",
  },
  "dock.animStyleDesc": {
    en: "Genie or Slide effect",
    id: "Efek Genie atau Slide",
  },
  "dock.animGenie": { en: "Genie", id: "Genie" },
  "dock.animSlide": { en: "Slide", id: "Slide" },
  "usb.title": { en: "External Drives", id: "Flash Drive / USB" },
  "usb.subtitle": { en: "Safely eject removable storage", id: "Lepas penyimpanan eksternal dengan aman" },
  "usb.empty": { en: "No USB flash drives connected", id: "Tidak ada flash drive terhubung" },
  "usb.open": { en: "Open", id: "Buka" },
  "usb.eject": { en: "Eject", id: "Eject" },
  "usb.free": { en: "free", id: "kosong" },
  "status.clickUsbTo": {
    en: "Shows only when a flash drive is plugged in; click to Open or Eject",
    id: "Muncul hanya saat flash disk terpasang; klik untuk Buka atau Eject",
  },
  "notch.notifs": { en: "History", id: "Riwayat" },
  "notifs.title": { en: "Notifications", id: "Riwayat Notifikasi" },
  "notifs.clearAll": { en: "Clear", id: "Hapus" },
  "notifs.empty": {
    en: "No recent notifications yet",
    id: "Belum ada riwayat notifikasi",
  },
  "dock.indicatorColor": { en: "Running App Dot Color", id: "Warna Titik Aplikasi Aktif" },
  "dock.indicatorColorDesc": {
    en: "Changes the glowing dot beneath running apps in the Dock",
    id: "Mengubah warna titik di bawah ikon aplikasi yang sedang berjalan",
  },
  "di.whatsappHud": { en: "Chat Notifications", id: "Notifikasi Chat" },
  "di.whatsappHudDesc": {
    en: "WhatsApp, Discord, Telegram & LINE in Dynamic Island",
    id: "WhatsApp, Discord, Telegram & LINE di Dynamic Island",
  },
  "di.callHud": { en: "Incoming Call Banners", id: "Banner Panggilan Masuk" },
  "di.callHudDesc": {
    en: "Shows caller banner with red Decline & green Answer buttons",
    id: "Menampilkan banner telepon dengan tombol Tolak merah & Jawab hijau",
  },
  "di.testWhatsapp": { en: "Test WhatsApp", id: "Uji WhatsApp" },
  "di.testCall": { en: "Test Call", id: "Uji Telepon" },
  "gcal.title": { en: "Google Calendar Sync", id: "Sinkronisasi Google Calendar" },
  "gcal.desc": {
    en: "Paste your Google Calendar secret iCal (.ics) URL to sync events automatically",
    id: "Tempel tautan iCal (.ics) rahasia Google Calendar untuk sinkronisasi otomatis",
  },
  "gcal.placeholder": {
    en: "https://calendar.google.com/calendar/ical/.../basic.ics",
    id: "https://calendar.google.com/calendar/ical/.../basic.ics",
  },
  "gcal.syncNow": { en: "Sync Now", id: "Sinkronkan" },
  "gcal.openGuide": { en: "Open Google Calendar", id: "Buka Google Calendar" },
  "general.soundHud": { en: "Sound HUD", id: "HUD Suara" },
  "general.soundHudDesc": {
    en: "Shows when volume changes",
    id: "Tampil saat volume berubah",
  },
  "general.brightnessHud": { en: "Brightness HUD", id: "HUD Kecerahan" },
  "general.brightnessHudDesc": {
    en: "Shows when brightness changes",
    id: "Tampil saat kecerahan berubah",
  },
  "general.batteryHud": {
    en: "Charger Alerts",
    id: "Notif Charger",
  },
  "general.batteryHudDesc": {
    en: "Alert on plug & unplug",
    id: "Tampil saat colok & lepas",
  },
  "general.adaptiveTint": { en: "Adaptive Wallpaper Color", id: "Warna Ikuti Wallpaper" },
  "general.statusPills": {
    en: "Top-Right Status Pills",
    id: "Pil Kanan Atas",
  },
  "general.statusPillsDesc": {
    en: "Quick icons at top right",
    id: "Ikon cepat di kanan atas",
  },
  "status.autoHide": {
    en: "Auto-Hide on Fullscreen",
    id: "Sembunyi Saat Fullscreen",
  },
  "status.autoHideDesc": {
    en: "Keeps close button clickable",
    id: "Tombol tutup tetap bisa diklik",
  },
  "status.clickActions": { en: "Click Actions", id: "Fungsi Klik" },
  "status.clickDateTo": {
    en: "Open Calendar",
    id: "Buka Kalender",
  },
  "status.clickBatTo": {
    en: "Open Power Settings",
    id: "Buka Pengaturan Baterai",
  },
  "status.clickClockTo": {
    en: "Open Time Settings",
    id: "Buka Pengaturan Jam",
  },
  "status.clickTrayTo": {
    en: "Open background apps",
    id: "Buka aplikasi tray",
  },
  "status.timeFormat": { en: "Time Format", id: "Format Jam" },
  "status.timeFormatDesc": {
    en: "12-hour or 24-hour clock",
    id: "Format 12 atau 24 jam",
  },
  "status.12h": { en: "12-Hour", id: "12 Jam" },
  "status.24h": { en: "24-Hour", id: "24 Jam" },
  "tray.title": { en: "System Tray", id: "System Tray" },
  "tray.subtitle": { en: "Background & minimized apps", id: "Aplikasi latar belakang & minimize" },
  "tray.empty": { en: "No background tray apps running", id: "Tidak ada aplikasi tray berjalan" },
  "tray.minimized": { en: "Minimized", id: "Di-minimize" },
  "tray.inTray": { en: "In Tray", id: "Di Tray" },
  "tray.open": { en: "Open", id: "Buka" },
  "tray.quitApp": { en: "Quit app", id: "Tutup aplikasi" },
  "tray.settings": { en: "Settings", id: "Pengaturan" },
  "tray.spotlight": { en: "Spotlight", id: "Spotlight" },
  "tray.hideTaskbar": { en: "Hide Taskbar", id: "Sembunyikan Taskbar" },
  "tray.showTaskbar": { en: "Show Taskbar", id: "Tampilkan Taskbar" },
  "tray.quitYangitu": { en: "Quit Yangitu", id: "Keluar Yangitu" },
  "safety.title": { en: "Emergency Taskbar Recovery", id: "Pemulihan Darurat Taskbar" },
  "safety.desc": {
    en: "Restore the Windows taskbar immediately if it is ever hidden",
    id: "Pulihkan taskbar Windows kapan saja jika tiba-tiba tersembunyi",
  },
  "sec.basics": { en: "Basics", id: "Dasar" },
  "sec.theme": { en: "Theme", id: "Tema" },
  "sec.quick": { en: "Quick Switches", id: "Sakelar Utama" },
  "sec.alerts": { en: "Notifications in Dynamic Island", id: "Notifikasi di Dynamic Island" },
  "sec.spotlight": { en: "Spotlight", id: "Spotlight" },
  "general.hideTaskbar": {
    en: "Hide Windows Taskbar",
    id: "Sembunyikan Taskbar Windows",
  },
  "general.hideTaskbarDesc": {
    en: "Restores automatically on exit",
    id: "Otomatis kembali saat keluar",
  },
  "dock.winAutoHide": {
    en: "Windows Auto-Hide Taskbar",
    id: "Otomatis Sembunyikan Taskbar Windows",
  },
  "dock.winAutoHideDesc": {
    en: "Enables Windows 'Automatically hide the taskbar'",
    id: "Aktifkan opsi 'Automatically hide the taskbar' Windows",
  },

  // Dynamic Island
  "di.enable": { en: "Enable Dynamic Island", id: "Aktifkan Dynamic Island" },
  "di.enableDesc": {
    en: "Floating pill at top center",
    id: "Pil melayang di tengah atas",
  },
  "di.topOffset": { en: "Top Margin", id: "Jarak dari Atas" },
  "di.scale": { en: "Island Scale", id: "Ukuran Island" },
  "di.autoHide": { en: "Auto-Hide when Idle", id: "Sembunyi Saat Idle" },
  "di.autoHideDesc": {
    en: "Hover top center to show",
    id: "Arahkan kursor ke atas",
  },
  "di.idleClock": { en: "Clock in Dynamic Island", id: "Jam di Dynamic Island" },
  "di.idleClockDesc": {
    en: "Show clock when pills hide",
    id: "Tampil jam saat pil sembunyi",
  },
  "preview.live": { en: "Preview", id: "Pratinjau" },
  "di.lyrics": { en: "Synced Lyrics", id: "Lirik Tersinkron" },
  "di.lyricsDesc": {
    en: "Off shows mini player pill",
    id: "Mati tampilkan mini player",
  },
  "di.lyricsOffset": {
    en: "Lyric Sync Offset",
    id: "Sinkron Waktu Lirik",
  },
  "di.hideNativeOsd": {
    en: "Hide Windows Volume Popup",
    id: "Sembunyikan Popup Volume Windows",
  },
  "di.hideNativeOsdDesc": {
    en: "Use Yangitu HUD only",
    id: "Pakai HUD Yangitu saja",
  },
  "di.batteryHud": {
    en: "Charging Alerts",
    id: "Notif Mengisi Daya",
  },
  "di.batteryHudDesc": {
    en: "Alert on plug & unplug",
    id: "Tampil saat colok & lepas",
  },
  "di.testCharging": { en: "Test Charging", id: "Uji Mengisi" },
  "di.testUnplugged": { en: "Test Unplugged", id: "Uji Dilepas" },
  "di.lowBatteryHud": {
    en: "Low Battery Alert",
    id: "Notif Baterai Lemah",
  },
  "di.lowBatteryHudDesc": {
    en: "Alert at 20% or Energy Saver",
    id: "Saat 20% atau Hemat Daya",
  },
  "di.testLowBattery": { en: "Test Low Battery", id: "Uji Baterai Lemah" },

  // Sound / Display
  "sound.showHud": { en: "Show Sound HUD", id: "Tampilkan HUD Suara" },
  "sound.showHudDesc": {
    en: "Displays the Alcove Sound pill whenever system volume changes",
    id: "Menampilkan pil Suara Alcove setiap volume berubah",
  },
  "sound.test": { en: "Test Volume HUD", id: "Uji HUD Volume" },
  "display.showHud": { en: "Show Brightness HUD", id: "Tampilkan HUD Kecerahan" },
  "display.showHudDesc": {
    en: "Displays the Alcove Brightness pill when screen brightness changes",
    id: "Menampilkan pil Kecerahan Alcove saat kecerahan layar berubah",
  },
  "display.test": { en: "Test Brightness HUD", id: "Uji HUD Kecerahan" },

  // Appearance
  "app.accent": { en: "Accent Color", id: "Warna Aksen" },
  "app.contrast": { en: "Glass Contrast", id: "Kontras Kaca" },
  "app.menuBar": { en: "Top Menu Bar (Optional)", id: "Menu Bar Atas (Opsional)" },
  "app.menuBarDesc": {
    en: "OFF by default for Clean Mode",
    id: "Mati secara default untuk Mode Bersih",
  },

  // Dock
  "dock.enable": { en: "Enable Liquid Glass Dock", id: "Aktifkan Dock Liquid Glass" },
  "dock.iconSize": { en: "Icon Size", id: "Ukuran Ikon" },
  "dock.small": { en: "Small", id: "Kecil" },
  "dock.medium": { en: "Medium", id: "Sedang" },
  "dock.large": { en: "Large", id: "Besar" },
  "dock.magnification": { en: "Magnification", id: "Pembesaran Ikon" },
  "dock.offset": { en: "Offset Tuning", id: "Jarak dari Bawah" },
  "dock.autoHide": {
    en: "Auto-Hide on Maximized Windows",
    id: "Sembunyikan Saat Aplikasi Fullscreen / Maximize",
  },
  "dock.autoHideDesc": {
    en: "Reveals only when cursor touches bottom edge",
    id: "Muncul kembali hanya saat kursor menyentuh tepi paling bawah",
  },
  "dock.anim": {
    en: "macOS Minimize & Close Animation",
    id: "Animasi Minimize & Tutup ala macOS",
  },
  "dock.pinned": { en: "Pinned Apps", id: "Aplikasi Tersemat" },
  "dock.addApp": { en: "Add App", id: "Tambah Aplikasi" },
  "dock.launchpadAction": { en: "Launchpad Opens", id: "Fungsi Tombol Launchpad" },
  "dock.launchpadActionDesc": {
    en: "Choose between Yangitu Launchpad or native Windows Home",
    id: "Pilih antara Launchpad Yangitu atau Windows Home asli",
  },
  "dock.launchpadYangitu": { en: "Launchpad", id: "Launchpad" },
  "dock.launchpadWindows": { en: "Windows Home", id: "Windows Home" },

  // HUD / Notch
  "hud.sound": { en: "Sound", id: "Suara" },
  "hud.brightness": { en: "Brightness", id: "Kecerahan" },
  "hud.charging": { en: "Charging", id: "Mengisi Daya" },
  "hud.unplugged": { en: "Unplugged", id: "Charger Dilepas" },
  "hud.lowBattery": { en: "Low Battery", id: "Baterai Lemah" },
  "hud.focusOn": { en: "Focus On", id: "Mode Fokus Aktif" },
  "hud.focusOff": { en: "Focus Off", id: "Mode Fokus Mati" },
  "hud.focusDone": { en: "Focus Complete", id: "Sesi Fokus Selesai" },
  "notch.notPlaying": { en: "Not Playing", id: "Tidak Memutar" },
  "notch.playHint": { en: "Play music to control", id: "Putar musik untuk mengontrol" },
  "notch.system": { en: "Calendar", id: "Tanggal" },
  "notch.calendar": { en: "Calendar", id: "Tanggal" },
  "notch.shelf": { en: "Quick Share", id: "Quick Share" },
  "notch.quickShare": { en: "Quick Share", id: "Quick Share" },
  "notch.focus": { en: "Focus", id: "Fokus" },
  "notch.media": { en: "Media", id: "Media" },
  "cal.appointments": { en: "Appointments", id: "Janji" },
  "cal.newEvent": { en: "New", id: "Tambah" },
  "cal.titlePlaceholder": { en: "Appointment title…", id: "Judul janji…" },
  "cal.add": { en: "Save", id: "Simpan" },
  "cal.empty": { en: "No appointments on this day", id: "Belum ada janji di tanggal ini" },
  "cal.today": { en: "Today", id: "Hari ini" },
  "cal.upcoming": { en: "Upcoming", id: "Mendatang" },
  "focus.dnd": { en: "Do Not Disturb", id: "Jangan Ganggu" },
  "focus.work": { en: "Work", id: "Kerja" },
  "focus.study": { en: "Study", id: "Belajar" },
  "focus.start": { en: "Start Focus", id: "Mulai Fokus" },
  "focus.end": { en: "End Focus", id: "Akhiri Fokus" },
  "focus.dndHint": {
    en: "Silences Windows notifications",
    id: "Menonaktifkan notifikasi Windows",
  },
  "qs.pickFile": { en: "Pick File", id: "Pilih File" },
  "qs.openApp": { en: "Quick Share", id: "Quick Share" },
  "qs.wifiLink": { en: "Wi-Fi Link", id: "Tautan Wi-Fi" },
  "qs.linkCopied": { en: "Wi-Fi Link Copied", id: "Tautan Wi-Fi Disalin" },
  "qs.empty": {
    en: "Pick or drop a file to share nearby",
    id: "Pilih atau tarik file untuk dibagikan",
  },
  "qs.detected": {
    en: "Google Quick Share ready",
    id: "Google Quick Share siap",
  },
  "qs.nearbyFallback": {
    en: "Windows Nearby & Wi-Fi Share",
    id: "Nearby Windows & Wi-Fi Share",
  },

  // Crash reports
  "crash.enable": {
    en: "Auto-Report Crashes to GitHub",
    id: "Kirim Laporan Crash Otomatis ke GitHub",
  },
  "crash.enableDesc": {
    en: "Posts panic, native SEH, and UI error logs as comments on your GitHub Issue",
    id: "Mengirim log error panic, SEH native, dan UI sebagai komentar ke GitHub Issue kamu",
  },
  "crash.sendTest": {
    en: "Send Test Crash Report to GitHub",
    id: "Kirim Tes Laporan Crash ke GitHub",
  },
  "crash.openLogs": { en: "Open Logs Folder", id: "Buka Folder Log" },

  // Control Center / Spotlight
  "cc.display": { en: "Display", id: "Layar" },
  "cc.sound": { en: "Sound", id: "Suara" },
  "cc.autoHideDock": { en: "Auto-Hide Dock", id: "Sembunyikan Dock" },
  "cc.widgets": { en: "Widgets", id: "Widget" },
  "cc.openSettings": { en: "Open Yangitu Settings…", id: "Buka Pengaturan Yangitu…" },
  "cc.hideTaskbar": { en: "Hide Windows Taskbar", id: "Sembunyikan Taskbar Windows" },
  "cc.showTaskbar": { en: "Show Windows Taskbar", id: "Tampilkan Taskbar Windows" },
  "sp.placeholder": {
    en: "Spotlight Search — apps, files, math, units, actions…",
    id: "Pencarian Spotlight — aplikasi, file, hitung, konversi, aksi…",
  },
  "general.adaptiveTintDesc": {
    en: "Matches your wallpaper color",
    id: "Ikuti warna wallpaper",
  },
  "general.accentColor": {
    en: "Accent Color",
    id: "Warna Aksen",
  },
  "general.accentColorDesc": {
    en: "Button & slider color",
    id: "Warna tombol & penggeser",
  },
  "general.accentAutoDisabled": {
    en: "Off while adaptive color is on",
    id: "Mati saat warna adaptif aktif",
  },
  "general.glassOpacity": {
    en: "Glass Opacity",
    id: "Opasitas Kaca",
  },
  "general.glassOpacityDesc": {
    en: "Clear to solid (15%–95%)",
    id: "Bening ke pekat (15%–95%)",
  },
  "dock.enableDesc": {
    en: "Floating dock at screen bottom",
    id: "Dock melayang di bawah layar",
  },
  "dock.animDesc": {
    en: "Smooth minimize & restore",
    id: "Animasi minimize & buka halus",
  },
  "dock.autoHideDelay": {
    en: "Auto-Hide Delay",
    id: "Jeda Sembunyi Dock",
  },
  "dock.autoHideDelayDesc": {
    en: "Wait time before hiding (3.0s)",
    id: "Tunggu sebelum sembunyi (3.0 dtk)",
  },
  "status.powerMenuStyle": {
    en: "Power Menu Style",
    id: "Gaya Menu Daya",
  },
  "status.powerMenuStyleDesc": {
    en: "Style when Power is clicked",
    id: "Tampilan saat Daya diklik",
  },
  "status.powerCards": {
    en: "macOS Cards",
    id: "Kartu macOS",
  },
  "status.powerClassic": {
    en: "Classic Menu",
    id: "Menu Klasik",
  },
  "status.clickWifiTo": {
    en: "Switch & join Wi-Fi",
    id: "Pilih & sambung Wi-Fi",
  },
  "status.clickVolumeTo": {
    en: "Master & app mixer",
    id: "Atur suara tiap aplikasi",
  },
  "update.available": {
    en: "Update Available",
    id: "Update Tersedia",
  },
  "update.upgrade": {
    en: "Upgrade",
    id: "Upgrade",
  },
  "update.check": {
    en: "Check for Updates",
    id: "Cek Update",
  },
  "update.checking": {
    en: "Checking…",
    id: "Memeriksa…",
  },
  "update.upToDate": {
    en: "You're up to date",
    id: "Sudah versi terbaru",
  },
  "update.desc": {
    en: "A newer version of Yangitu is ready",
    id: "Versi terbaru Yangitu siap dipasang",
  },
  // Gaming Mode
  "tab.gaming": { en: "Gaming Mode", id: "Mode Gaming" },
  "gaming.enable": { en: "Enable Gaming Mode", id: "Aktifkan Mode Gaming" },
  "gaming.enableDesc": {
    en: "Auto-activate only when playing a game",
    id: "Otomatis aktif hanya saat bermain game",
  },
  "gaming.statusActive": { en: "Active in game", id: "Aktif di dalam game" },
  "gaming.statusIdle": { en: "Standby (no game detected)", id: "Siaga (belum ada game terdeteksi)" },
  "gaming.statusOff": { en: "Disabled", id: "Nonaktif" },
  "gaming.mediaLyrics": {
    en: "Show Media & Lyrics",
    id: "Tampilkan Media & Lirik",
  },
  "gaming.mediaLyricsDesc": {
    en: "Keep mini player & synced lyrics in Dynamic Island",
    id: "Tetap tampilkan musik & lirik di Dynamic Island",
  },
  "gaming.notifs": {
    en: "Show Notifications",
    id: "Tampilkan Notifikasi",
  },
  "gaming.notifsDesc": {
    en: "Allow calls, WhatsApp, HUD & battery alerts in-game",
    id: "Izinkan telepon, WhatsApp, HUD & notif baterai saat main",
  },
  "gaming.perfTitle": { en: "RAM & Speed Balance", id: "Keseimbangan RAM & Kecepatan" },
  "gaming.tierNormal": { en: "Normal", id: "Normal" },
  "gaming.tierNormalDesc": { en: "Full UI • 450ms sync", id: "UI lengkap • 450ms" },
  "gaming.tierGaming": { en: "Gaming (Auto)", id: "Gaming (Otomatis)" },
  "gaming.tierGamingDesc": { en: "Island only • 580ms • leaner RAM", id: "Island saja • 580ms • RAM hemat" },
  "gaming.tierTurbo": { en: "Turbo", id: "Turbo" },
  "gaming.tierTurboDesc": { en: "Lowest RAM • 750ms • min anim", id: "RAM terendah • 750ms • minim animasi" },
  "gaming.customTitle": { en: "Custom Game Executables", id: "Daftar Game Kustom (.exe)" },
  "gaming.customDesc": {
    en: "Add any .exe filename if a game isn't detected automatically",
    id: "Tambahkan nama file .exe jika game belum terdeteksi otomatis",
  },
  "gaming.customPlaceholder": { en: "e.g. mygame.exe", id: "misal: gameku.exe" },
  "gaming.add": { en: "Add", id: "Tambah" },
  "gaming.customEmpty": {
    en: "Auto-detects Steam, Epic, Riot, HoYoverse, Xbox, Roblox, Minecraft & fullscreen D3D games.",
    id: "Otomatis deteksi Steam, Epic, Riot, HoYoverse, Xbox, Roblox, Minecraft & game fullscreen.",
  },
  // Auto Monitor Scale
  "sec.display": { en: "Display", id: "Layar" },
  "display.autoScale": {
    en: "Auto-Adjust for Monitor Size",
    id: "Sesuaikan Otomatis Ukuran Monitor",
  },
  "display.autoScaleDesc": {
    en: "Automatically tunes Dock & Island scale for any monitor",
    id: "Menyesuaikan ukuran Dock & Island sesuai resolusi layar",
  },
  "display.detected": { en: "Detected", id: "Terdeteksi" },
  // Dock hover labels & live preview
  "dock.showLabels": { en: "Show App Name on Hover", id: "Tampilkan Nama Aplikasi" },
  "dock.showLabelsDesc": {
    en: "Floating name bubble above hovered Dock icon",
    id: "Munculkan nama aplikasi di atas ikon saat di-hover",
  },
  "dock.showPreview": { en: "Live Window Preview", id: "Preview Tab Terbuka" },
  "dock.showPreviewDesc": {
    en: "Preview unclosed windows above running apps",
    id: "Tampilkan pratinjau jendela aktif saat kursor di atas ikon",
  },
  "dock.minimized": { en: "Minimized", id: "Di-minimize" },
  // Save confirmation bar & unsaved dialog
  "settings.unsaved": { en: "You have unsaved changes", id: "Ada perubahan belum disimpan" },
  "settings.discard": { en: "Discard", id: "Batalkan" },
  "settings.saveChanges": { en: "Save Changes", id: "Simpan Perubahan" },
  "settings.saved": { en: "Settings saved", id: "Pengaturan disimpan" },
  "settings.unsavedTitle": { en: "Unsaved Changes", id: "Perubahan Belum Disimpan" },
  "settings.unsavedDesc": {
    en: "You modified settings without saving. Save before closing Settings?",
    id: "Ada perubahan yang belum disimpan. Simpan sebelum menutup Pengaturan?",
  },
  "settings.cancel": { en: "Keep Editing", id: "Kembali" },
  "settings.discardClose": { en: "Discard & Close", id: "Buang & Tutup" },
  "settings.saveClose": { en: "Save & Close", id: "Simpan & Tutup" },
  // Dynamic Island Hover Reveal Sensitivity
  "di.hoverSensitivity": { en: "Reveal Sensitivity", id: "Sensitivitas Muncul" },
  "di.hoverSensitivityDesc": {
    en: "How easily Dynamic Island appears at top center",
    id: "Seberapa mudah Dynamic Island muncul di atas tengah",
  },
  "di.sensLow": { en: "Low", id: "Rendah" },
  "di.sensMedium": { en: "Medium", id: "Sedang" },
  "di.sensHigh": { en: "High", id: "Tinggi" },
  // Dock Edit Mode (Long-press ×, Drag-to-Reorder, Empty + Slot)
  "dock.editDock": { en: "Edit Dock", id: "Edit Dock" },
  "dock.doneEditing": { en: "Done", id: "Selesai" },
  "dock.addAppSlot": { en: "Add App", id: "Tambah App" },
  "dock.addAppTitle": { en: "Add App to Dock", id: "Tambahkan Aplikasi ke Dock" },
  "dock.searchApps": { en: "Search installed apps…", id: "Cari aplikasi terpasang…" },
  "dock.allPinned": { en: "All apps are already in the Dock", id: "Semua aplikasi sudah ada di Dock" },
};

export function tr(lang: string | undefined, key: string): string {
  const entry = STRINGS[key];
  if (!entry) return key;
  return lang === "id" ? entry.id : entry.en;
}
