import React, { useEffect, useState } from "react";
import {
  Bluetooth,
  LayoutGrid,
  Moon,
  Music2,
  PanelBottom,
  Pause,
  Play,
  Settings,
  SkipBack,
  SkipForward,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
} from "lucide-react";
import { api } from "../api";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";
import type { BrightnessState, ThemeId } from "../types";

const THEME_SWATCHES: { id: ThemeId; name: string; bg: string }[] = [
  {
    id: "liquid-glass",
    name: "Liquid Glass",
    bg: "linear-gradient(135deg, #2563EB, #38BDF8)",
  },
  {
    id: "frosted-dark",
    name: "Dark Mode",
    bg: "linear-gradient(135deg, #1E2433, #0A0D14)",
  },
  {
    id: "frosted-light",
    name: "Light Mode",
    bg: "linear-gradient(135deg, #F8FAFC, #CBD5E1)",
  },
];

export const ControlCenterWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config, saveConfig } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";

  const [brightness, setBrightness] = useState<BrightnessState>({
    level: 80,
    supported: true,
  });
  const [focusOn, setFocusOn] = useState(false);
  const [closing, setClosing] = useState(false);

  const smoothHide = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("control-center").catch(() => {});
      setClosing(false);
    }, 155);
  };

  useEffect(() => {
    api
      .getDisplayBrightness()
      .then((b) => setBrightness(b))
      .catch(() => {});

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") smoothHide();
    };
    const onFocus = () => setClosing(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const audio = tick?.telemetry.audio;
  const volPct = Math.round((audio?.volume ?? 0.5) * 100);
  const media = tick?.media;

  const tileStyle: React.CSSProperties = {
    borderRadius: 16,
    background: "var(--tile-bg)",
    border: "1px solid rgba(255,255,255,0.14)",
    padding: 11,
  };

  return (
    <div
      className={closing ? "anim-win-close" : "anim-pop-in"}
      style={{ width: "100%", height: "100%", padding: 0 }}
    >
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={24}
        style={{
          width: "100%",
          height: "100%",
          boxShadow:
            "inset 0 1px 0.5px var(--glass-border-top), inset 0 -1px 0.5px var(--glass-border-bottom), inset 1px 0 0.5px rgba(255,255,255,0.18), inset -1px 0 0.5px rgba(255,255,255,0.12)",
        }}
      >
        <div
          style={{
            padding: 14,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {/* Top Row: Connectivity + Now Playing */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div style={{ ...tileStyle, display: "flex", flexDirection: "column", gap: 9 }}>
              <button
                onClick={() => api.runSystemAction("open_win_settings")}
                style={{ display: "flex", alignItems: "center", gap: 9, textAlign: "left" }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 99,
                    background: "var(--accent)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Wifi size={14} />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>Wi-Fi</div>
                  <div style={{ fontSize: 10, color: "var(--text-secondary)" }}>Connected</div>
                </div>
              </button>

              <button
                onClick={() => api.runSystemAction("open_win_settings")}
                style={{ display: "flex", alignItems: "center", gap: 9, textAlign: "left" }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 99,
                    background: "var(--accent)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Bluetooth size={14} />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>Bluetooth</div>
                  <div style={{ fontSize: 10, color: "var(--text-secondary)" }}>On</div>
                </div>
              </button>

              <button
                onClick={() => setFocusOn((f) => !f)}
                style={{ display: "flex", alignItems: "center", gap: 9, textAlign: "left" }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 99,
                    background: focusOn ? "#BF5AF2" : "rgba(255,255,255,0.16)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transition: "background 0.2s ease",
                  }}
                >
                  <Moon size={14} />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>Focus</div>
                  <div style={{ fontSize: 10, color: "var(--text-secondary)" }}>
                    {focusOn ? "Do Not Disturb" : "Off"}
                  </div>
                </div>
              </button>
            </div>

            {/* Now Playing mini card */}
            <div
              style={{
                ...tileStyle,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: "linear-gradient(135deg, #0A84FF, #5E5CE6)",
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {media?.thumbnail_data_url ? (
                    <img
                      src={media.thumbnail_data_url}
                      alt=""
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <Music2 size={16} color="#fff" />
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {media?.has_session ? media.title : "Not Playing"}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--text-secondary)",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {media?.has_session ? media.artist || "Media" : "No audio"}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-around",
                  paddingTop: 6,
                }}
              >
                <button onClick={() => api.triggerMedia("prev").catch(() => {})}>
                  <SkipBack size={16} fill="currentColor" />
                </button>
                <button
                  onClick={() => api.triggerMedia("toggle").catch(() => {})}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 99,
                    background: "rgba(255,255,255,0.18)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {media?.is_playing ? (
                    <Pause size={15} fill="currentColor" />
                  ) : (
                    <Play size={15} fill="currentColor" style={{ marginLeft: 1 }} />
                  )}
                </button>
                <button onClick={() => api.triggerMedia("next").catch(() => {})}>
                  <SkipForward size={16} fill="currentColor" />
                </button>
              </div>
            </div>
          </div>

          {/* Display Brightness Slider */}
          <div style={tileStyle}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 11,
                fontWeight: 700,
                marginBottom: 6,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <Sun size={13} /> {tr(lang, "cc.display")}
              </span>
              <span style={{ color: "var(--text-secondary)" }}>
                {brightness.supported ? `${brightness.level}%` : "External Monitor"}
              </span>
            </div>
            <div className="mac-slider-wrap">
              <div className="mac-slider-track">
                <div
                  className="mac-slider-fill"
                  style={{ width: `${brightness.level}%` }}
                />
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={brightness.level}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setBrightness((b) => ({ ...b, level: v }));
                  api
                    .setDisplayBrightness(v)
                    .then((res) => setBrightness(res))
                    .catch(() => {});
                }}
                className="mac-slider-input"
              />
            </div>
          </div>

          {/* Sound Volume Slider */}
          <div style={tileStyle}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 11,
                fontWeight: 700,
                marginBottom: 6,
              }}
            >
              <button
                onClick={() => api.setMute(!(audio?.muted ?? false)).catch(() => {})}
                style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700 }}
              >
                {audio?.muted ? <VolumeX size={13} /> : <Volume2 size={13} />} {tr(lang, "cc.sound")}
              </button>
              <span style={{ color: "var(--text-secondary)" }}>
                {audio?.muted ? "Muted" : `${volPct}%`}
              </span>
            </div>
            <div className="mac-slider-wrap">
              <div className="mac-slider-track">
                <div
                  className="mac-slider-fill"
                  style={{ width: `${audio?.muted ? 0 : volPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={audio?.muted ? 0 : volPct}
                onChange={(e) => {
                  api.setVolume(Number(e.target.value) / 100).catch(() => {});
                }}
                className="mac-slider-input"
              />
            </div>
          </div>

          {/* Liquid Glass Theme Swatches */}
          <div style={tileStyle}>
            <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
              Liquid Glass Appearance
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {THEME_SWATCHES.map((sw) => {
                const active = config.theme === sw.id;
                return (
                  <button
                    key={sw.id}
                    onClick={() => saveConfig({ ...config, theme: sw.id })}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        height: 28,
                        borderRadius: 9,
                        background: sw.bg,
                        border: active
                          ? "2px solid var(--accent)"
                          : "1px solid rgba(255,255,255,0.28)",
                        boxShadow: active ? "0 0 12px rgba(10,132,255,0.55)" : "none",
                      }}
                    />
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: active ? 700 : 500,
                        color: active ? "var(--text-primary)" : "var(--text-secondary)",
                      }}
                    >
                      {sw.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Shell Toggles */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button
              onClick={() =>
                saveConfig({
                  ...config,
                  dock: { ...config.dock, auto_hide: !config.dock.auto_hide },
                })
              }
              className={`glass-pill-btn ${config.dock.auto_hide ? "active" : ""}`}
              style={{ justifyContent: "center", padding: "9px 8px", borderRadius: 13 }}
            >
              <PanelBottom size={13} /> {tr(lang, "cc.autoHideDock")}
            </button>
            <button
              onClick={() =>
                saveConfig({
                  ...config,
                  widgets: { ...config.widgets, enabled: !config.widgets.enabled },
                })
              }
              className={`glass-pill-btn ${config.widgets.enabled ? "active" : ""}`}
              style={{ justifyContent: "center", padding: "9px 8px", borderRadius: 13 }}
            >
              <LayoutGrid size={13} /> {tr(lang, "cc.widgets")}
            </button>
          </div>

          <button
            onClick={() =>
              saveConfig({
                ...config,
                dock: {
                  ...config.dock,
                  hide_windows_taskbar: !config.dock.hide_windows_taskbar,
                },
              })
            }
            className={`glass-pill-btn ${config.dock.hide_windows_taskbar ? "active" : ""}`}
            style={{ justifyContent: "center", padding: "8px 12px", borderRadius: 13 }}
          >
            {config.dock.hide_windows_taskbar ? tr(lang, "cc.showTaskbar") : tr(lang, "cc.hideTaskbar")}
          </button>

          <button
            onClick={() => {
              smoothHide();
              api.openSettingsTab("appearance");
            }}
            className="glass-pill-btn"
            style={{ justifyContent: "center", padding: "8px 12px", borderRadius: 13 }}
          >
            <Settings size={13} /> {tr(lang, "cc.openSettings")}
          </button>
        </div>
      </GlassSurface>
    </div>
  );
};
