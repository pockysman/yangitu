import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FolderOpen,
  Link2,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
import { api, onSettingsTab, onUpdateAvailable } from "../api";
import { AppIcon } from "../components/AppIcon";
import { GlassSurface } from "../components/GlassSurface";
import {
  MacAboutInfoIcon,
  MacControlCenterIcon,
  MacDesktopDockIcon,
  MacDynamicIslandIcon,
  MacPrivacyShieldIcon,
  MacSettingsGearIcon,
  MacSidebarSquircle,
} from "../components/MacSettingsIcons";
import { TrafficLights } from "../components/TrafficLights";
import {
  AppleLogoGlyph,
  SfMoonGlyph,
  SfPowerGlyph,
  SfRestartGlyph,
  WindowsLogoGlyph,
} from "./PowerPopoverWindow";
import { VolumeGlyph } from "./VolumePopoverWindow";
import { WifiGlyph } from "./WifiPopoverWindow";
import { ExternalDriveGlyph } from "./UsbPopoverWindow";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";
import type {
  AboutPcInfo,
  CrashLogStatus,
  InstalledApp,
  QuickShareStatus,
  ThemeId,
  UpdateInfo,
} from "../types";

type TabId = "home" | "dynamic-island" | "dock" | "status" | "safety" | "about";

interface NavItem {
  id: TabId;
  labelKey: string;
  gradient: string;
  icon: React.ReactNode;
  headerIcon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "home",
    labelKey: "tab.home",
    gradient: "linear-gradient(180deg, #8E8E93 0%, #636366 100%)",
    icon: <MacSettingsGearIcon size={15} />,
    headerIcon: <MacSettingsGearIcon size={18} color="currentColor" />,
  },
  {
    id: "dynamic-island",
    labelKey: "tab.dynamicIsland",
    gradient: "linear-gradient(180deg, #3A3A3C 0%, #1C1C1E 100%)",
    icon: <MacDynamicIslandIcon size={13} />,
    headerIcon: <MacDynamicIslandIcon size={16} color="currentColor" />,
  },
  {
    id: "dock",
    labelKey: "tab.dock",
    gradient: "linear-gradient(180deg, #32ADE6 0%, #007AFF 100%)",
    icon: <MacDesktopDockIcon size={15} />,
    headerIcon: <MacDesktopDockIcon size={18} color="currentColor" />,
  },
  {
    id: "status",
    labelKey: "tab.status",
    gradient: "linear-gradient(180deg, #7D7AFF 0%, #5856D6 100%)",
    icon: <MacControlCenterIcon size={15} />,
    headerIcon: <MacControlCenterIcon size={18} color="currentColor" />,
  },
  {
    id: "safety",
    labelKey: "tab.safety",
    gradient: "linear-gradient(180deg, #FF6961 0%, #FF3B30 100%)",
    icon: <MacPrivacyShieldIcon size={14} />,
    headerIcon: <MacPrivacyShieldIcon size={17} color="currentColor" />,
  },
  {
    id: "about",
    labelKey: "tab.about",
    gradient: "linear-gradient(180deg, #64D2FF 0%, #0A84FF 100%)",
    icon: <MacAboutInfoIcon size={15} />,
    headerIcon: <MacAboutInfoIcon size={18} color="currentColor" />,
  },
];

function mapLegacyTab(t: string): TabId {
  switch (t) {
    case "general":
    case "appearance":
    case "home":
      return "home";
    case "sound":
    case "display":
    case "now-playing":
    case "notch":
    case "dynamic-island":
      return "dynamic-island";
    case "dock":
      return "dock";
    case "shelf":
    case "widgets":
    case "spotlight":
    case "status":
      return "status";
    case "crash":
    case "crashes":
    case "crash-reports":
    case "safety":
      return "safety";
    case "about":
      return "about";
    default:
      return "home";
  }
}

const LYRIC_COLORS = ["#67E8F9", "#FFFFFF", "#30D158", "#FFD60A", "#FF9F0A", "#FF375F", "#BF5AF2", "#0A84FF"];
const DOT_COLORS = ["#FFFFFF", "#0A84FF", "#30D158", "#67E8F9", "#FFD60A", "#FF9F0A", "#FF453A", "#BF5AF2"];

const ColorSwatchRow: React.FC<{
  title: string;
  desc?: string;
  presets: string[];
  value: string;
  onChange: (hex: string) => void;
}> = ({ title, desc, presets, value, onChange }) => (
  <div
    style={{
      padding: "11px 15px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13, fontWeight: 550 }}>{title}</div>
      {desc && (
        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>{desc}</div>
      )}
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
      {presets.map((hex) => (
        <button
          key={hex}
          onClick={() => onChange(hex)}
          title={hex}
          style={{
            width: 18,
            height: 18,
            borderRadius: 99,
            background: hex,
            border:
              value.toUpperCase() === hex.toUpperCase()
                ? "2.5px solid #FFFFFF"
                : "1px solid rgba(128,128,128,0.4)",
            boxShadow:
              value.toUpperCase() === hex.toUpperCase()
                ? "0 0 0 1px rgba(0,0,0,0.45)"
                : undefined,
          }}
        />
      ))}
      <input
        type="color"
        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#FFFFFF"}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        title="Custom color"
        style={{
          width: 22,
          height: 22,
          border: "1px solid var(--card-border)",
          borderRadius: 6,
          background: "transparent",
          padding: 0,
          cursor: "pointer",
        }}
      />
    </div>
  </div>
);

const THEME_CARDS: { id: ThemeId; name: string; bg: string; pill: string }[] = [
  {
    id: "liquid-glass",
    name: "Liquid Glass",
    bg: "linear-gradient(135deg, #F04E5E 0%, #3F7DF2 55%, #0A84FF 100%)",
    pill: "rgba(255,255,255,0.28)",
  },
  {
    id: "frosted-dark",
    name: "Dark Mode",
    bg: "linear-gradient(135deg, #2C313F 0%, #11141B 100%)",
    pill: "rgba(255,255,255,0.14)",
  },
  {
    id: "frosted-light",
    name: "Light Mode",
    bg: "linear-gradient(135deg, #F9FBFF 0%, #CBD5E1 100%)",
    pill: "rgba(255,255,255,0.72)",
  },
];

const Squircle: React.FC<{ color: string; children: React.ReactNode; size?: number }> = ({
  color,
  children,
  size = 24,
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.28),
      background: color,
      color: "#FFFFFF",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.32), 0 1px 2px rgba(0,0,0,0.18)",
    }}
  >
    {children}
  </div>
);

