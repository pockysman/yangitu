import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Power, RefreshCw, Search, Settings, X } from "lucide-react";
import { api } from "../api";
import { AppIcon } from "../components/AppIcon";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";
import type { TrayAppItem } from "../types";

/** Authentic animated macOS dual-toggle Control Center glyph */
const MacTrayToggleGlyph: React.FC<{ color: string; size?: number; active?: boolean }> = ({
  color,
  size = 16,
  active = false,
}) => {
  const spring = "transform 0.36s cubic-bezier(0.34, 1.56, 0.64, 1)";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <rect
        x="3"
        y="4.2"
        width="18"
        height="6.4"
        rx="3.2"
        fill={active ? color : "transparent"}
        stroke={color}
        strokeWidth="1.9"
        style={{ transition: "fill 0.24s ease" }}
      />
      <circle
        cx="8"
        cy="7.4"
        r="2.1"
        fill={active ? "#0B0F17" : color}
        style={{ transform: `translateX(${active ? 8 : 0}px)`, transition: `${spring}, fill 0.22s ease` }}
      />
      <rect
        x="3"
        y="13.4"
        width="18"
        height="6.4"
        rx="3.2"
        fill={active ? "transparent" : color}
        stroke={color}
        strokeWidth={active ? "1.9" : "0"}
        style={{ transition: "fill 0.24s ease, stroke-width 0.22s ease" }}
      />
      <circle
        cx="16"
        cy="16.6"
        r="2.1"
        fill={active ? color : "#0B0F17"}
        opacity="0.92"
        style={{ transform: `translateX(${active ? -8 : 0}px)`, transition: `${spring}, fill 0.22s ease` }}
      />
    </svg>
  );
};

