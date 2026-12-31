import React, { useEffect, useState } from "react";
import {
  api,
  onAudioUpdated,
  onTrayPopoverState,
  onWifiUpdated,
} from "../api";
import type { AudioState } from "../types";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { ExternalDriveGlyph } from "./UsbPopoverWindow";
import { AppleLogoGlyph, WindowsLogoGlyph } from "./PowerPopoverWindow";
import { SystemMonitorGlyph } from "./SystemMonitorPopoverWindow";
import { VolumeGlyph } from "./VolumePopoverWindow";
import { WifiGlyph } from "./WifiPopoverWindow";

/** Crisp Apple-style solid mini calendar icon */
const CalendarGlyph: React.FC<{ color: string }> = ({ color }) => (
  <svg width="14" height="14" viewBox="0 0 18 18" fill="none" style={{ display: "block", flexShrink: 0 }}>
    <rect x="2" y="3" width="14" height="13" rx="3" stroke={color} strokeWidth="1.6" />
    <path d="M2 6.8H16" stroke={color} strokeWidth="1.6" />
    <circle cx="5.7" cy="9.9" r="1" fill={color} />
    <circle cx="9" cy="9.9" r="1" fill={color} />
    <circle cx="12.3" cy="9.9" r="1" fill={color} />
    <circle cx="5.7" cy="13" r="1" fill={color} />
    <circle cx="9" cy="13" r="1" fill={color} />
    <circle cx="12.3" cy="13" r="1" fill={color} />
  </svg>
);

