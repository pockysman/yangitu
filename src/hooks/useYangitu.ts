import { useEffect, useState } from "react";
import { api, onConfigUpdated, onStateTick } from "../api";
import type { YangituConfig, StateTick, WindowContextInfo } from "../types";

export const DEFAULT_CONFIG: YangituConfig = {
  config_version: 2,
  theme: "liquid-glass",
  accent_color: "#0A84FF",
  blur_intensity: 28,
  menubar_enabled: false,
  menubar_transparent: true,
  dock: {
    enabled: true,
    icon_size: 48,
    magnification: 1.52,
    bottom_margin: 8,
    auto_hide: false,
    hide_windows_taskbar: false,
    show_running_apps: true,
    pinned_apps: [],
  },
  notch: {
    enabled: true,
    always_visible: true,
    show_visualizer: true,
    scale: 1.0,
    drop_shelf: [],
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
};

export function applyThemeVars(cfg: YangituConfig) {
  const root = document.documentElement;
  root.setAttribute("data-theme", cfg.theme || "liquid-glass");
  root.style.setProperty("--accent", cfg.accent_color || "#0A84FF");
  root.style.setProperty("--blur", `${cfg.blur_intensity ?? 28}px`);
}

export function useYangituConfig() {
  const [config, setConfig] = useState<YangituConfig>(DEFAULT_CONFIG);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    api
      .getConfig()
      .then((c) => {
        if (!mounted) return;
        setConfig(c);
        applyThemeVars(c);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));

    const unlistenPromise = onConfigUpdated((c) => {
      if (!mounted) return;
      setConfig(c);
      applyThemeVars(c);
    });

    return () => {
      mounted = false;
      unlistenPromise.then((u) => u());
    };
  }, []);

  const saveConfig = async (next: YangituConfig) => {
    setConfig(next);
    applyThemeVars(next);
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
    api
      .getWindowContext()
      .then((info) => {
        if (mounted) setCtx(info);
      })
      .catch(() => {});
    return () => {
      mounted = false;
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