/** Clean icon-free toggle row for right pane */
const RowToggle: React.FC<{
  title: string;
  desc?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ title, desc, checked, onChange }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
      padding: "11px 15px",
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13, fontWeight: 550, lineHeight: 1.3 }}>{title}</div>
      {desc && (
        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
          {desc}
        </div>
      )}
    </div>
    <button
      className={`mac-toggle ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
      style={{ flexShrink: 0 }}
    >
      <div className="mac-toggle-knob" />
    </button>
  </div>
);

const PillSliderRow: React.FC<{
  title: string;
  valueLabel: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (val: number) => void;
}> = ({ title, valueLabel, min, max, step = 1, value, onChange }) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "11px 15px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 13, fontWeight: 550 }}>{title}</span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 650,
            padding: "2px 8px",
            borderRadius: 6,
            background: "var(--seg-bg)",
            border: "1px solid var(--card-border)",
            color: "var(--text-primary)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {valueLabel}
        </span>
      </div>
      <div className="apple-slider-wrap">
        <div className="apple-slider-track">
          <div className="apple-slider-fill" style={{ width: `${pct}%` }} />
          <div className="apple-slider-thumb" style={{ left: `${pct}%` }} />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="apple-slider-input"
        />
      </div>
    </div>
  );
};

const SectionLabel: React.FC<{ text: string }> = ({ text }) => (
  <div
    style={{
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-muted)",
      padding: "4px 4px 0",
      flexShrink: 0,
    }}
  >
    {text}
  </div>
);

const AnimatedSegmented: React.FC<{
  options: { value: string; label: React.ReactNode }[];
  value: string;
  onChange: (val: string) => void;
  turbo?: boolean;
  minWidth?: number;
}> = ({ options, value, onChange, turbo = false, minWidth }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 3,
    width: 0,
    ready: false,
  });

  const measure = () => {
    const activeEl = btnRefs.current[value];
    if (!activeEl) return;
    setThumb({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    measure();
  }, [value, options.length, ...options.map((o) => (typeof o.label === "string" ? o.label : o.value))]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  return (
    <div
      ref={containerRef}
      className="apple-segmented"
      style={{
        gridTemplateColumns: `repeat(${options.length}, auto)`,
        minWidth,
        flexShrink: 0,
      }}
    >
      {thumb.ready && (
        <div
          className="apple-seg-thumb"
          style={{
            width: thumb.width,
            transform: `translateX(${thumb.left}px)`,
            transition: turbo
              ? "none"
              : "transform 0.3s cubic-bezier(0.22, 1.12, 0.36, 1), width 0.3s cubic-bezier(0.22, 1.12, 0.36, 1)",
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            className={`apple-seg-btn ${active ? "active" : ""}`}
            style={{
              whiteSpace: "nowrap",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};

export const SettingsWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const dominantRgb = tick?.dominant_rgb ?? ctx?.dominant_rgb;
  const dominantHex = tick?.dominant_hex ?? ctx?.dominant_hex ?? "#0A84FF";
  const { config, saveConfig } = useYangituConfig(dominantRgb);
  const lang = config.language || "en";

  const [tab, setTab] = useState<TabId>("home");
  const [about, setAbout] = useState<AboutPcInfo | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installed, setInstalled] = useState<InstalledApp[]>([]);
  const [appFilter, setAppFilter] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [crashStatus, setCrashStatus] = useState<CrashLogStatus | null>(null);
  const [qsStatus, setQsStatus] = useState<QuickShareStatus | null>(null);
  const [qsCopiedUrl, setQsCopiedUrl] = useState<string | null>(null);
  const [gcalSyncing, setGcalSyncing] = useState(false);
  const [gcalMsg, setGcalMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [closing, setClosing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bounceInnerRef = useRef<HTMLDivElement>(null);
  const bounceOffsetRef = useRef(0);
  const bounceTimerRef = useRef<number | null>(null);

  // True damped harmonic spring overscroll (stiffness=280, damping=21)
  useEffect(() => {
    const el = scrollRef.current;
    const inner = bounceInnerRef.current;
    if (!el || !inner) return;

    let pos = 0;
    let vel = 0;
    let rafId: number | null = null;
    let releaseTimer: number | null = null;
    let lastTs = 0;

    const applyTransform = () => {
      inner.style.transform = `translateY(${pos.toFixed(2)}px)`;
    };

    const stopSpring = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const startSpringReturn = () => {
      stopSpring();
      lastTs = performance.now();
      const step = (ts: number) => {
        const dt = Math.min(0.032, Math.max(0.004, (ts - lastTs) / 1000));
        lastTs = ts;
        const stiffness = 280;
        const damping = 21;
        const acc = -stiffness * pos - damping * vel;
        vel += acc * dt;
        pos += vel * dt;
        if (Math.abs(pos) < 0.12 && Math.abs(vel) < 1.0) {
          pos = 0;
          vel = 0;
          applyTransform();
          rafId = null;
          return;
        }
        applyTransform();
        rafId = window.requestAnimationFrame(step);
      };
      rafId = window.requestAnimationFrame(step);
    };

    const onWheel = (e: WheelEvent) => {
      if (config.turbo_mode) return;
      const atTop = el.scrollTop <= 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      const pullingTop = atTop && e.deltaY < 0;
      const pullingBottom = atBottom && e.deltaY > 0;
      const reversing = (pos > 0 && e.deltaY > 0) || (pos < 0 && e.deltaY < 0);

      if (pullingTop || pullingBottom || reversing) {
        stopSpring();
        const resistance = 0.3 / (1 + Math.abs(pos) / 28);
        const delta = -e.deltaY * resistance;
        pos = Math.max(-54, Math.min(54, pos + delta));
        vel = delta * 8;
        bounceOffsetRef.current = pos;
        applyTransform();
        if (releaseTimer !== null) window.clearTimeout(releaseTimer);
        releaseTimer = window.setTimeout(startSpringReturn, 75);
      } else if (pos !== 0) {
        startSpringReturn();
      }
    };

    el.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      el.removeEventListener("wheel", onWheel);
      stopSpring();
      if (releaseTimer !== null) window.clearTimeout(releaseTimer);
    };
  }, [config.turbo_mode]);

  useEffect(() => {
    bounceOffsetRef.current = 0;
    if (bounceInnerRef.current) {
      bounceInnerRef.current.style.transition = "none";
      bounceInnerRef.current.style.transform = "translateY(0px)";
    }
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [tab]);

  const refreshCrashStatus = () => {
    api.getCrashLogStatus().then(setCrashStatus).catch(() => {});
  };

  const smoothClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("settings").catch(() => {});
    }, 155);
  };

  useEffect(() => {
    api.getAboutInfo().then(setAbout).catch(() => {});
    api.getUpdateStatus().then(setUpdateInfo).catch(() => {});
    api.getInstalledApps().then(setInstalled).catch(() => {});
    api.getQuickShareStatus().then(setQsStatus).catch(() => {});
    refreshCrashStatus();
    const unlistenP = onSettingsTab((t) => setTab(mapLegacyTab(t)));
    const unlistenUpd = onUpdateAvailable((info) => setUpdateInfo(info));
    const onFocus = () => {
      setClosing(false);
      refreshCrashStatus();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      unlistenP.then((u) => u());
      unlistenUpd.then((u) => u());
    };
  }, []);

  // flexShrink: 0 prevents CSS flexbox from ever squishing or clipping cards!
  const isLiquidGlass = config.theme === "liquid-glass";
  const cardStyle: React.CSSProperties = {
    borderRadius: 14,
    background: isLiquidGlass ? "rgba(255, 255, 255, 0.075)" : "var(--tile-bg)",
    border: isLiquidGlass ? "1px solid rgba(255, 255, 255, 0.16)" : "1px solid var(--card-border)",
    boxShadow: isLiquidGlass ? "inset 0 1px 0 rgba(255, 255, 255, 0.22)" : undefined,
    overflow: "hidden",
    flexShrink: 0,
  };

  const divider = <div style={{ height: 1, background: "var(--separator)", margin: "0 15px" }} />;

  const activeNav = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];
  const filteredApps = installed.filter((a) =>
    a.name.toLowerCase().includes(appFilter.toLowerCase())
  );
  const dockSizePreset =
    config.dock.icon_size <= 36 ? "Small" : config.dock.icon_size <= 46 ? "Medium" : "Large";

  return (
    <div
      className={closing ? "anim-win-close" : "anim-pop-in"}
      style={{ width: "100%", height: "100%", padding: 0 }}
    >
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={22}
        style={{
          width: "100%",
          height: "100%",
          boxShadow:
            "inset 0 1px 0.5px var(--glass-border-top), inset 0 -1px 0.5px var(--glass-border-bottom), inset 1px 0 0.5px rgba(255,255,255,0.18), inset -1px 0 0.5px rgba(255,255,255,0.12)",
        }}
      >
        <div style={{ display: "flex", width: "100%", height: "100%", minHeight: 0 }}>
          {/* Clean 6-Tab Sidebar */}
          <div
            style={{
              width: 214,
              flexShrink: 0,
              borderRight: "1px solid var(--separator)",
              display: "flex",
              flexDirection: "column",
              padding: "13px 10px 11px",
              background:
                config.theme === "frosted-light"
                  ? "rgba(255,255,255,0.28)"
                  : isLiquidGlass
                    ? "rgba(8, 12, 20, 0.24)"
                    : "rgba(0,0,0,0.14)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                padding: "2px 6px 14px",
              }}
            >
              <TrafficLights
                onClose={smoothClose}
                onMinimize={smoothClose}
                onMaximize={() => {
                  api.toggleSettingsMaximize().catch(() => {});
                }}
              />
              <div
                data-tauri-drag-region
                onDoubleClick={() => {
                  api.toggleSettingsMaximize().catch(() => {});
                }}
                style={{ flex: 1, height: 18, cursor: "grab" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {NAV_ITEMS.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "7px 10px",
                      borderRadius: 10,
                      background: active
                        ? config.theme === "frosted-light"
                          ? "rgba(0,0,0,0.08)"
                          : isLiquidGlass
                            ? "rgba(255,255,255,0.17)"
                            : "rgba(255,255,255,0.16)"
                        : "transparent",
                      border:
                        active && isLiquidGlass
                          ? "1px solid rgba(255,255,255,0.20)"
                          : "1px solid transparent",
                      boxShadow:
                        active && isLiquidGlass
                          ? "inset 0 1px 0 rgba(255,255,255,0.22)"
                          : undefined,
                      color: "var(--text-primary)",
                      fontSize: 13,
                      fontWeight: active ? 600 : 500,
                      textAlign: "left",
                      transition: "background 0.14s ease, border-color 0.14s ease",
                    }}
                  >
                    <MacSidebarSquircle
                      theme={config.theme}
                      gradient={item.gradient}
                      active={active}
                      size={26}
                    >
                      {item.icon}
                    </MacSidebarSquircle>
                    <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {tr(lang, item.labelKey)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ flex: 1, minHeight: 12 }} />

            <div
              style={{
                borderTop: "1px solid var(--separator)",
                paddingTop: 10,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <button
                onClick={() => api.runSystemAction("restore-taskbar")}
                className="glass-pill-btn"
                style={{ justifyContent: "center", fontSize: 11.5, borderRadius: 9, padding: "6px 10px" }}
              >
                {tr(lang, "btn.restoreTaskbar")}
              </button>
              <button
                onClick={smoothClose}
                className="glass-pill-btn"
                style={{ justifyContent: "center", fontSize: 11.5, borderRadius: 9, padding: "6px 10px" }}
              >
                {tr(lang, "btn.closeToTray")}
              </button>
            </div>
          </div>

          {/* Right Pane — Scrollable with zero clipped cards */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0 }}>
            <div
              data-tauri-drag-region
              onDoubleClick={() => {
                api.toggleSettingsMaximize().catch(() => {});
              }}
              style={{
                height: 54,
                flexShrink: 0,
                padding: "0 22px",
                display: "flex",
                alignItems: "center",
                gap: 10,
                borderBottom: "1px solid var(--separator)",
                cursor: "grab",
              }}
            >
              {isLiquidGlass ? (
                <span style={{ color: "var(--text-primary)", display: "flex", alignItems: "center", opacity: 0.94 }}>
                  {activeNav.headerIcon}
                </span>
              ) : (
                <MacSidebarSquircle theme={config.theme} gradient={activeNav.gradient} active size={26}>
                  {activeNav.icon}
                </MacSidebarSquircle>
              )}
              <span
                className="sf-display"
                style={{ fontSize: 17.5, fontWeight: 700, letterSpacing: "-0.02em" }}
              >
                {tr(lang, activeNav.labelKey)}
              </span>
            </div>

            <div
              ref={scrollRef}
              className="settings-scroll"
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: "auto",
                padding: "16px 22px 26px",
              }}
            >
              <div
                ref={bounceInnerRef}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                  willChange: "transform",
                }}
              >
              {/* --- TAB 1: QUICK START / BERANDA --- */}
              {tab === "home" && (
                <>
                  {updateInfo?.has_update && (
                    <div
                      style={{
                        ...cardStyle,
                        padding: "12px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        borderColor: "rgba(10, 132, 255, 0.55)",
                        background: "rgba(10, 132, 255, 0.16)",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>
                          {tr(lang, "update.available")} • v{updateInfo.latest_version}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "update.desc")}
                        </div>
                      </div>
                      <button
                        className="glass-pill-btn active"
                        style={{ fontSize: 11.5, padding: "6px 12px", flexShrink: 0 }}
                        onClick={() =>
                          api
                            .openUpdateUrl(updateInfo.download_url || updateInfo.release_url)
                            .catch(() => {})
                        }
                      >
                        {tr(lang, "update.upgrade")}
                      </button>
                    </div>
                  )}
                  <SectionLabel text={tr(lang, "sec.basics")} />
                  <div style={cardStyle}>
                    <div
                      style={{
                        padding: "11px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 14,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "general.language")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "general.languageDesc")}
                        </div>
                      </div>
                      <AnimatedSegmented
                        value={lang === "id" ? "id" : "en"}
                        turbo={Boolean(config.turbo_mode)}
                        minWidth={224}
                        options={[
                          { value: "en", label: "English" },
                          { value: "id", label: "Bahasa Indonesia" },
                        ]}
                        onChange={(v) => saveConfig({ ...config, language: v })}
                      />
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "general.autostart")}
                      desc={tr(lang, "general.autostartDesc")}
                      checked={!!config.launch_at_startup}
                      onChange={(v) => saveConfig({ ...config, launch_at_startup: v })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "general.turboMode")}
                      desc={tr(lang, "general.turboModeDesc")}
                      checked={!!config.turbo_mode}
                      onChange={(v) => saveConfig({ ...config, turbo_mode: v })}
                    />
                  </div>

                  <SectionLabel text={tr(lang, "sec.theme")} />
                  <div style={cardStyle}>
                    <div style={{ padding: "13px 15px" }}>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                        {THEME_CARDS.map((tc) => {
                          const active = config.theme === tc.id;
                          return (
                            <button
                              key={tc.id}
                              onClick={() => saveConfig({ ...config, theme: tc.id })}
                              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}
                            >
                              <div
                                style={{
                                  width: "100%",
                                  height: 54,
                                  borderRadius: 11,
                                  background: tc.bg,
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  padding: 6,
                                  border: active
                                    ? "2.5px solid var(--accent)"
                                    : "1px solid rgba(128,128,128,0.28)",
                                }}
                              >
                                <div
                                  style={{
                                    width: "70%",
                                    height: 20,
                                    borderRadius: 999,
                                    background: tc.pill,
                                    border: "1px solid rgba(255,255,255,0.45)",
                                  }}
                                />
                              </div>
                              <span style={{ fontSize: 11.5, fontWeight: active ? 700 : 500 }}>
                                {tc.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "general.adaptiveTint")}
                      desc={`${tr(lang, "general.adaptiveTintDesc")} • ${dominantHex}`}
                      checked={config.adaptive_wallpaper_tint}
                      onChange={(v) => saveConfig({ ...config, adaptive_wallpaper_tint: v })}
                    />
                    {divider}
                    {/* Accent Color Picker — automatically disabled when Adaptive Wallpaper Color is ON */}
                    <div
                      style={{
                        padding: "11px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        opacity: config.adaptive_wallpaper_tint ? 0.42 : 1,
                        pointerEvents: config.adaptive_wallpaper_tint ? "none" : "auto",
                        transition: "opacity 0.18s ease",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "general.accentColor")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {config.adaptive_wallpaper_tint
                            ? tr(lang, "general.accentAutoDisabled")
                            : tr(lang, "general.accentColorDesc")}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                        {["#0A84FF", "#30D158", "#FF9F0A", "#FF453A", "#BF5AF2", "#64D2FF", "#FF375F"].map(
                          (hex) => {
                            const selected = (config.accent_color || "#0A84FF").toUpperCase() === hex;
                            return (
                              <button
                                key={hex}
                                disabled={config.adaptive_wallpaper_tint}
                                onClick={() => saveConfig({ ...config, accent_color: hex })}
                                style={{
                                  width: 20,
                                  height: 20,
                                  borderRadius: "50%",
                                  background: hex,
                                  border: selected ? "2px solid #FFFFFF" : "1px solid rgba(255,255,255,0.28)",
                                  boxShadow: selected ? `0 0 0 2px ${hex}88` : "none",
                                  cursor: config.adaptive_wallpaper_tint ? "not-allowed" : "pointer",
                                  padding: 0,
                                }}
                                title={hex}
                              />
                            );
                          }
                        )}
                      </div>
                    </div>
                    {divider}
                    {/* Liquid Glass Opacity Slider + live preview bar */}
                    <PillSliderRow
                      title={tr(lang, "general.glassOpacity")}
                      valueLabel={`${config.glass_opacity ?? 35}%`}
                      min={15}
                      max={95}
                      step={1}
                      value={config.glass_opacity ?? 35}
                      onChange={(v) => saveConfig({ ...config, glass_opacity: Math.round(v) })}
                    />
                    <div style={{ padding: "0 15px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
                      <span style={{ fontSize: 10.5, color: "var(--text-secondary)" }}>
                        {tr(lang, "general.glassOpacityDesc")}
                      </span>
                      <div
                        style={{
                          height: 30,
                          borderRadius: 10,
                          background:
                            "linear-gradient(90deg, #1D4ED8 0%, #7C3AED 38%, #EC4899 72%, #F59E0B 100%)",
                          padding: 4,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: "92%",
                            height: "100%",
                            borderRadius: 7,
                            background:
                              config.theme === "frosted-light"
                                ? `rgba(246, 248, 255, ${Math.min(0.95, Math.max(0.22, (config.glass_opacity ?? 35) / 100 + 0.3)).toFixed(2)})`
                                : `rgba(18, 24, 36, ${((config.glass_opacity ?? 35) / 100).toFixed(2)})`,
                            border: "1px solid rgba(255,255,255,0.42)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 10.5,
                            fontWeight: 600,
                            color: config.theme === "frosted-light" ? "#1C1C1E" : "#FFFFFF",
                            backdropFilter: "blur(10px)",
                          }}
                        >
                          {config.glass_opacity ?? 35}% • Liquid Glass Preview
                        </div>
                      </div>
                    </div>
                  </div>

                  <SectionLabel text={tr(lang, "sec.quick")} />
                  <div style={cardStyle}>
                    <RowToggle
                      title={tr(lang, "di.enable")}
                      desc={tr(lang, "di.enableDesc")}
                      checked={config.notch.enabled}
                      onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, enabled: v } })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "dock.enable")}
                      desc={tr(lang, "dock.enableDesc")}
                      checked={config.dock.enabled}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, enabled: v } })}
                    />
                    {divider}
                    <div style={{ padding: "11px 15px", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "dock.finderIcon")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "dock.finderIconDesc")}
                        </div>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                        {(
                          [
                            ["finder", tr(lang, "dock.iconFinder")],
                            ["blue-folder", tr(lang, "dock.iconBlueFolder")],
                            ["windows", tr(lang, "dock.iconWindows")],
                          ] as [string, string][]
                        ).map(([styleId, labelText]) => {
                          const active = (config.dock.finder_icon_style || "finder") === styleId;
                          return (
                            <button
                              key={styleId}
                              onClick={() =>
                                saveConfig({
                                  ...config,
                                  dock: { ...config.dock, finder_icon_style: styleId },
                                })
                              }
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 6,
                                padding: "9px 6px",
                                borderRadius: 11,
                                background: active ? "var(--seg-active)" : "var(--seg-bg)",
                                border: active
                                  ? "2px solid var(--accent)"
                                  : "1px solid var(--card-border)",
                              }}
                            >
                              <AppIcon
                                name="Finder"
                                path="C:\Windows\explorer.exe"
                                finderIconStyle={styleId}
                                size={30}
                              />
                              <span style={{ fontSize: 11, fontWeight: active ? 700 : 500 }}>
                                {labelText}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "general.statusPills")}
                      desc={tr(lang, "general.statusPillsDesc")}
                      checked={config.status_pills_enabled ?? true}
                      onChange={(v) => saveConfig({ ...config, status_pills_enabled: v })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "general.hideTaskbar")}
                      desc={tr(lang, "general.hideTaskbarDesc")}
                      checked={config.dock.hide_windows_taskbar}
                      onChange={(v) =>
                        saveConfig({ ...config, dock: { ...config.dock, hide_windows_taskbar: v } })
                      }
                    />
                  </div>
                </>
              )}

              {/* --- TAB 2: DYNAMIC ISLAND --- */}
              {tab === "dynamic-island" && (
                <>
                  <div style={cardStyle}>
                    <RowToggle
                      title={tr(lang, "di.enable")}
                      desc={tr(lang, "di.enableDesc")}
                      checked={config.notch.enabled}
                      onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, enabled: v } })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.autoHide")}
                      desc={tr(lang, "di.autoHideDesc")}
                      checked={config.notch.auto_hide ?? true}
                      onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, auto_hide: v } })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.idleClock")}
                      desc={tr(lang, "di.idleClockDesc")}
                      checked={config.notch.show_idle_clock ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_idle_clock: v } })
                      }
                    />
                    <div
                      style={{
                        padding: "0 15px 12px",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <span style={{ fontSize: 10.5, color: "var(--text-secondary)", alignSelf: "flex-start" }}>
                        {tr(lang, "preview.live")}
                      </span>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          minWidth: config.time_format === "24h" ? 96 : 118,
                          height: 30,
                          padding: "0 14px",
                          borderRadius: 999,
                          background: "#000000",
                          border: "1px solid rgba(255,255,255,0.14)",
                          color: "#FFFFFF",
                          fontSize: 13,
                          fontWeight: 700,
                          letterSpacing: "-0.015em",
                          fontVariantNumeric: "tabular-nums",
                          opacity: (config.notch.show_idle_clock ?? true) ? 1 : 0.35,
                          transition: "opacity 0.2s ease",
                        }}
                      >
                        {(config.notch.show_idle_clock ?? true)
                          ? config.time_format === "24h"
                            ? "16:29"
                            : "4:29 PM"
                          : lang === "id"
                            ? "Mati"
                            : "Off"}
                      </div>
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.lyrics")}
                      desc={tr(lang, "di.lyricsDesc")}
                      checked={config.notch.show_lyrics ?? true}
                      onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, show_lyrics: v } })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.romanize")}
                      desc={tr(lang, "di.romanizeDesc")}
                      checked={config.notch.romanize_lyrics ?? true}
                      onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, romanize_lyrics: v } })}
                    />
                    {divider}
                    <PillSliderRow
                      title={tr(lang, "di.lyricSize")}
                      valueLabel={`${(config.notch.lyric_font_size ?? 12).toFixed(1)} px`}
                      min={10}
                      max={18}
                      step={0.5}
                      value={config.notch.lyric_font_size ?? 12}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          notch: { ...config.notch, lyric_font_size: Math.round(v * 2) / 2 },
                        })
                      }
                    />
                    <div style={{ padding: "0 15px 12px", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 10.5, color: "var(--text-secondary)", alignSelf: "flex-start" }}>
                        {tr(lang, "di.lyricSizeHint")}
                      </span>
                      <div
                        style={{
                          display: "inline-flex",
                          alignSelf: "center",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "0 18px",
                          height: Math.max(32, Math.round((config.notch.lyric_font_size ?? 12) * 2.05 + 8)),
                          borderRadius: 999,
                          background: "#000000",
                          border: "1px solid rgba(255,255,255,0.12)",
                        }}
                      >
                        <span
                          style={{
                            fontSize: config.notch.lyric_font_size ?? 12,
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                            backgroundImage: `linear-gradient(90deg, ${config.notch.lyric_highlight_color || "#67E8F9"} 0%, #FFFFFF 55%, rgba(255,255,255,0.48) 58%, rgba(255,255,255,0.48) 100%)`,
                            WebkitBackgroundClip: "text",
                            backgroundClip: "text",
                            WebkitTextFillColor: "transparent",
                            color: "transparent",
                          }}
                        >
                          But you were born 19th of June
                        </span>
                      </div>
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.lyricMatchArt")}
                      desc={tr(lang, "di.lyricMatchArtDesc")}
                      checked={!!config.notch.lyric_color_match_artwork}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, lyric_color_match_artwork: v } })
                      }
                    />
                    {divider}
                    <div style={{ opacity: config.notch.lyric_color_match_artwork ? 0.5 : 1, transition: "opacity 0.16s ease" }}>
                      <ColorSwatchRow
                        title={tr(lang, "di.lyricColor")}
                        desc={tr(lang, "di.lyricColorDesc")}
                        presets={LYRIC_COLORS}
                        value={config.notch.lyric_highlight_color || "#67E8F9"}
                        onChange={(hex) =>
                          saveConfig({ ...config, notch: { ...config.notch, lyric_highlight_color: hex } })
                        }
                      />
                    </div>
                    {divider}
                    <PillSliderRow
                      title={tr(lang, "di.lyricsOffset")}
                      valueLabel={`${(config.notch.lyrics_offset_secs ?? 0) > 0 ? "+" : ""}${(config.notch.lyrics_offset_secs ?? 0).toFixed(1)}s`}
                      min={-3.0}
                      max={3.0}
                      step={0.1}
                      value={config.notch.lyrics_offset_secs ?? 0}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          notch: { ...config.notch, lyrics_offset_secs: Math.round(v * 10) / 10 },
                        })
                      }
                    />
                  </div>

                  <SectionLabel text={tr(lang, "sec.alerts")} />
                  <div style={cardStyle}>
                    <RowToggle
                      title={tr(lang, "sound.showHud")}
                      desc={tr(lang, "sound.showHudDesc")}
                      checked={config.notch.show_sound_hud ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_sound_hud: v } })
                      }
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "display.showHud")}
                      desc={tr(lang, "display.showHudDesc")}
                      checked={config.notch.show_brightness_hud ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_brightness_hud: v } })
                      }
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.batteryHud")}
                      desc={tr(lang, "di.batteryHudDesc")}
                      checked={config.notch.show_battery_hud ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_battery_hud: v } })
                      }
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.lowBatteryHud")}
                      desc={tr(lang, "di.lowBatteryHudDesc")}
                      checked={config.notch.show_low_battery_hud ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_low_battery_hud: v } })
                      }
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.screenshotHud")}
                      desc={tr(lang, "di.screenshotHudDesc")}
                      checked={config.notch.show_screenshot_hud ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_screenshot_hud: v } })
                      }
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.hideNativeOsd")}
                      desc={tr(lang, "di.hideNativeOsdDesc")}
                      checked={config.notch.hide_native_osd ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, hide_native_osd: v } })
                      }
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.whatsappHud")}
                      desc={tr(lang, "di.whatsappHudDesc")}
                      checked={config.notch.show_whatsapp_hud ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_whatsapp_hud: v } })
                      }
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "di.callHud")}
                      desc={tr(lang, "di.callHudDesc")}
                      checked={config.notch.show_call_hud ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, show_call_hud: v } })
                      }
                    />
                  </div>

                  <SectionLabel text={tr(lang, "di.customTabs")} />
                  <div style={cardStyle}>
                    <div style={{ padding: "10px 15px 4px", fontSize: 11, color: "var(--text-secondary)" }}>
                      {tr(lang, "di.customTabsDesc")}
                    </div>
                    {(
                      [
                        ["media", tr(lang, "notch.media")],
                        ["notifs", tr(lang, "notifs.title")],
                        ["focus", tr(lang, "notch.focus")],
                        ["quick-share", tr(lang, "notch.quickShare")],
                        ["calendar", tr(lang, "notch.calendar")],
                      ] as [string, string][]
                    ).map(([id, lbl], i, arr) => {
                      const currentTabs =
                        config.notch.enabled_tabs && config.notch.enabled_tabs.length > 0
                          ? config.notch.enabled_tabs
                          : ["media", "notifs", "focus", "quick-share", "calendar"];
                      const checked = currentTabs.includes(id);
                      return (
                        <React.Fragment key={id}>
                          <RowToggle
                            title={lbl}
                            checked={checked}
                            onChange={(next) => {
                              if (!next && currentTabs.length <= 1) return;
                              const updated = next
                                ? Array.from(new Set([...currentTabs, id]))
                                : currentTabs.filter((t) => t !== id);
                              saveConfig({
                                ...config,
                                notch: { ...config.notch, enabled_tabs: updated },
                              });
                            }}
                          />
                          {i < arr.length - 1 && divider}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <SectionLabel text={tr(lang, "gcal.title")} />
                  <div style={{ ...cardStyle, padding: "12px 15px", display: "flex", flexDirection: "column", gap: 9 }}>
                    <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.35 }}>
                      {tr(lang, "gcal.desc")}
                    </div>
                    <input
                      value={config.notch.google_calendar_ics_url || ""}
                      onChange={(e) =>
                        saveConfig({
                          ...config,
                          notch: { ...config.notch, google_calendar_ics_url: e.target.value },
                        })
                      }
                      placeholder={tr(lang, "gcal.placeholder")}
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        borderRadius: 9,
                        background: "var(--seg-bg)",
                        border: "1px solid var(--card-border)",
                        fontSize: 11.5,
                        color: "var(--text-primary)",
                      }}
                    />
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        className="glass-pill-btn active"
                        disabled={gcalSyncing}
                        style={{ fontSize: 11.5, padding: "6px 12px" }}
                        onClick={() => {
                          setGcalSyncing(true);
                          setGcalMsg(null);
                          api
                            .syncGoogleCalendar(config.notch.google_calendar_ics_url || "")
                            .then((res) => setGcalMsg({ ok: res.ok, text: res.message }))
                            .catch((err) => setGcalMsg({ ok: false, text: String(err) }))
                            .finally(() => setGcalSyncing(false));
                        }}
                      >
                        <RefreshCw size={12} className={gcalSyncing ? "spin-slow" : ""} /> {tr(lang, "gcal.syncNow")}
                      </button>
                      <button
                        className="glass-pill-btn"
                        style={{ fontSize: 11.5, padding: "6px 12px" }}
                        onClick={() =>
                          api.launchApp("https://calendar.google.com/calendar/u/0/r/settings").catch(() => {})
                        }
                      >
                        {tr(lang, "gcal.openGuide")}
                      </button>
                    </div>
                    {gcalMsg && (
                      <div
                        style={{
                          fontSize: 11,
                          padding: "6px 10px",
                          borderRadius: 8,
                          background: gcalMsg.ok ? "rgba(48,209,88,0.16)" : "rgba(255,69,58,0.16)",
                          color: gcalMsg.ok ? "#7CFF9B" : "#FF857E",
                          wordBreak: "break-word",
                        }}
                      >
                        {gcalMsg.text}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* --- TAB 3: DOCK & TASKBAR --- */}
              {tab === "dock" && (
                <>
                  {/* Live Dock Mini-Preview */}
                  <div
                    style={{
                      ...cardStyle,
                      padding: "12px 15px 14px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--text-secondary)", alignSelf: "flex-start" }}>
                      {tr(lang, "preview.live")}
                    </span>
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "flex-end",
                        gap: dockSizePreset === "Small" ? 7 : dockSizePreset === "Medium" ? 9 : 11,
                        padding: dockSizePreset === "Small" ? "7px 12px 5px" : dockSizePreset === "Medium" ? "8px 14px 6px" : "9px 16px 6px",
                        borderRadius: 16,
                        background: "rgba(255,255,255,0.1)",
                        border: "1px solid rgba(255,255,255,0.22)",
                        boxShadow: "0 8px 22px rgba(0,0,0,0.24)",
                        transition: "all 0.24s cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                    >
                      {[
                        { name: "Finder", path: "C:\\Windows\\explorer.exe", active: true },
                        { name: "Launchpad", path: "spotlight:apps", active: false },
                        { name: "Terminal", path: "C:\\Windows\\System32\\cmd.exe", active: true },
                        { name: "Settings", path: "builtin:settings", active: false },
                      ].map((item) => {
                        const prevSize = dockSizePreset === "Small" ? 26 : dockSizePreset === "Medium" ? 32 : 38;
                        const dotColor = config.dock.indicator_color || "#FFFFFF";
                        return (
                          <div
                            key={item.name}
                            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}
                          >
                            <AppIcon
                              name={item.name}
                              path={item.path}
                              finderIconStyle={config.dock.finder_icon_style}
                              size={prevSize}
                            />
                            <span
                              style={{
                                width: 4,
                                height: 4,
                                borderRadius: 99,
                                background: item.active ? dotColor : "transparent",
                                boxShadow: item.active ? `0 0 6px ${dotColor}` : "none",
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={cardStyle}>
                    <RowToggle
                      title={tr(lang, "dock.enable")}
                      desc={tr(lang, "dock.enableDesc")}
                      checked={config.dock.enabled}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, enabled: v } })}
                    />
                    {divider}
                    <div style={{ padding: "11px 15px", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "dock.finderIcon")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "dock.finderIconDesc")}
                        </div>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                        {(
                          [
                            ["finder", tr(lang, "dock.iconFinder")],
                            ["blue-folder", tr(lang, "dock.iconBlueFolder")],
                            ["windows", tr(lang, "dock.iconWindows")],
                          ] as [string, string][]
                        ).map(([styleId, labelText]) => {
                          const active = (config.dock.finder_icon_style || "finder") === styleId;
                          return (
                            <button
                              key={styleId}
                              onClick={() =>
                                saveConfig({
                                  ...config,
                                  dock: { ...config.dock, finder_icon_style: styleId },
                                })
                              }
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 6,
                                padding: "9px 6px",
                                borderRadius: 11,
                                background: active ? "var(--seg-active)" : "var(--seg-bg)",
                                border: active
                                  ? "2px solid var(--accent)"
                                  : "1px solid var(--card-border)",
                              }}
                            >
                              <AppIcon
                                name="Finder"
                                path="C:\Windows\explorer.exe"
                                finderIconStyle={styleId}
                                size={30}
                              />
                              <span style={{ fontSize: 11, fontWeight: active ? 700 : 500 }}>
                                {labelText}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {divider}
                    <div style={{ padding: "11px 15px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
                      <span style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "dock.iconSize")}</span>
                      <AnimatedSegmented
                        value={dockSizePreset}
                        turbo={Boolean(config.turbo_mode)}
                        minWidth={220}
                        options={[
                          { value: "Small", label: tr(lang, "dock.small") },
                          { value: "Medium", label: tr(lang, "dock.medium") },
                          { value: "Large", label: tr(lang, "dock.large") },
                        ]}
                        onChange={(lbl) => {
                          const sz = lbl === "Small" ? 34 : lbl === "Medium" ? 42 : 52;
                          saveConfig({ ...config, dock: { ...config.dock, icon_size: sz } });
                        }}
                      />
                    </div>
                    {divider}
                    <ColorSwatchRow
                      title={tr(lang, "dock.indicatorColor")}
                      desc={tr(lang, "dock.indicatorColorDesc")}
                      presets={DOT_COLORS}
                      value={config.dock.indicator_color || "#FFFFFF"}
                      onChange={(hex) =>
                        saveConfig({ ...config, dock: { ...config.dock, indicator_color: hex } })
                      }
                    />
                    {divider}
                    <div style={{ padding: "11px 15px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "dock.launchpadAction")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "dock.launchpadActionDesc")}
                        </div>
                      </div>
                      <AnimatedSegmented
                        value={config.dock.launchpad_action === "windows-start" ? "windows-start" : "spotlight"}
                        turbo={Boolean(config.turbo_mode)}
                        minWidth={236}
                        options={[
                          { value: "spotlight", label: tr(lang, "dock.launchpadYangitu") },
                          { value: "windows-start", label: tr(lang, "dock.launchpadWindows") },
                        ]}
                        onChange={(v) =>
                          saveConfig({ ...config, dock: { ...config.dock, launchpad_action: v } })
                        }
                      />
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "dock.autoHide")}
                      desc={tr(lang, "dock.autoHideDesc")}
                      checked={config.dock.auto_hide}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, auto_hide: v } })}
                    />
                    {divider}
                    <PillSliderRow
                      title={tr(lang, "dock.autoHideDelay")}
                      valueLabel={`${(config.dock.auto_hide_delay_secs ?? 3.0).toFixed(1)} s`}
                      min={0.5}
                      max={10}
                      step={0.5}
                      value={config.dock.auto_hide_delay_secs ?? 3.0}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          dock: { ...config.dock, auto_hide_delay_secs: Math.round(v * 2) / 2 },
                        })
                      }
                    />
                    <div style={{ padding: "0 15px 10px", fontSize: 10.8, color: "var(--text-secondary)" }}>
                      {tr(lang, "dock.autoHideDelayDesc")}
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "dock.anim")}
                      desc={tr(lang, "dock.animDesc")}
                      checked={config.dock.minimize_animation ?? true}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, minimize_animation: v } })}
                    />
                    {divider}
                    <div style={{ padding: "11px 15px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "dock.animStyle")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "dock.animStyleDesc")}
                        </div>
                      </div>
                      <AnimatedSegmented
                        value={config.dock.window_animation_style === "slide" ? "slide" : "genie"}
                        turbo={Boolean(config.turbo_mode)}
                        minWidth={168}
                        options={[
                          { value: "genie", label: tr(lang, "dock.animGenie") },
                          { value: "slide", label: tr(lang, "dock.animSlide") },
                        ]}
                        onChange={(v) =>
                          saveConfig({ ...config, dock: { ...config.dock, window_animation_style: v } })
                        }
                      />
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "general.hideTaskbar")}
                      desc={tr(lang, "general.hideTaskbarDesc")}
                      checked={config.dock.hide_windows_taskbar}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, hide_windows_taskbar: v } })}
                    />
                  </div>

                  <div style={cardStyle}>
                    <div style={{ padding: "10px 15px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                        {tr(lang, "dock.pinned")} ({config.dock.pinned_apps.length})
                      </span>
                      <button
                        onClick={() => setShowPicker((p) => !p)}
                        className="glass-pill-btn active"
                        style={{ fontSize: 11, padding: "4px 10px" }}
                      >
                        <Plus size={12} /> {tr(lang, "dock.addApp")}
                      </button>
                    </div>
                    {showPicker && (
                      <div style={{ padding: "0 15px 10px" }}>
                        <input
                          value={appFilter}
                          onChange={(e) => setAppFilter(e.target.value)}
                          placeholder="Search Start Menu apps…"
                          style={{
                            width: "100%",
                            padding: "6px 10px",
                            borderRadius: 8,
                            background: "var(--seg-bg)",
                            border: "1px solid var(--card-border)",
                            fontSize: 12,
                            marginBottom: 6,
                          }}
                        />
                        <div style={{ maxHeight: 130, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
                          {filteredApps.slice(0, 25).map((a) => (
                            <button
                              key={a.path}
                              onClick={() => {
                                api.pinAppToDock(a.name, a.path, []);
                                setShowPicker(false);
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "5px 9px",
                                borderRadius: 7,
                                fontSize: 12,
                                textAlign: "left",
                                background: "var(--tile-bg)",
                              }}
                            >
                              <AppIcon name={a.name} path={a.path} size={19} />
                              <span style={{ flex: 1 }}>{a.name}</span>
                              <Plus size={12} />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {divider}
                    {config.dock.pinned_apps.map((app, idx) => (
                      <React.Fragment key={app.id}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 15px" }}>
                          <AppIcon name={app.name} path={app.path} size={22} />
                          <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 500 }}>{app.name}</div>
                          {app.path !== "spotlight:apps" && (
                            <button onClick={() => api.unpinAppFromDock(app.path)} style={{ color: "#FF6961", padding: 4 }}>
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                        {idx < config.dock.pinned_apps.length - 1 && divider}
                      </React.Fragment>
                    ))}
                  </div>
                </>
              )}

              {/* --- TAB 4: STATUS & SHARE --- */}
              {tab === "status" && (
                <>
                  {/* Live Status Pills Mini-Preview (matching exact unified capsule style!) */}
                  <div
                    style={{
                      ...cardStyle,
                      padding: "12px 15px 14px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 9,
                    }}
                  >
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--text-secondary)", alignSelf: "flex-start" }}>
                      {tr(lang, "preview.live")}
                    </span>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexWrap: "wrap",
                        gap: 6,
                        opacity: (config.status_pills_enabled ?? true) ? 1 : 0.35,
                        transition: "opacity 0.2s ease",
                      }}
                    >
                      {(() => {
                        const activePills =
                          config.status_pills_items && config.status_pills_items.length > 0
                            ? config.status_pills_items
                            : ["usb", "wifi", "volume", "date", "battery", "clock", "tray", "power"];
                        const has = (id: string) => activePills.includes(id);
                        const miniCap: React.CSSProperties = {
                          height: 26,
                          padding: "0 9px",
                          borderRadius: 999,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 4,
                          fontSize: 10.8,
                          fontWeight: 700,
                          color: config.theme === "frosted-light" ? "#1C1C1E" : "#FFFFFF",
                          background:
                            config.theme === "frosted-light"
                              ? "rgba(246,248,255,0.88)"
                              : "rgba(18,26,40,0.44)",
                          border:
                            config.theme === "frosted-light"
                              ? "1px solid rgba(0,0,0,0.1)"
                              : "1px solid rgba(255,255,255,0.16)",
                          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.22)",
                        };
                        const miniIcon =
                          config.theme === "frosted-light" ? "#1C1C1E" : "#FFFFFF";
                        return (
                          <>
                            {has("usb") && (
                              <span style={{ ...miniCap, width: 28, padding: 0 }}>
                                <ExternalDriveGlyph color={miniIcon} size={14} />
                              </span>
                            )}
                            {has("wifi") && (
                              <span style={{ ...miniCap, width: 28, padding: 0 }}>
                                <WifiGlyph color={miniIcon} size={12.5} signal={100} />
                              </span>
                            )}
                            {has("volume") && (
                              <span style={{ ...miniCap, width: 28, padding: 0 }}>
                                <VolumeGlyph color={miniIcon} volume={0.7} muted={false} size={12.5} />
                              </span>
                            )}
                            {has("date") && <span style={miniCap}>Thu 31</span>}
                            {has("battery") && (
                              <span style={{ ...miniCap, color: "#30D158" }}>82%</span>
                            )}
                            {has("clock") && (
                              <span style={miniCap}>
                                {config.time_format === "24h" ? "16:29" : "4:29 PM"}
                              </span>
                            )}
                            {has("tray") && (
                              <span style={{ ...miniCap, width: 30, padding: 0 }}>
                                <MacControlCenterIcon size={12} color={miniIcon} />
                              </span>
                            )}
                            {has("power") && (
                              <span style={{ ...miniCap, width: 28, padding: 0 }}>
                                {config.power_pill_logo === "apple" ? (
                                  <AppleLogoGlyph color={miniIcon} size={12} />
                                ) : (
                                  <WindowsLogoGlyph color={miniIcon} size={11} />
                                )}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  <div style={cardStyle}>
                    <RowToggle
                      title={tr(lang, "general.statusPills")}
                      desc={tr(lang, "general.statusPillsDesc")}
                      checked={config.status_pills_enabled ?? true}
                      onChange={(v) => saveConfig({ ...config, status_pills_enabled: v })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "status.autoHide")}
                      desc={tr(lang, "status.autoHideDesc")}
                      checked={config.status_pills_auto_hide ?? true}
                      onChange={(v) => saveConfig({ ...config, status_pills_auto_hide: v })}
                    />
                    {divider}
                    <div
                      style={{
                        padding: "11px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 14,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "status.timeFormat")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "status.timeFormatDesc")}
                        </div>
                      </div>
                      <AnimatedSegmented
                        value={config.time_format === "24h" ? "24h" : "12h"}
                        turbo={Boolean(config.turbo_mode)}
                        minWidth={204}
                        options={[
                          { value: "12h", label: tr(lang, "status.12h") },
                          { value: "24h", label: tr(lang, "status.24h") },
                        ]}
                        onChange={(v) => saveConfig({ ...config, time_format: v })}
                      />
                    </div>
                    {divider}
                    <div
                      style={{
                        padding: "11px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 14,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "status.powerLogo")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "status.powerLogoDesc")}
                        </div>
                      </div>
                      <AnimatedSegmented
                        value={config.power_pill_logo === "apple" ? "apple" : "windows"}
                        turbo={Boolean(config.turbo_mode)}
                        minWidth={196}
                        options={[
                          {
                            value: "windows",
                            label: (
                              <>
                                <WindowsLogoGlyph color="currentColor" size={11.5} />
                                <span>Windows</span>
                              </>
                            ),
                          },
                          {
                            value: "apple",
                            label: (
                              <>
                                <AppleLogoGlyph color="currentColor" size={12.5} />
                                <span>Apple</span>
                              </>
                            ),
                          },
                        ]}
                        onChange={(v) => saveConfig({ ...config, power_pill_logo: v })}
                      />
                    </div>
                    {divider}
                    {/* Power Menu Style with 2 side-by-side live mini-previews (NO red ring!) */}
                    <div style={{ padding: "12px 15px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "status.powerMenuStyle")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "status.powerMenuStyleDesc")}
                        </div>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                        {/* Option 1: macOS Cards */}
                        <button
                          onClick={() => saveConfig({ ...config, power_menu_style: "cards" })}
                          style={{
                            padding: 10,
                            borderRadius: 12,
                            border:
                              config.power_menu_style !== "classic"
                                ? "2px solid var(--accent)"
                                : "1px solid var(--card-border)",
                            background: "var(--seg-bg)",
                            color: "var(--text-primary)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                            alignItems: "stretch",
                            cursor: "pointer",
                            textAlign: "left",
                          }}
                        >
                          <div
                            style={{
                              padding: 7,
                              borderRadius: 10,
                              background: "rgba(20,24,34,0.72)",
                              border: "1px solid rgba(255,255,255,0.16)",
                              display: "flex",
                              flexDirection: "column",
                              gap: 4,
                            }}
                          >
                            {[
                              { c: "#BF5AF2", lbl: tr(lang, "power.sleep"), g: <SfMoonGlyph color="#BF5AF2" size={10} /> },
                              { c: "#FF9F0A", lbl: tr(lang, "power.restart"), g: <SfRestartGlyph color="#FF9F0A" size={10} /> },
                              { c: "#FF453A", lbl: tr(lang, "power.shutdown"), g: <SfPowerGlyph color="#FF453A" size={10} /> },
                            ].map((row) => (
                              <div
                                key={row.lbl}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "3.5px 6px",
                                  borderRadius: 6,
                                  background: "rgba(255,255,255,0.08)",
                                }}
                              >
                                <span
                                  style={{
                                    width: 15,
                                    height: 15,
                                    borderRadius: 4,
                                    background: `${row.c}26`,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  {row.g}
                                </span>
                                <span style={{ fontSize: 10.2, fontWeight: 600, color: "#FFFFFF" }}>{row.lbl}</span>
                              </div>
                            ))}
                          </div>
                          <span style={{ fontSize: 11.5, fontWeight: config.power_menu_style !== "classic" ? 700 : 500, textAlign: "center" }}>
                            {tr(lang, "status.powerCards")}
                          </span>
                        </button>

                        {/* Option 2: Classic macOS Menu (NO red ring!) */}
                        <button
                          onClick={() => saveConfig({ ...config, power_menu_style: "classic" })}
                          style={{
                            padding: 10,
                            borderRadius: 12,
                            border:
                              config.power_menu_style === "classic"
                                ? "2px solid var(--accent)"
                                : "1px solid var(--card-border)",
                            background: "var(--seg-bg)",
                            color: "var(--text-primary)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                            alignItems: "stretch",
                            cursor: "pointer",
                            textAlign: "left",
                          }}
                        >
                          <div
                            style={{
                              padding: 7,
                              borderRadius: 10,
                              background: "rgba(225,232,242,0.86)",
                              border: "1px solid rgba(255,255,255,0.6)",
                              display: "flex",
                              flexDirection: "column",
                              gap: 3,
                              justifyContent: "center",
                              flex: 1,
                            }}
                          >
                            <div style={{ padding: "4px 7px", fontSize: 10.6, fontWeight: 500, color: "#1C1C1E" }}>
                              {tr(lang, "power.sleep")}
                            </div>
                            <div style={{ padding: "4px 7px", fontSize: 10.6, fontWeight: 500, color: "#1C1C1E" }}>
                              {tr(lang, "power.restart")}…
                            </div>
                            <div
                              style={{
                                padding: "4px 7px",
                                borderRadius: 5,
                                fontSize: 10.6,
                                fontWeight: 600,
                                background: "rgba(120,148,180,0.48)",
                                color: "#111827",
                              }}
                            >
                              {tr(lang, "power.shutdown")}…
                            </div>
                          </div>
                          <span style={{ fontSize: 11.5, fontWeight: config.power_menu_style === "classic" ? 700 : 500, textAlign: "center" }}>
                            {tr(lang, "status.powerClassic")}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <SectionLabel text={tr(lang, "status.customPills")} />
                  <div style={cardStyle}>
                    <div style={{ padding: "10px 15px 4px", fontSize: 11, color: "var(--text-secondary)" }}>
                      {tr(lang, "status.customPillsDesc")}
                    </div>
                    {(
                      [
                        ["usb", lang === "id" ? "USB / Flash Drive" : "USB Drive", lang === "id" ? "Muncul saat dicolok" : "Shows when plugged in"],
                        ["wifi", "Wi-Fi", lang === "id" ? "Pilih & atur Wi-Fi" : "Switch Wi-Fi networks"],
                        ["volume", "Volume", lang === "id" ? "Mixer suara aplikasi" : "App volume mixer"],
                        ["date", lang === "id" ? "Tanggal" : "Date", lang === "id" ? "Buka kalender" : "Opens Calendar"],
                        ["battery", lang === "id" ? "Baterai" : "Battery", lang === "id" ? "Sisa & status daya" : "Level & charging"],
                        ["clock", lang === "id" ? "Jam" : "Clock", lang === "id" ? "Waktu saat ini" : "Current time"],
                        ["tray", "System Tray", lang === "id" ? "Aplikasi minimize" : "Background apps"],
                        ["power", lang === "id" ? "Tombol Daya" : "Power Menu", lang === "id" ? "Sleep, Restart, Mati" : "Sleep & Restart"],
                      ] as [string, string, string][]
                    ).map(([id, lbl, desc], i, arr) => {
                      const currentPills =
                        config.status_pills_items && config.status_pills_items.length > 0
                          ? config.status_pills_items
                          : ["usb", "wifi", "volume", "date", "battery", "clock", "tray", "power"];
                      const checked = currentPills.includes(id);
                      return (
                        <React.Fragment key={id}>
                          <RowToggle
                            title={lbl}
                            desc={desc}
                            checked={checked}
                            onChange={(next) => {
                              if (!next && currentPills.length <= 1) return;
                              const updated = next
                                ? Array.from(new Set([...currentPills, id]))
                                : currentPills.filter((p) => p !== id);
                              saveConfig({ ...config, status_pills_items: updated });
                            }}
                          />
                          {i < arr.length - 1 && divider}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <SectionLabel text={tr(lang, "status.clickActions")} />
                  <div style={cardStyle}>
                    {[
                      [lang === "id" ? "Wi-Fi" : "Wi-Fi", tr(lang, "status.clickWifiTo"), "Wi-Fi Popover"],
                      [lang === "id" ? "Volume" : "Volume", tr(lang, "status.clickVolumeTo"), "Volume Mixer"],
                      [lang === "id" ? "Tanggal (Wed 30)" : "Date (Wed 30)", tr(lang, "status.clickDateTo"), "Dynamic Island"],
                      [lang === "id" ? "Baterai (%)" : "Battery (%)", tr(lang, "status.clickBatTo"), "Power & Battery"],
                      [lang === "id" ? "Jam (12h / 24h)" : "Clock (12h / 24h)", tr(lang, "status.clickClockTo"), "Date & Time"],
                      [lang === "id" ? "Ikon Toggle (Tray)" : "Toggle Icon (Tray)", tr(lang, "status.clickTrayTo"), "System Tray"],
                      [lang === "id" ? "Flash Drive / USB" : "USB Flash Drive", tr(lang, "status.clickUsbTo"), "Open / Eject"],
                      [lang === "id" ? "Tombol Daya (Windows/Apple)" : "Power Pill (Windows/Apple)", tr(lang, "status.clickPowerTo"), "Sleep / Restart"],
                    ].map(([title, desc, badge], i, arr) => (
                      <React.Fragment key={title}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, padding: "11px 15px" }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 550 }}>{title}</div>
                            <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>{desc}</div>
                          </div>
                          <span style={{ fontSize: 10.5, fontWeight: 650, padding: "3px 9px", borderRadius: 7, background: "var(--seg-bg)", border: "1px solid var(--card-border)", whiteSpace: "nowrap" }}>
                            {badge}
                          </span>
                        </div>
                        {i < arr.length - 1 && divider}
                      </React.Fragment>
                    ))}
                  </div>

                  <SectionLabel text="Quick Share" />
                  <div style={cardStyle}>
                    <div style={{ padding: "12px 15px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>Quick Share</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {qsStatus?.google_quick_share_path ? tr(lang, "qs.detected") : tr(lang, "qs.nearbyFallback")}
                          {qsStatus?.lan_ip ? ` • LAN ${qsStatus.lan_ip}` : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
                        <button onClick={() => api.pickQuickShareFile().catch(() => {})} className="glass-pill-btn" style={{ fontSize: 11.5, padding: "6px 10px" }}>
                          <Upload size={12} /> {tr(lang, "qs.pickFile")}
                        </button>
                        <button onClick={() => api.quickShareSend(config.notch.drop_shelf[0]?.path ?? null).catch(() => {})} className="glass-pill-btn active" style={{ fontSize: 11.5, padding: "6px 10px" }}>
                          <Share2 size={12} /> {tr(lang, "qs.openApp")}
                        </button>
                      </div>
                    </div>
                    {qsCopiedUrl && (
                      <div style={{ margin: "0 15px 12px", fontSize: 11, padding: "6px 10px", borderRadius: 8, background: "rgba(48,209,88,0.16)", color: "#7CFF9B", wordBreak: "break-all" }}>
                        {tr(lang, "qs.linkCopied")}: {qsCopiedUrl}
                      </div>
                    )}
                    {config.notch.drop_shelf.length > 0 &&
                      config.notch.drop_shelf.map((it) => (
                        <React.Fragment key={it.id}>
                          {divider}
                          <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 15px" }}>
                            <FolderOpen size={14} color="#0A84FF" />
                            <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.name}</div>
                            <button className="glass-pill-btn" style={{ fontSize: 11, padding: "4px 8px" }} onClick={() => api.quickShareSend(it.path).catch(() => {})}>
                              <Send size={11} /> {tr(lang, "qs.openApp")}
                            </button>
                            <button className="glass-pill-btn" style={{ fontSize: 11, padding: "4px 8px" }} onClick={() => api.quickShareLanLink(it.path).then(setQsCopiedUrl).catch(() => {})}>
                              <Link2 size={11} /> {tr(lang, "qs.wifiLink")}
                            </button>
                            <button onClick={() => api.removeShelfItem(it.id).catch(() => {})} style={{ color: "#FF6961", padding: 4 }}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </React.Fragment>
                      ))}
                  </div>

                  <SectionLabel text={tr(lang, "sec.spotlight")} />
                  <div style={cardStyle}>
                    <RowToggle
                      title="Clipboard History"
                      desc={`Shortcut: ${config.spotlight.hotkey}`}
                      checked={config.spotlight.clipboard_history_enabled}
                      onChange={(v) => saveConfig({ ...config, spotlight: { ...config.spotlight, clipboard_history_enabled: v } })}
                    />
                    {divider}
                    <div style={{ padding: "10px 15px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>Indexed {installed.length} apps</span>
                      <button onClick={() => api.rescanInstalledApps().then(setInstalled).catch(() => {})} className="glass-pill-btn" style={{ fontSize: 11 }}>
                        <RefreshCw size={11} /> Re-index
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* --- TAB 5: SAFETY & CRASH --- */}
              {tab === "safety" && (
                <>
                  <div style={cardStyle}>
                    <RowToggle
                      title={tr(lang, "crash.enable")}
                      desc={tr(lang, "crash.enableDesc")}
                      checked={config.crash_reporting?.enabled ?? true}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          crash_reporting: {
                            enabled: v,
                            github_repo: config.crash_reporting?.github_repo || "pockysman/yangitu",
                            github_issue_number: config.crash_reporting?.github_issue_number || 1,
                            github_token: config.crash_reporting?.github_token || "",
                          },
                        })
                      }
                    />
                    {divider}
                    <div style={{ padding: "10px 15px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
                      <span style={{ color: "var(--text-secondary)" }}>
                        {crashStatus?.pending_count ?? 0} pending • {crashStatus?.sent_count ?? 0} sent
                      </span>
                      <div style={{ display: "flex", gap: 7 }}>
                        <button onClick={() => api.openCrashLogsFolder().catch(() => {})} className="glass-pill-btn" style={{ fontSize: 11 }}>
                          {tr(lang, "crash.openLogs")}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* --- TAB 6: ABOUT --- */}
              {tab === "about" && (
                <div
                  style={{
                    ...cardStyle,
                    padding: 24,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    textAlign: "center",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      width: 62,
                      height: 62,
                      borderRadius: 16,
                      background: "linear-gradient(180deg, #38BDF8 0%, #0A84FF 55%, #0744A8 100%)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "11px 9px 9px",
                      boxShadow: "0 10px 24px rgba(10,132,255,0.34)",
                      border: "1px solid rgba(255,255,255,0.5)",
                    }}
                  >
                    <div style={{ width: 22, height: 6, borderRadius: 99, background: "#000" }} />
                    <div style={{ width: 40, height: 10, borderRadius: 4, background: "rgba(255,255,255,0.72)" }} />
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>Yangitu</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                    Yangini • v{about?.yangitu_version ?? "1.2.0"}
                  </div>
                  {updateInfo?.has_update && (
                    <div
                      style={{
                        width: "100%",
                        marginTop: 8,
                        padding: "10px 14px",
                        borderRadius: 11,
                        background: "rgba(10, 132, 255, 0.18)",
                        border: "1px solid rgba(10, 132, 255, 0.55)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        textAlign: "left",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                          {tr(lang, "update.available")} • v{updateInfo.latest_version}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                          {tr(lang, "update.desc")}
                        </div>
                      </div>
                      <button
                        className="glass-pill-btn active"
                        style={{ fontSize: 11.5, padding: "6px 12px", flexShrink: 0 }}
                        onClick={() =>
                          api
                            .openUpdateUrl(updateInfo.download_url || updateInfo.release_url)
                            .catch(() => {})
                        }
                      >
                        {tr(lang, "update.upgrade")}
                      </button>
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      marginTop: 6,
                    }}
                  >
                    <button
                      className="glass-pill-btn"
                      style={{ fontSize: 11.5, padding: "5px 12px" }}
                      disabled={checkingUpdate}
                      onClick={() => {
                        setCheckingUpdate(true);
                        api
                          .checkForUpdates()
                          .then((info) => setUpdateInfo(info))
                          .catch(() => {})
                          .finally(() => setCheckingUpdate(false));
                      }}
                    >
                      <RefreshCw size={12} />{" "}
                      {checkingUpdate ? tr(lang, "update.checking") : tr(lang, "update.check")}
                    </button>
                    {updateInfo?.checked && !updateInfo.has_update && (
                      <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                        {updateInfo.error
                          ? updateInfo.error
                          : `${tr(lang, "update.upToDate")} • v${about?.yangitu_version ?? "1.2.0"}`}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      width: "100%",
                      marginTop: 10,
                      borderRadius: 11,
                      background: "var(--seg-bg)",
                      border: "1px solid var(--card-border)",
                      overflow: "hidden",
                      fontSize: 12,
                    }}
                  >
                    {[
                      ["Device", about?.hostname ?? "—"],
                      ["Processor", `${about?.cpu_brand ?? "—"} (${about?.cpu_cores ?? 0} cores)`],
                      ["Memory", `${(about?.total_ram_gb ?? 0).toFixed(1)} GB`],
                      ["Windows", about?.os_version ?? "Windows 11"],
                      ["Engine", "Rust + Low-RAM Tauri 2 + Win32/WinRT"],
                    ].map(([k, v], idx, arr) => (
                      <React.Fragment key={k}>
                        <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 14px" }}>
                          <span style={{ color: "var(--text-secondary)" }}>{k}</span>
                          <span style={{ fontWeight: 600 }}>{v}</span>
                        </div>
                        {idx < arr.length - 1 && (
                          <div style={{ height: 1, background: "var(--separator)", margin: "0 14px" }} />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      </GlassSurface>
    </div>
  );
};
