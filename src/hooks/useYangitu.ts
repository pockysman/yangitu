import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api, onConfigUpdated, onStateTick, onWindowResized } from "../api";
import type { YangituConfig, StateTick, WindowContextInfo } from "../types";

export const DEFAULT_CONFIG: YangituConfig = {
  config_version: 23,
  language: "en",
  launch_at_startup: false,
  theme: "liquid-glass",
  accent_color: "#0A84FF",
  adaptive_wallpaper_tint: true,
  blur_intensity: 28,
  glass_opacity: 35,
  menubar_enabled: false,
  menubar_transparent: true,
  status_pills_enabled: true,
  status_pills_auto_hide: true,
  status_pills_position: "top-right",
  status_pills_split: false,
  status_pills_split_edge: "top",
  status_pills_left_items: ["date", "clock"],
  status_pills_right_items: ["usb", "system", "wifi", "volume", "battery", "tray", "power"],
  status_pills_items: ["usb", "system", "wifi", "volume", "date", "battery", "clock", "tray", "power"],
  icon_style: "default",
  icon_style_tone: "auto",
  icon_tint_color: "auto",
  notifications: {
    default_duration_secs: 3.0,
    system_duration_secs: 3.5,
    queue_instead_of_replace: true,
    whatsapp: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
    discord: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
    telegram: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
    line: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
    calls: { enabled: true, duration_secs: 15.0, suppress_native_banner: true },
  },
  power_pill_logo: "windows",
  power_menu_style: "cards",
  time_format: "12h",
  turbo_mode: false,
  auto_scale_monitor: true,
  gaming: {
    enabled: false,
    show_media_and_lyrics: true,
    show_notifications: true,
    custom_games: [],
  },
  dock: {
    enabled: true,
    icon_size: 34,
    magnification: 1.45,
    bottom_margin: 6,
    auto_hide: false,
    auto_hide_delay_secs: 3.0,
    hide_windows_taskbar: false,
    auto_hide_windows_taskbar: true,
    show_running_apps: true,
    show_app_labels: true,
    show_window_preview: true,
    minimize_animation: true,
    window_animation_style: "genie",
    finder_icon_style: "finder",
    indicator_color: "#FFFFFF",
    launchpad_action: "spotlight",
    pinned_apps: [],
  },
  notch: {
    enabled: true,
    auto_hide: true,
    hover_sensitivity: "medium",
    show_idle_clock: true,
    always_visible: false,
    show_visualizer: false,
    show_lyrics: true,
    romanize_lyrics: true,
    lyric_font_size: 12,
    lyric_highlight_color: "#67E8F9",
    lyric_color_match_artwork: false,
    lyrics_offset_secs: 0,
    lyrics_auto_sync: true,
    lyrics_track_offsets: {},
    show_sound_hud: true,
    show_brightness_hud: true,
    show_battery_hud: true,
    show_low_battery_hud: true,
    show_screenshot_hud: true,
    show_whatsapp_hud: true,
    show_call_hud: true,
    low_battery_threshold: 20,
    hide_native_osd: true,
    top_offset: 8,
    scale: 1.2,
    google_calendar_ics_url: "",
    enabled_tabs: ["media", "focus", "calendar"],
    drop_shelf: [],
    appointments: [],
    sticky_notes: [],
  },
  widgets: {
    enabled: false,
    show_clock: true,
    show_system: true,
    show_calendar: true,
    show_notes: true,
    quick_notes: "",
  },
  spotlight: {
    hotkey: "Alt+Space",
    clipboard_history_enabled: true,
  },
  crash_reporting: {
    enabled: true,
    github_repo: "pockysman/yangitu",
    github_issue_number: 1,
    github_token: "",
  },
};

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function applyThemeVars(cfg: YangituConfig, dominantRgb?: [number, number, number]) {
  const root = document.documentElement;
  const theme = cfg.theme || "liquid-glass";
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-turbo", cfg.turbo_mode ? "true" : "false");
  root.setAttribute("data-anim-style", cfg.dock?.window_animation_style || "genie");
  root.style.setProperty("--blur", `${cfg.blur_intensity ?? 28}px`);

  const opacityPct = Math.max(15, Math.min(95, cfg.glass_opacity ?? 35));
  const userAlpha = opacityPct / 100;
  const elevatedAlpha = Math.min(0.96, userAlpha + 0.08);
  root.style.setProperty("--glass-opacity", userAlpha.toFixed(2));

  if (cfg.adaptive_wallpaper_tint && dominantRgb && dominantRgb.length === 3) {
    const [r, g, b] = dominantRgb;
    if (theme === "frosted-light") {
      const tr = Math.round(244 * 0.8 + r * 0.2);
      const tg = Math.round(246 * 0.8 + g * 0.2);
      const tb = Math.round(252 * 0.8 + b * 0.2);
      const lAlpha = Math.min(0.95, Math.max(0.22, userAlpha + 0.30));
      const lElev = Math.min(0.98, lAlpha + 0.14);
      root.style.setProperty("--glass-bg", `rgba(${tr}, ${tg}, ${tb}, ${lAlpha.toFixed(2)})`);
      root.style.setProperty("--glass-bg-elevated", `rgba(${tr}, ${tg}, ${tb}, ${lElev.toFixed(2)})`);
      root.style.setProperty("--glass-border-outer", `rgba(${r}, ${g}, ${b}, 0.28)`);
    } else if (theme === "frosted-dark") {
      const tr = Math.round(16 * 0.65 + r * 0.22);
      const tg = Math.round(18 * 0.65 + g * 0.22);
      const tb = Math.round(24 * 0.65 + b * 0.22);
      const dAlpha = Math.min(0.96, Math.max(0.25, userAlpha + 0.32));
      const dElev = Math.min(0.98, dAlpha + 0.1);
      root.style.setProperty("--glass-bg", `rgba(${tr}, ${tg}, ${tb}, ${dAlpha.toFixed(2)})`);
      root.style.setProperty("--glass-bg-elevated", `rgba(${tr}, ${tg}, ${tb}, ${dElev.toFixed(2)})`);
      root.style.setProperty("--glass-border-outer", `rgba(${r}, ${g}, ${b}, 0.34)`);
    } else {
      // Liquid Glass: crystal airy translucent veil gently tinted by wallpaper dominant hue
      const tr = Math.round(16 * 0.72 + r * 0.28);
      const tg = Math.round(22 * 0.72 + g * 0.28);
      const tb = Math.round(34 * 0.72 + b * 0.28);
      root.style.setProperty("--glass-bg", `rgba(${tr}, ${tg}, ${tb}, ${userAlpha.toFixed(2)})`);
      root.style.setProperty("--glass-bg-elevated", `rgba(${tr}, ${tg}, ${tb}, ${elevatedAlpha.toFixed(2)})`);
      root.style.setProperty(
        "--glass-border-outer",
        `rgba(${Math.min(255, r + 90)}, ${Math.min(255, g + 90)}, ${Math.min(255, b + 90)}, 0.42)`
      );
    }
    // Keep accent vivid and readable
    const ar = Math.min(255, Math.round(r * 0.9 + 20));
    const ag = Math.min(255, Math.round(g * 0.9 + 20));
    const ab = Math.min(255, Math.round(b * 0.9 + 20));
    root.style.setProperty("--accent", rgbToHex(ar, ag, ab));
  } else {
    if (theme === "frosted-light") {
      const lAlpha = Math.min(0.95, Math.max(0.22, userAlpha + 0.30));
      const lElev = Math.min(0.98, lAlpha + 0.14);
      root.style.setProperty("--glass-bg", `rgba(244, 246, 252, ${lAlpha.toFixed(2)})`);
      root.style.setProperty("--glass-bg-elevated", `rgba(250, 252, 255, ${lElev.toFixed(2)})`);
    } else if (theme === "frosted-dark") {
      const dAlpha = Math.min(0.96, Math.max(0.25, userAlpha + 0.32));
      const dElev = Math.min(0.98, dAlpha + 0.1);
      root.style.setProperty("--glass-bg", `rgba(18, 20, 28, ${dAlpha.toFixed(2)})`);
      root.style.setProperty("--glass-bg-elevated", `rgba(24, 26, 36, ${dElev.toFixed(2)})`);
    } else {
      root.style.setProperty("--glass-bg", `rgba(20, 26, 38, ${userAlpha.toFixed(2)})`);
      root.style.setProperty("--glass-bg-elevated", `rgba(24, 30, 44, ${elevatedAlpha.toFixed(2)})`);
    }
    root.style.removeProperty("--glass-border-outer");
    root.style.setProperty("--accent", cfg.accent_color || "#0A84FF");
  }
}