/** Crisp Apple-style horizontal solid battery glyph (plug-in charging icon in green when charging) */
const SolidBatteryGlyph: React.FC<{
  percent: number;
  charging: boolean;
  energySaver?: boolean;
  criticalRedPill?: boolean;
  isLight: boolean;
}> = ({ percent, charging, energySaver = false, criticalRedPill = false, isLight }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const fillW = Math.max(1.5, (clamped / 100) * 14.5);

  if (charging) {
    // Authentic macOS battery-with-power-plug glyph in vivid charging green (#30D158)
    const green = "#30D158";
    const fillRight = Math.max(2, (clamped / 100) * 13.5);
    return (
      <svg width="22" height="14" viewBox="0 0 24 15" fill="none" style={{ display: "block", flexShrink: 0 }}>
        {/* Left & right battery shell segments split around plug */}
        <path
          d="M6.8 2.6H3.8A2.1 2.1 0 0 0 1.7 4.7v5.6a2.1 2.1 0 0 0 2.1 2.1h4.1M15.4 2.6h2.8a2.1 2.1 0 0 1 2.1 2.1v5.6a2.1 2.1 0 0 1-2.1 2.1h-4.1"
          stroke={green}
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        {/* Terminal cap */}
        <path d="M21.4 5.5v4a1.15 1.15 0 0 0 1.15-1.15v-1.7A1.15 1.15 0 0 0 21.4 5.5Z" fill={green} />
        {/* Proportional charge fill behind plug */}
        <rect x="3.1" y="4.1" width={fillRight} height="6.8" rx="1.2" fill={green} opacity={0.92} />
        {/* Power plug cutout border */}
        <path
          d="M8.8 1.2h1.5v3.2h1.4V1.2h1.5v3.2h.9c.28 0 .5.22.5.5v2.2a3.6 3.6 0 0 1-2.9 3.53v3.17H10.3v-3.17A3.6 3.6 0 0 1 7.4 7.1V4.9c0-.28.22-.5.5-.5h.9V1.2Z"
          fill={green}
          stroke={isLight ? "rgba(246,248,255,0.9)" : "rgba(14,18,28,0.88)"}
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const bodyColor = criticalRedPill
    ? "#FFFFFF"
    : energySaver
      ? "#FFCC00"
      : clamped <= 20
        ? "#FF453A"
        : isLight
          ? "#1C1C1E"
          : "#FFFFFF";
  const trackColor = criticalRedPill
    ? "rgba(255,255,255,0.72)"
    : energySaver
      ? "rgba(255,204,0,0.62)"
      : isLight
        ? "rgba(0,0,0,0.22)"
        : "rgba(255,255,255,0.34)";
  return (
    <svg width="21" height="12" viewBox="0 0 22 12" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <rect x="1" y="1.2" width="17.5" height="9.6" rx="2.8" stroke={trackColor} strokeWidth="1.25" />
      <rect x="2.5" y="2.6" width={fillW} height="6.8" rx="1.6" fill={bodyColor} />
      <path d="M19.8 4.2v3.6a1.1 1.1 0 0 0 1-1.1V5.3a1.1 1.1 0 0 0-1-1.1Z" fill={trackColor} />
    </svg>
  );
};

/** Authentic animated macOS dual-toggle Control Center / System Tray glyph
 *  Top knob slides RIGHT, bottom knob slides LEFT when opened (with subtle hover preview) */
const TrayToggleGlyph: React.FC<{
  color: string;
  isLight: boolean;
  active: boolean;
  hovered: boolean;
}> = ({ color, isLight, active, hovered }) => {
  const topDx = active ? 8.4 : hovered ? 1.8 : 0;
  const botDx = active ? -8.4 : hovered ? -1.8 : 0;
  const knobCut = isLight ? "#F6F8FF" : "#0D111A";
  const spring = "transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)";
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <rect
        x="2.8"
        y="4"
        width="18.4"
        height="6.6"
        rx="3.3"
        fill={active ? color : "transparent"}
        stroke={color}
        strokeWidth="2"
        style={{ transition: "fill 0.24s ease" }}
      />
      <circle
        cx="7.8"
        cy="7.3"
        r="2.1"
        fill={active ? knobCut : color}
        style={{
          transform: `translateX(${topDx}px)`,
          transition: `${spring}, fill 0.22s ease`,
        }}
      />
      <rect
        x="2.8"
        y="13.4"
        width="18.4"
        height="6.6"
        rx="3.3"
        fill={active ? "transparent" : color}
        stroke={color}
        strokeWidth={active ? "2" : "0"}
        style={{ transition: "fill 0.24s ease, stroke-width 0.22s ease" }}
      />
      <circle
        cx="16.2"
        cy="16.7"
        r="2.15"
        fill={active ? color : knobCut}
        style={{
          transform: `translateX(${botDx}px)`,
          transition: `${spring}, fill 0.22s ease`,
        }}
      />
    </svg>
  );
};

function formatPillDate(now: Date, lang: string): string {
  const day = now.toLocaleDateString(lang === "id" ? "id-ID" : "en-US", { weekday: "short" });
  return `${day.replace(".", "")} ${now.getDate()}`;
}

function formatPillTime(now: Date, format24h: boolean): string {
  const mins = String(now.getMinutes()).padStart(2, "0");
  if (format24h) {
    return `${String(now.getHours()).padStart(2, "0")}:${mins}`;
  }
  let hours = now.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${ampm}`;
}

export const StatusPillsWindow: React.FC<{ side?: "primary" | "left" }> = ({
  side = "primary",
}) => {
  const ctx = useWindowContext();
  const { config } = useYangituConfig(ctx?.dominant_rgb);
  const tick = useStateTick();
  const lang = config.language || "en";
  const isLight = config.theme === "frosted-light";
  const isLiquidGlass = config.theme === "liquid-glass";
  const format24h = config.time_format === "24h";
  const topOffset = Math.max(0, Math.min(24, config.notch.top_offset ?? 8));
  const [now, setNow] = useState(() => new Date());
  const [trayOpen, setTrayOpen] = useState(false);
  const [trayHover, setTrayHover] = useState(false);
  const [liveAudio, setLiveAudio] = useState<AudioState | null>(null);
  const [liveWifi, setLiveWifi] = useState<{
    radio_on: boolean;
    connected: boolean;
    signal: number;
  } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 5000);
    const unlistenP = onTrayPopoverState((open) => setTrayOpen(open));
    const unlistenA = onAudioUpdated((a) => setLiveAudio(a));
    const unlistenWi = onWifiUpdated((w) => setLiveWifi(w));
    return () => {
      window.clearInterval(id);
      unlistenP.then((u) => u());
      unlistenA.then((u) => u());
      unlistenWi.then((u) => u());
    };
  }, []);

  const battery = tick?.telemetry.battery;
  const audio = liveAudio ?? tick?.telemetry.audio;
  const wifiRadioOn = liveWifi?.radio_on ?? tick?.wifi_radio_on ?? true;
  const wifiConnected = liveWifi?.connected ?? tick?.wifi_connected ?? false;
  const wifiSignal = liveWifi?.signal ?? tick?.wifi_signal ?? 0;
  const usbDrives = tick?.removable_drives ?? [];
  const isCriticalBattery =
    Boolean(battery?.has_battery) && !battery?.is_charging && (battery?.percent ?? 100) < 10;
  const isSplit = Boolean(config.status_pills_split);
  const splitEdge = config.status_pills_split_edge === "bottom" ? "bottom" : "top";
  const singlePos = config.status_pills_position || "top-right";
  const effPos = isSplit
    ? `${splitEdge}-${side === "left" ? "left" : "right"}`
    : singlePos;
  const isLeftAlign = effPos.endsWith("left");
  const isBottomAlign = effPos.startsWith("bottom");

  if (!isSplit && side === "left") {
    return null;
  }

  const orderedPills = isSplit
    ? side === "left"
      ? config.status_pills_left_items ?? ["date", "clock"]
      : config.status_pills_right_items ?? ["usb", "system", "wifi", "volume", "battery", "tray", "power"]
    : config.status_pills_items && config.status_pills_items.length > 0
      ? config.status_pills_items
      : ["usb", "system", "wifi", "volume", "date", "battery", "clock", "tray", "power"];

  const isApplePower = config.power_pill_logo === "apple";

  const pillStyle: React.CSSProperties = {
    height: 32,
    padding: "0 12px",
    borderRadius: 999,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    fontSize: 12.2,
    fontWeight: 700,
    letterSpacing: "-0.01em",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
    color: isLight ? "rgba(18, 22, 32, 0.94)" : "#FFFFFF",
    background: isLiquidGlass
      ? "rgba(18, 26, 40, 0.34)"
      : isLight
        ? "rgba(246, 248, 255, 0.88)"
        : "rgba(14, 16, 28, 0.84)",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: isLiquidGlass
      ? "rgba(255, 255, 255, 0.14)"
      : isLight
        ? "rgba(0, 0, 0, 0.1)"
        : "rgba(255, 255, 255, 0.12)",
    boxShadow: isLiquidGlass
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 4px 14px rgba(0, 0, 0, 0.28)"
      : "0 4px 14px rgba(0, 0, 0, 0.28)",
    textShadow: isLiquidGlass ? "0 1px 4px rgba(0, 0, 0, 0.4)" : undefined,
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    transition: "transform 0.14s ease, filter 0.14s ease",
    cursor: "pointer",
  };

  const renderPill = (id: string): React.ReactNode => {
    switch (id) {
      case "usb":
        if (usbDrives.length === 0) return null;
        return (
          <button
            key="usb"
            className="status-pill-btn"
            style={{ ...pillStyle, width: 36, padding: 0 }}
            title={
              lang === "id"
                ? `Flash Drive (${usbDrives.map((d) => d.letter).join(", ")}) — Klik untuk Eject`
                : `USB Drive (${usbDrives.map((d) => d.letter).join(", ")}) — Click to Eject`
            }
            onClick={() => api.toggleUsbPopover().catch(() => {})}
          >
            <ExternalDriveGlyph size={17} />
          </button>
        );
      case "system":
        return (
          <button
            key="system"
            className="status-pill-btn"
            style={{ ...pillStyle, width: 36, padding: 0 }}
            title={`CPU ${Math.round(tick?.telemetry.cpu_percent ?? 0)}% • RAM ${Math.round(tick?.telemetry.mem_percent ?? 0)}% • GPU ${Math.round(tick?.telemetry.gpu_percent ?? 0)}%`}
            onClick={() => api.toggleSystemPopover().catch(() => {})}
          >
            <SystemMonitorGlyph color={isLight ? "#1C1C1E" : "#FFFFFF"} size={15.5} />
          </button>
        );
      case "wifi":
        return (
          <button
            key="wifi"
            className="status-pill-btn"
            style={{ ...pillStyle, width: 36, padding: 0 }}
            title={
              !wifiRadioOn
                ? lang === "id"
                  ? "Wi-Fi Nonaktif"
                  : "Wi-Fi Off"
                : wifiConnected
                  ? lang === "id"
                    ? `Wi-Fi (${wifiSignal}%) — Pilih Jaringan`
                    : `Wi-Fi (${wifiSignal}%) — Select Network`
                  : lang === "id"
                    ? "Wi-Fi Tidak Terhubung"
                    : "Wi-Fi Disconnected"
            }
            onClick={() => api.toggleWifiPopover().catch(() => {})}
          >
            <WifiGlyph
              color={isLight ? "#1C1C1E" : "#FFFFFF"}
              size={15}
              off={!wifiRadioOn || !wifiConnected}
              signal={wifiConnected ? wifiSignal : 0}
            />
          </button>
        );
      case "volume":
        return (
          <button
            key="volume"
            className="status-pill-btn"
            style={{ ...pillStyle, width: 36, padding: 0 }}
            title={lang === "id" ? "Mixer Volume" : "Volume Mixer"}
            onClick={() => api.toggleVolumePopover().catch(() => {})}
          >
            <VolumeGlyph
              color={audio?.muted ? "#FF453A" : isLight ? "#1C1C1E" : "#FFFFFF"}
              volume={audio?.volume ?? 0.5}
              muted={audio?.muted ?? false}
              size={15}
            />
          </button>
        );
      case "date":
        return (
          <button
            key="date"
            className="status-pill-btn"
            style={pillStyle}
            title={lang === "id" ? "Buka Tanggal & Janji" : "Open Calendar & Appointments"}
            onClick={() => api.openNotchTab("calendar").catch(() => {})}
          >
            <CalendarGlyph color={isLight ? "#1C1C1E" : "#FFFFFF"} />
            <span>{formatPillDate(now, lang)}</span>
          </button>
        );
      case "battery":
        if (!battery?.has_battery) return null;
        return (
          <button
            key="battery"
            className="status-pill-btn"
            style={
              isCriticalBattery
                ? {
                    ...pillStyle,
                    background: "rgba(255, 59, 48, 0.9)",
                    border: "1px solid rgba(255, 110, 102, 0.85)",
                    boxShadow: "0 4px 16px rgba(255, 59, 48, 0.45)",
                    color: "#FFFFFF",
                  }
                : pillStyle
            }
            title={
              lang === "id"
                ? `Baterai ${battery.percent}% — Buka Pengaturan Daya & Baterai`
                : `Battery ${battery.percent}% — Open Power & Battery Settings`
            }
            onClick={() => api.runSystemAction("open-power-settings").catch(() => {})}
          >
            <SolidBatteryGlyph
              percent={battery.percent}
              charging={battery.is_charging}
              energySaver={Boolean(battery.energy_saver)}
              criticalRedPill={isCriticalBattery}
              isLight={isLight}
            />
            <span
              style={{
                color: isCriticalBattery
                  ? "#FFFFFF"
                  : battery.is_charging
                    ? "#30D158"
                    : battery.energy_saver
                      ? "#FFCC00"
                      : battery.percent <= 20
                        ? "#FF453A"
                        : isLight
                          ? "#1C1C1E"
                          : "#FFFFFF",
              }}
            >
              {battery.percent}%
            </span>
          </button>
        );
      case "clock":
        return (
          <button
            key="clock"
            className="status-pill-btn"
            style={pillStyle}
            title={lang === "id" ? "Buka Pengaturan Tanggal & Waktu" : "Open Date & Time Settings"}
            onClick={() => api.runSystemAction("open-datetime-settings").catch(() => {})}
          >
            <span>{formatPillTime(now, format24h)}</span>
          </button>
        );
      case "tray":
        return (
          <button
            key="tray"
            className="status-pill-btn"
            style={{ ...pillStyle, width: 38, padding: 0 }}
            title={lang === "id" ? "Buka System Tray Yangitu" : "Open Yangitu System Tray"}
            onMouseEnter={() => setTrayHover(true)}
            onMouseLeave={() => setTrayHover(false)}
            onClick={() => {
              setTrayOpen((v) => !v);
              api.toggleTrayPopover().catch(() => {});
            }}
          >
            <TrayToggleGlyph
              color={isLight ? "#1C1C1E" : "#FFFFFF"}
              isLight={isLight}
              active={trayOpen}
              hovered={trayHover}
            />
          </button>
        );
      case "power":
        return (
          <button
            key="power"
            className="status-pill-btn"
            style={{ ...pillStyle, width: 36, padding: 0 }}
            title={lang === "id" ? "Daya (Sleep / Restart / Shut Down)" : "Power (Sleep / Restart / Shut Down)"}
            onClick={() => api.togglePowerPopover().catch(() => {})}
          >
            {isApplePower ? (
              <AppleLogoGlyph color={isLight ? "#1C1C1E" : "#FFFFFF"} size={14.5} />
            ) : (
              <WindowsLogoGlyph color={isLight ? "#1C1C1E" : "#FFFFFF"} size={13.5} />
            )}
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: isBottomAlign ? "flex-end" : "flex-start",
        justifyContent: isLeftAlign ? "flex-start" : "flex-end",
        paddingTop: isBottomAlign ? 0 : topOffset,
        paddingBottom: isBottomAlign ? 8 : 0,
        gap: 7,
        paddingLeft: isLeftAlign ? 2 : 0,
        paddingRight: isLeftAlign ? 0 : 2,
        background: "transparent",
      }}
    >
      {orderedPills.map((id) => renderPill(id))}

      <style>{`
        .status-pill-btn:hover {
          filter: brightness(1.16);
          transform: translateY(-0.5px);
        }
        .status-pill-btn:active {
          transform: scale(0.95);
        }
      `}</style>
    </div>
  );
};