export const TrayPopoverWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config, saveConfig } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";
  const isLight = config.theme === "frosted-light";
  const isLiquidGlass = config.theme === "liquid-glass";

  const [items, setItems] = useState<TrayAppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [closing, setClosing] = useState(false);
  const [slid, setSlid] = useState(false);
  const mountedAtRef = useRef(Date.now());

  const loadItems = () => {
    setLoading(true);
    api
      .listTrayApps()
      .then((res) => setItems(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const smoothClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("tray-popover").catch(() => {});
    }, 140);
  };

  useEffect(() => {
    mountedAtRef.current = Date.now();
    const raf = window.requestAnimationFrame(() => setSlid(true));
    loadItems();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") smoothClose();
    };
    const onBlur = () => {
      if (Date.now() - mountedAtRef.current < 180) return;
      smoothClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const iconColor = isLight ? "#1C1C1E" : "#FFFFFF";
  const subtleBg = isLiquidGlass
    ? "rgba(255, 255, 255, 0.085)"
    : isLight
      ? "rgba(255, 255, 255, 0.56)"
      : "rgba(255, 255, 255, 0.07)";

  return (
    <div
      className={closing ? "anim-win-close" : "anim-pop-in"}
      style={{ width: "100%", height: "100%", padding: 0 }}
    >
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={20}
        style={{
          width: "100%",
          height: "100%",
          boxShadow: isLiquidGlass
            ? "inset 0 1px 0.5px rgba(255,255,255,0.68), inset 0 -1px 0.5px rgba(255,255,255,0.22), 0 18px 46px rgba(0,0,0,0.42)"
            : "0 18px 44px rgba(0,0,0,0.4)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            height: "100%",
            padding: "13px 13px 12px",
            gap: 10,
            minHeight: 0,
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "0 2px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <MacTrayToggleGlyph color={iconColor} size={17} active={slid && !closing} />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="sf-display" style={{ fontSize: 14.5, fontWeight: 700, letterSpacing: "-0.015em" }}>
                    {tr(lang, "tray.title")}
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: 999,
                      background: subtleBg,
                      border: "1px solid var(--card-border)",
                      color: "var(--text-secondary)",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {items.length}
                  </span>
                </div>
                <div style={{ fontSize: 10.5, color: "var(--text-secondary)", marginTop: 0.5 }}>
                  {tr(lang, "tray.subtitle")}
                </div>
              </div>
            </div>
            <button
              onClick={loadItems}
              title="Refresh"
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: subtleBg,
                border: "1px solid var(--card-border)",
                color: iconColor,
                flexShrink: 0,
              }}
            >
              <RefreshCw size={12.5} className={loading ? "spin-slow" : ""} />
            </button>
          </div>

          {/* Apps List */}
          <div
            className="settings-scroll"
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 5,
              paddingRight: 2,
            }}
          >
            {items.length === 0 && !loading ? (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  textAlign: "center",
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  padding: 18,
                  borderRadius: 13,
                  background: subtleBg,
                  border: "1px solid var(--card-border)",
                }}
              >
                {tr(lang, "tray.empty")}
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    api.activateTrayApp(item.exe_path, item.hwnd).catch(() => {});
                    smoothClose();
                  }}
                  className="tray-app-row"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 10px",
                    borderRadius: 12,
                    background: subtleBg,
                    border: "1px solid var(--card-border)",
                    cursor: "pointer",
                    flexShrink: 0,
                    transition: "background 0.14s ease, transform 0.12s ease",
                  }}
                >
                  <AppIcon
                    name={item.name}
                    path={item.exe_path}
                    dataUrl={item.icon_data_url}
                    size={26}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.name}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 1 }}>
                      <span
                        style={{
                          width: 5.5,
                          height: 5.5,
                          borderRadius: 99,
                          background: item.is_minimized ? "#FF9F0A" : "#30D158",
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontSize: 10.2, color: "var(--text-secondary)" }}>
                        {item.is_minimized ? tr(lang, "tray.minimized") : tr(lang, "tray.inTray")}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      api
                        .quitTrayApp(item.pid, item.hwnd)
                        .then(() => {
                          setItems((prev) => prev.filter((x) => x.id !== item.id));
                        })
                        .catch(() => {});
                    }}
                    title={tr(lang, "tray.quitApp")}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text-secondary)",
                      background: "rgba(255,255,255,0.06)",
                      flexShrink: 0,
                    }}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer — Yangitu Quick Controls */}
          <div
            style={{
              borderTop: "1px solid var(--separator)",
              paddingTop: 10,
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 6,
              flexShrink: 0,
            }}
          >
            <button
              className="glass-pill-btn"
              style={{ justifyContent: "center", borderRadius: 10, padding: "7px 8px", fontSize: 11.5 }}
              onClick={() => {
                api.openSettingsTab("home").catch(() => {});
                smoothClose();
              }}
            >
              <Settings size={12.5} /> {tr(lang, "tray.settings")}
            </button>
            <button
              className="glass-pill-btn"
              style={{ justifyContent: "center", borderRadius: 10, padding: "7px 8px", fontSize: 11.5 }}
              onClick={() => {
                api.openSpotlightCategory("all").catch(() => {});
                smoothClose();
              }}
            >
              <Search size={12.5} /> {tr(lang, "tray.spotlight")}
            </button>
            <button
              className="glass-pill-btn"
              style={{ justifyContent: "center", borderRadius: 10, padding: "7px 8px", fontSize: 11.5 }}
              onClick={() =>
                saveConfig({
                  ...config,
                  dock: {
                    ...config.dock,
                    hide_windows_taskbar: !config.dock.hide_windows_taskbar,
                  },
                })
              }
            >
              {config.dock.hide_windows_taskbar ? <Eye size={12.5} /> : <EyeOff size={12.5} />}
              {config.dock.hide_windows_taskbar
                ? tr(lang, "tray.showTaskbar")
                : tr(lang, "tray.hideTaskbar")}
            </button>
            <button
              className="glass-pill-btn"
              style={{
                justifyContent: "center",
                borderRadius: 10,
                padding: "7px 8px",
                fontSize: 11.5,
                background: "rgba(255, 69, 58, 0.22)",
                borderColor: "rgba(255, 69, 58, 0.42)",
                color: isLight ? "#D70015" : "#FF8A80",
              }}
              onClick={() => api.quitYangitu().catch(() => {})}
            >
              <Power size={12.5} /> {tr(lang, "tray.quitYangitu")}
            </button>
          </div>
        </div>
      </GlassSurface>

      <style>{`
        .tray-app-row:hover {
          background: var(--tile-bg-hover) !important;
          transform: translateY(-0.5px);
        }
        .spin-slow {
          animation: spin360 0.8s linear infinite;
        }
        @keyframes spin360 {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
