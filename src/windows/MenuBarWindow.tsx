import React, { useEffect, useState } from "react";
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Search,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wifi,
} from "lucide-react";
import { api } from "../api";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";

function formatMacDate(now: Date, format24h = false): string {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const day = days[now.getDay()];
  const mon = months[now.getMonth()];
  const date = now.getDate();
  const mins = String(now.getMinutes()).padStart(2, "0");
  if (format24h) {
    return `${day} ${mon} ${date}  ${String(now.getHours()).padStart(2, "0")}:${mins}`;
  }
  let hours = now.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${day} ${mon} ${date}  ${hours}:${mins} ${ampm}`;
}

export const MenuBarWindow: React.FC = () => {
  const { config } = useYangituConfig();
  const ctx = useWindowContext();
  const tick = useStateTick();
  const [now, setNow] = useState(() => new Date());
  const [volToast, setVolToast] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(t);
  }, []);

  const activeApp = tick?.foreground_app || "Finder";
  const audio = tick?.telemetry.audio;
  const battery = tick?.telemetry.battery;
  const volPct = Math.round((audio?.volume ?? 0.5) * 100);
  const isLight = config.theme === "frosted-light";

  const handleVolumeWheel = async (e: React.WheelEvent) => {
    e.preventDefault();
    const cur = audio?.volume ?? 0.5;
    const next = Math.max(0, Math.min(1, cur + (e.deltaY < 0 ? 0.05 : -0.05)));
    try {
      await api.setVolume(next);
      setVolToast(`${Math.round(next * 100)}%`);
      setTimeout(() => setVolToast(null), 900);
    } catch {
      // ignore
    }
  };

  const renderBattery = () => {
    if (!battery || !battery.has_battery) return null;
    const Icon = battery.is_charging
      ? BatteryCharging
      : battery.percent > 75
        ? BatteryFull
        : battery.percent > 30
          ? BatteryMedium
          : BatteryLow;
    return (
      <div
        title={`Battery ${battery.percent}%${battery.is_charging ? " (Charging)" : ""}`}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: "2px 6px",
          borderRadius: 6,
          fontSize: 11.5,
          fontWeight: 500,
        }}
      >
        <Icon size={14} strokeWidth={1.9} />
        <span>{battery.percent}%</span>
      </div>
    );
  };

  const barInner = (
    <div
      style={{
        height: 30,
        width: "100%",
        padding: "0 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        fontSize: 12.5,
        color: isLight ? "rgba(18,22,32,0.92)" : "rgba(255,255,255,0.94)",
        textShadow:
          config.menubar_transparent && !isLight
            ? "0 1px 6px rgba(0,0,0,0.45)"
            : "none",
      }}
    >
      {/* Left menus */}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button
          onClick={() => api.openSettingsTab("about")}
          title="About This PC & Yangitu Settings"
          className="mb-item"
          style={{
            padding: "3px 8px",
            borderRadius: 6,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* Crisp Yangitu Tahoe Prism / Apple-inspired emblem */}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2L12 2Z" />
          </svg>
        </button>

        <button
          onClick={() => api.openSettingsTab("appearance")}
          style={{
            padding: "2px 8px",
            borderRadius: 6,
            fontWeight: 700,
            fontSize: 12.5,
            letterSpacing: "-0.01em",
          }}
          className="mb-item"
        >
          {activeApp}
        </button>

        {["File", "Edit", "View", "Window", "Help"].map((label) => (
          <button
            key={label}
            className="mb-item"
            onClick={() => {
              if (label === "File") api.runSystemAction("open_explorer");
              if (label === "View") api.runSystemAction("toggle-control-center");
              if (label === "Window") api.openSettingsTab("dock");
              if (label === "Help") api.openSettingsTab("about");
              if (label === "Edit") api.openSpotlightCategory("clipboard");
            }}
            style={{
              padding: "2px 8px",
              borderRadius: 6,
              fontWeight: 500,
              fontSize: 12.5,
              opacity: 0.9,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Right status icons */}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {volToast && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: "1px 7px",
              borderRadius: 99,
              background: "rgba(10,132,255,0.85)",
              color: "#fff",
              marginRight: 4,
            }}
          >
            Vol {volToast}
          </span>
        )}

        <button
          className="mb-item"
          onClick={() => api.runSystemAction("toggle-control-center")}
          title="Wi-Fi Connected"
          style={{ padding: "3px 6px", borderRadius: 6, display: "flex" }}
        >
          <Wifi size={14} strokeWidth={2} />
        </button>

        <button
          className="mb-item"
          onClick={() => api.setMute(!(audio?.muted ?? false))}
          onWheel={handleVolumeWheel}
          title={`Volume ${volPct}% — Scroll to adjust, click to mute`}
          style={{ padding: "3px 6px", borderRadius: 6, display: "flex" }}
        >
          {audio?.muted || volPct === 0 ? (
            <VolumeX size={14} strokeWidth={2} />
          ) : (
            <Volume2 size={14} strokeWidth={2} />
          )}
        </button>

        {renderBattery()}

        <button
          className="mb-item"
          onClick={() => api.runSystemAction("toggle-spotlight")}
          title="Spotlight Search (Alt+Space)"
          style={{ padding: "3px 6px", borderRadius: 6, display: "flex" }}
        >
          <Search size={13.5} strokeWidth={2.2} />
        </button>

        <button
          className="mb-item"
          onClick={() => api.runSystemAction("toggle-control-center")}
          title="Control Center"
          style={{ padding: "3px 6px", borderRadius: 6, display: "flex" }}
        >
          <SlidersHorizontal size={13.5} strokeWidth={2.1} />
        </button>

        <button
          className="mb-item"
          onClick={() => api.runSystemAction("toggle-control-center")}
          style={{
            padding: "2px 8px",
            borderRadius: 6,
            fontWeight: 600,
            fontSize: 12.2,
            letterSpacing: "-0.01em",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {formatMacDate(now, config.time_format === "24h")}
        </button>
      </div>

      <style>{`
        .mb-item {
          transition: background 0.14s ease;
        }
        .mb-item:hover {
          background: ${isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.16)"};
        }
      `}</style>
    </div>
  );

  // macOS 26 Tahoe menu bar is completely transparent by default!
  if (config.menubar_transparent) {
    return (
      <div
        style={{
          width: "100%",
          height: 30,
          background: isLight
            ? "linear-gradient(180deg, rgba(255,255,255,0.34), rgba(255,255,255,0.02))"
            : "linear-gradient(180deg, rgba(0,0,0,0.28), rgba(0,0,0,0.0))",
        }}
      >
        {barInner}
      </div>
    );
  }

  return (
    <GlassSurface
      ctx={ctx}
      borderRadius={0}
      style={{
        width: "100%",
        height: 30,
        borderTop: "none",
        borderLeft: "none",
        borderRight: "none",
      }}
    >
      {barInner}
    </GlassSurface>
  );
};