export function useYangituConfig(dominantRgb?: [number, number, number]) {
  const [config, setConfig] = useState<YangituConfig>(DEFAULT_CONFIG);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    api
      .getConfig()
      .then((c) => {
        if (!mounted) return;
        setConfig(c);
        applyThemeVars(c, dominantRgb);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));

    const unlistenPromise = onConfigUpdated((c) => {
      if (!mounted) return;
      setConfig(c);
      applyThemeVars(c, dominantRgb);
    });

    return () => {
      mounted = false;
      unlistenPromise.then((u) => u());
    };
  }, []);

  useEffect(() => {
    if (loaded) {
      applyThemeVars(config, dominantRgb);
    }
  }, [config, loaded, dominantRgb?.[0], dominantRgb?.[1], dominantRgb?.[2]]);

  const saveConfig = async (next: YangituConfig) => {
    setConfig(next);
    applyThemeVars(next, dominantRgb);
    try {
      await api.updateConfig(next);
    } catch {
      // keep optimistic state
    }
  };

  return { config, setConfig, saveConfig, loaded };
}

export function useWindowContext() {
  const [ctx, setCtx] = useState<WindowContextInfo | null>(null);

  useEffect(() => {
    let mounted = true;
    let moveTimer: number | null = null;
    const refresh = () => {
      api
        .getWindowContext()
        .then((info) => {
          if (mounted) setCtx(info);
        })
        .catch(() => {});
    };
    const scheduleRefresh = () => {
      if (moveTimer !== null) window.clearTimeout(moveTimer);
      moveTimer = window.setTimeout(() => {
        moveTimer = null;
        refresh();
      }, 70);
    };
    refresh();
    const unlistenP = onWindowResized(() => {
      window.setTimeout(refresh, 60);
    });
    const unlistenMoveP = getCurrentWindow()
      .onMoved(() => {
        scheduleRefresh();
      })
      .catch(() => () => {});
    window.addEventListener("resize", refresh);
    return () => {
      mounted = false;
      if (moveTimer !== null) window.clearTimeout(moveTimer);
      window.removeEventListener("resize", refresh);
      unlistenP.then((u) => u());
      unlistenMoveP.then((u) => u());
    };
  }, []);

  return ctx;
}

export function useStateTick() {
  const [tick, setTick] = useState<StateTick | null>(null);

  useEffect(() => {
    let mounted = true;
    api
      .getStateSnapshot()
      .then((s) => {
        if (mounted) setTick(s);
      })
      .catch(() => {});

    const unlistenPromise = onStateTick((next) => {
      if (mounted) setTick(next);
    });

    return () => {
      mounted = false;
      unlistenPromise.then((u) => u());
    };
  }, []);

  return tick;
}
