import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChevronDown,
  FolderOpen,
  Link2,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  api,
  onSettingsCloseRequested,
  onSettingsTab,
  onUpdateAvailable,
} from "../api";
import { AppIcon } from "../components/AppIcon";
import { GlassSurface } from "../components/GlassSurface";
import {
  MacAboutInfoIcon,
  MacControlCenterIcon,
  MacDesktopDockIcon,
  MacDynamicIslandIcon,
  MacGamingIcon,
  MacNotificationsIcon,
  MacPrivacyShieldIcon,
  MacSettingsGearIcon,
  MacSidebarSquircle,
} from "../components/MacSettingsIcons";
import { TahoeColorPicker } from "../components/TahoeColorPicker";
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
import { SystemMonitorGlyph } from "./SystemMonitorPopoverWindow";
import {
  applyThemeVars,
  useYangituConfig,
  useStateTick,
  useWindowContext,
} from "../hooks/useYangitu";
import { tr } from "../i18n";
import type {
  AboutPcInfo,
  CrashLogStatus,
  GamingStatus,
  InstalledApp,
  MonitorMetrics,
  QuickShareStatus,
  ThemeId,
  UpdateInfo,
  YangituConfig,
} from "../types";

type TabId =
  | "home"
  | "dynamic-island"
  | "dock"
  | "status"
  | "notifications"
  | "gaming"
  | "safety"
  | "about";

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
    id: "notifications",
    labelKey: "tab.notifications",
    gradient: "linear-gradient(180deg, #FF453A 0%, #D70015 100%)",
    icon: <MacNotificationsIcon size={14} />,
    headerIcon: <MacNotificationsIcon size={17} color="currentColor" />,
  },
  {
    id: "gaming",
    labelKey: "tab.gaming",
    gradient: "linear-gradient(180deg, #34C759 0%, #248A3D 100%)",
    icon: <MacGamingIcon size={16} />,
    headerIcon: <MacGamingIcon size={19} color="currentColor" />,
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
    case "gaming":
    case "game":
      return "gaming";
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
  const {
    config: savedConfig,
    saveConfig: persistConfig,
    loaded: configLoaded,
  } = useYangituConfig(dominantRgb);

  // Local draft buffer: every edit requires explicit Save confirmation & warns on unsaved close!
  const [config, setDraft] = useState<YangituConfig>(savedConfig);
  const [hasInitializedDraft, setHasInitializedDraft] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [showQuitModal, setShowQuitModal] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newGameExe, setNewGameExe] = useState("");
  const [monitorInfo, setMonitorInfo] = useState<MonitorMetrics | null>(null);
  const [gamingStatus, setGamingStatus] = useState<GamingStatus | null>(null);
  const [islandPrevMode, setIslandPrevMode] = useState<"clock" | "lyrics" | "note" | "chat">("clock");
  const [islandPrevApp, setIslandPrevApp] = useState<"whatsapp" | "discord" | "telegram" | "line">("whatsapp");
  const [dockPrevHover, setDockPrevHover] = useState<string | null>(null);
  const [showMiniSysMon, setShowMiniSysMon] = useState(false);
  const [expandedNotifApps, setExpandedNotifApps] = useState<Record<string, boolean>>({});
  const [dragPill, setDragPill] = useState<{
    id: string;
    fromSide: "single" | "left" | "right";
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    dragging: boolean;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    side: "single" | "left" | "right";
    index: number;
  } | null>(null);
  const statusPreviewWrapRef = useRef<HTMLDivElement>(null);
  const statusSingleZoneRef = useRef<HTMLDivElement>(null);
  const statusLeftZoneRef = useRef<HTMLDivElement>(null);
  const statusRightZoneRef = useRef<HTMLDivElement>(null);
  const dragPillRef = useRef(dragPill);
  dragPillRef.current = dragPill;
  const dropTargetRef = useRef(dropTarget);
  dropTargetRef.current = dropTarget;
  const configRef = useRef(config);
  configRef.current = config;
  const lang = config.language || "en";

  const isDirty =
    hasInitializedDraft &&
    JSON.stringify(config) !== JSON.stringify(savedConfig);
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  // Sync draft when savedConfig loads or updates externally while clean
  useEffect(() => {
    if (!configLoaded) return;
    if (!hasInitializedDraft || !isDirtyRef.current) {
      setDraft(savedConfig);
      setHasInitializedDraft(true);
    }
  }, [savedConfig, configLoaded]);

  // Live-preview theme changes inside Settings while editing draft
  useEffect(() => {
    if (hasInitializedDraft) {
      applyThemeVars(config, dominantRgb);
    }
  }, [config, hasInitializedDraft, dominantRgb?.[0], dominantRgb?.[1], dominantRgb?.[2]]);

  const saveConfig = (next: YangituConfig) => {
    setDraft(next);
  };

  const commitDraft = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const discardDraft = () => {
    setDraft(savedConfig);
    applyThemeVars(savedConfig, dominantRgb);
  };

  // Interactive pointer drag-to-reorder & Left/Right split-move for Status & Share preview
  useEffect(() => {
    if (!dragPill) return;
    const isSplit = Boolean(configRef.current.status_pills_split);

    const calcInsertionIndex = (
      zoneEl: HTMLDivElement | null,
      clientX: number,
      draggedId: string
    ): number => {
      if (!zoneEl) return 0;
      const pills = Array.from(
        zoneEl.querySelectorAll<HTMLElement>("[data-preview-pill]")
      ).filter((el) => el.dataset.previewPill !== draggedId);
      let idx = 0;
      for (const el of pills) {
        const r = el.getBoundingClientRect();
        if (clientX > r.left + r.width / 2) idx += 1;
      }
      return idx;
    };

    const onMove = (ev: PointerEvent) => {
      const cur = dragPillRef.current;
      if (!cur) return;
      const dx = ev.clientX - cur.startX;
      const dy = ev.clientY - cur.startY;
      const dragging = cur.dragging || Math.hypot(dx, dy) >= 5;
      setDragPill({ ...cur, curX: ev.clientX, curY: ev.clientY, dragging });
      if (!dragging) return;

      if (isSplit) {
        const wrapRect = statusPreviewWrapRef.current?.getBoundingClientRect();
        const leftRect = statusLeftZoneRef.current?.getBoundingClientRect();
        const rightRect = statusRightZoneRef.current?.getBoundingClientRect();
        let targetSide: "left" | "right" = cur.fromSide === "left" ? "left" : "right";
        if (leftRect && ev.clientX >= leftRect.left - 16 && ev.clientX <= leftRect.right + 16) {
          targetSide = "left";
        } else if (rightRect && ev.clientX >= rightRect.left - 16 && ev.clientX <= rightRect.right + 16) {
          targetSide = "right";
        } else if (wrapRect) {
          targetSide = ev.clientX < wrapRect.left + wrapRect.width / 2 ? "left" : "right";
        }
        const zoneEl = targetSide === "left" ? statusLeftZoneRef.current : statusRightZoneRef.current;
        const idx = calcInsertionIndex(zoneEl, ev.clientX, cur.id);
        setDropTarget({ side: targetSide, index: idx });
      } else {
        const idx = calcInsertionIndex(statusSingleZoneRef.current, ev.clientX, cur.id);
        setDropTarget({ side: "single", index: idx });
      }
    };

    const onUp = () => {
      const cur = dragPillRef.current;
      const target = dropTargetRef.current;
      if (cur) {
        if (!cur.dragging) {
          if (cur.id === "system") {
            setShowMiniSysMon((s) => !s);
          }
        } else if (target) {
          const cfg = configRef.current;
          if (cfg.status_pills_split && (target.side === "left" || target.side === "right")) {
            const leftList = [...(cfg.status_pills_left_items ?? ["date", "clock"])].filter((x) => x !== cur.id);
            const rightList = [...(cfg.status_pills_right_items ?? ["usb", "system", "wifi", "volume", "battery", "tray", "power"])].filter((x) => x !== cur.id);
            if (target.side === "left") {
              leftList.splice(Math.max(0, Math.min(target.index, leftList.length)), 0, cur.id);
            } else {
              rightList.splice(Math.max(0, Math.min(target.index, rightList.length)), 0, cur.id);
            }
            setDraft({
              ...cfg,
              status_pills_left_items: leftList,
              status_pills_right_items: rightList,
            });
          } else if (!cfg.status_pills_split) {
            const base =
              cfg.status_pills_items && cfg.status_pills_items.length > 0
                ? [...cfg.status_pills_items]
                : ["usb", "system", "wifi", "volume", "date", "battery", "clock", "tray", "power"];
            const filtered = base.filter((x) => x !== cur.id);
            filtered.splice(Math.max(0, Math.min(target.index, filtered.length)), 0, cur.id);
            setDraft({
              ...cfg,
              status_pills_items: filtered,
            });
          }
        }
      }
      setDragPill(null);
      setDropTarget(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragPill?.id, dragPill?.fromSide]);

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

  const forceClose = () => {
    if (closing) return;
    setShowUnsavedModal(false);
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("settings").catch(() => {});
    }, 155);
  };

  const smoothClose = () => {
    if (closing) return;
    if (isDirtyRef.current) {
      setShowUnsavedModal(true);
      return;
    }
    forceClose();
  };

  useEffect(() => {
    api.getAboutInfo().then(setAbout).catch(() => {});
    api.getUpdateStatus().then(setUpdateInfo).catch(() => {});
    api.getInstalledApps().then(setInstalled).catch(() => {});
    api.getQuickShareStatus().then(setQsStatus).catch(() => {});
    api.getMonitorMetrics().then(setMonitorInfo).catch(() => {});
    api.getGamingStatus().then(setGamingStatus).catch(() => {});
    refreshCrashStatus();
    const unlistenP = onSettingsTab((t) => setTab(mapLegacyTab(t)));
    const unlistenUpd = onUpdateAvailable((info) => setUpdateInfo(info));
    const unlistenCloseReq = onSettingsCloseRequested(() => {
      if (isDirtyRef.current) {
        setShowUnsavedModal(true);
      } else {
        forceClose();
      }
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isDirtyRef.current) {
          setShowUnsavedModal(true);
        }
      }
    };
    const onFocus = () => {
      setClosing(false);
      refreshCrashStatus();
      api.getMonitorMetrics().then(setMonitorInfo).catch(() => {});
      api.getGamingStatus().then(setGamingStatus).catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("keydown", onKeyDown);
      unlistenP.then((u) => u());
      unlistenUpd.then((u) => u());
      unlistenCloseReq.then((u) => u());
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
              <button
                onClick={() => setShowQuitModal(true)}
                className="glass-pill-btn"
                style={{
                  justifyContent: "center",
                  fontSize: 11.5,
                  borderRadius: 9,
                  padding: "6px 10px",
                  color: "#FF6961",
                  borderColor: "rgba(255,69,58,0.28)",
                  background: "rgba(255,69,58,0.1)",
                }}
              >
                {tr(lang, "btn.quitYangitu")}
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

            {/* Pinned Interactive Previews (stay visible while scrolling Dock & Status tabs) */}
            {(tab === "dock" || tab === "status") && (
              <div
                style={{
                  flexShrink: 0,
                  padding: "10px 22px 10px",
                  borderBottom: "1px solid var(--separator)",
                  background: "rgba(0,0,0,0.06)",
                }}
              >
                {tab === "dock" && (
                  <div
                    style={{
                      ...cardStyle,
                      padding: "10px 14px 11px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--text-secondary)" }}>
                        {tr(lang, "preview.live")}
                      </span>
                      <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                        {lang === "id" ? "Arahkan kursor ke ikon" : "Hover icons to test"}
                      </span>
                    </div>
                    <div
                      style={{
                        position: "relative",
                        paddingTop: 40,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "flex-end",
                          gap: dockSizePreset === "Small" ? 7 : dockSizePreset === "Medium" ? 9 : 11,
                          padding: dockSizePreset === "Small" ? "7px 12px 5px" : dockSizePreset === "Medium" ? "8px 14px 6px" : "9px 16px 6px",
                          borderRadius: 16,
                          background: "rgba(255,255,255,0.1)",
                          border: "1px solid rgba(255,255,255,0.22)",
                          transition: "all 0.24s cubic-bezier(0.22, 1, 0.36, 1)",
                        }}
                        onMouseLeave={() => setDockPrevHover(null)}
                      >
                        {[
                          { name: "Finder", path: "C:\\Windows\\explorer.exe", active: true },
                          { name: "Launchpad", path: "spotlight:apps", active: false },
                          { name: "Terminal", path: "C:\\Windows\\System32\\cmd.exe", active: true },
                          { name: "Settings", path: "builtin:settings", active: false },
                        ].map((item) => {
                          const basePrev = dockSizePreset === "Small" ? 26 : dockSizePreset === "Medium" ? 32 : 38;
                          const isHot = dockPrevHover === item.name;
                          const prevSize = isHot ? Math.round(basePrev * Math.min(1.38, config.dock.magnification || 1.35)) : basePrev;
                          const dotColor = config.dock.indicator_color || "#FFFFFF";
                          return (
                            <div
                              key={item.name}
                              onMouseEnter={() => setDockPrevHover(item.name)}
                              style={{
                                position: "relative",
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 3,
                                cursor: "pointer",
                              }}
                            >
                              {isHot && item.active && (config.dock.show_window_preview ?? true) ? (
                                <div
                                  style={{
                                    position: "absolute",
                                    bottom: prevSize + 12,
                                    width: 82,
                                    padding: "4px 5px",
                                    borderRadius: 8,
                                    background: "rgba(18,22,32,0.92)",
                                    border: "1px solid rgba(255,255,255,0.22)",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 3,
                                    pointerEvents: "none",
                                  }}
                                >
                                  <span style={{ fontSize: 8.5, fontWeight: 600, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                    {item.name}
                                  </span>
                                  <div style={{ height: 22, borderRadius: 4, background: "linear-gradient(135deg, rgba(10,132,255,0.45), rgba(48,209,88,0.28))" }} />
                                </div>
                              ) : isHot && (config.dock.show_app_labels ?? true) ? (
                                <div
                                  style={{
                                    position: "absolute",
                                    bottom: prevSize + 10,
                                    padding: "2px 8px",
                                    borderRadius: 7,
                                    background: "rgba(18,22,32,0.92)",
                                    border: "1px solid rgba(255,255,255,0.22)",
                                    fontSize: 9.5,
                                    fontWeight: 600,
                                    color: "#FFFFFF",
                                    whiteSpace: "nowrap",
                                    pointerEvents: "none",
                                  }}
                                >
                                  {item.name}
                                </div>
                              ) : null}
                              <AppIcon
                                name={item.name}
                                path={item.path}
                                finderIconStyle={config.dock.finder_icon_style}
                                iconStyle={config.icon_style}
                                iconStyleTone={config.icon_style_tone}
                                iconTintColor={
                                  !config.icon_tint_color || config.icon_tint_color === "auto"
                                    ? dominantHex
                                    : config.icon_tint_color
                                }
                                size={prevSize}
                              />
                              <span
                                style={{
                                  width: 4,
                                  height: 4,
                                  borderRadius: 99,
                                  background: item.active ? dotColor : "transparent",
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {tab === "status" && (() => {
                  const isSplit = Boolean(config.status_pills_split);
                  const activePills =
                    config.status_pills_items && config.status_pills_items.length > 0
                      ? config.status_pills_items
                      : ["usb", "system", "wifi", "volume", "date", "battery", "clock", "tray", "power"];
                  const leftPills = config.status_pills_left_items ?? ["date", "clock"];
                  const rightPills = config.status_pills_right_items ?? ["usb", "system", "wifi", "volume", "battery", "tray", "power"];
                  const miniIcon = config.theme === "frosted-light" ? "#1C1C1E" : "#FFFFFF";
                  const capStyle = (extra?: React.CSSProperties): React.CSSProperties => ({
                    height: 26,
                    padding: "0 9px",
                    borderRadius: 999,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    fontSize: 10.8,
                    fontWeight: 700,
                    color: miniIcon,
                    background: config.theme === "frosted-light" ? "rgba(246,248,255,0.88)" : "rgba(18,26,40,0.44)",
                    border: config.theme === "frosted-light" ? "1px solid rgba(0,0,0,0.1)" : "1px solid rgba(255,255,255,0.16)",
                    cursor: dragPill?.dragging ? "grabbing" : "grab",
                    userSelect: "none",
                    touchAction: "none",
                    transition: "opacity 0.14s ease, transform 0.14s ease",
                    ...extra,
                  });
                  const pillContent = (id: string) => {
                    switch (id) {
                      case "usb":
                        return <ExternalDriveGlyph color={miniIcon} size={14} />;
                      case "system":
                        return <SystemMonitorGlyph color={miniIcon} size={13.5} />;
                      case "wifi":
                        return <WifiGlyph color={miniIcon} size={12.5} signal={100} />;
                      case "volume":
                        return <VolumeGlyph color={miniIcon} volume={0.7} muted={false} size={12.5} />;
                      case "date":
                        return "Thu 31";
                      case "battery":
                        return <span style={{ color: "#30D158" }}>82%</span>;
                      case "clock":
                        return config.time_format === "24h" ? "16:29" : "4:29 PM";
                      case "tray":
                        return <MacControlCenterIcon size={12} color={miniIcon} />;
                      case "power":
                        return config.power_pill_logo === "apple" ? <AppleLogoGlyph color={miniIcon} size={12} /> : <WindowsLogoGlyph color={miniIcon} size={11} />;
                      default:
                        return id;
                    }
                  };
                  const pillWidthStyle = (id: string): React.CSSProperties =>
                    id === "usb" || id === "system" || id === "wifi" || id === "volume" || id === "power"
                      ? { width: 28, padding: 0 }
                      : id === "tray"
                        ? { width: 30, padding: 0 }
                        : {};

                  const renderZonePills = (list: string[], side: "single" | "left" | "right") => {
                    const filteredForSlot = dragPill?.dragging
                      ? list.filter((x) => x !== dragPill.id)
                      : list;
                    const showIndicatorAt = (slotIdx: number) =>
                      dragPill?.dragging &&
                      dropTarget?.side === side &&
                      dropTarget?.index === slotIdx;
                    const dropBar = (keyStr: string) => (
                      <span
                        key={keyStr}
                        style={{
                          width: 2.5,
                          height: 22,
                          borderRadius: 99,
                          background: "var(--accent)",
                          flexShrink: 0,
                        }}
                      />
                    );
                    const nodes: React.ReactNode[] = [];
                    list.forEach((id) => {
                      const isDragged = dragPill?.dragging && dragPill.id === id;
                      const slotBefore = isDragged ? -1 : filteredForSlot.indexOf(id);
                      if (slotBefore >= 0 && showIndicatorAt(slotBefore)) {
                        nodes.push(dropBar(`drop-${side}-${slotBefore}`));
                      }
                      nodes.push(
                        <span
                          key={`${side}-${id}`}
                          data-preview-pill={id}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDragPill({
                              id,
                              fromSide: side,
                              startX: e.clientX,
                              startY: e.clientY,
                              curX: e.clientX,
                              curY: e.clientY,
                              dragging: false,
                            });
                          }}
                          title={id === "system" ? "System Monitor (click or drag)" : lang === "id" ? "Geser untuk mengubah posisi" : "Drag to reorder"}
                          style={capStyle({
                            ...pillWidthStyle(id),
                            opacity: isDragged ? 0.35 : 1,
                            transform: isDragged ? "scale(0.92)" : "scale(1)",
                          })}
                        >
                          {pillContent(id)}
                        </span>
                      );
                    });
                    if (showIndicatorAt(filteredForSlot.length)) {
                      nodes.push(dropBar(`drop-${side}-end`));
                    }
                    return nodes;
                  };

                  return (
                    <div
                      style={{
                        ...cardStyle,
                        padding: "11px 14px 12px",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--text-secondary)" }}>
                          {tr(lang, "preview.live")}
                        </span>
                        <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                          {isSplit
                            ? lang === "id"
                              ? "Geser pil untuk urutkan atau pindah Kiri/Kanan"
                              : "Drag pills to reorder or move Left/Right"
                            : lang === "id"
                              ? "Geser pil untuk mengubah urutan"
                              : "Drag pills to reorder"}
                        </span>
                      </div>
                      <div
                        ref={statusPreviewWrapRef}
                        style={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: isSplit
                            ? "space-between"
                            : (config.status_pills_position || "top-right").endsWith("left")
                              ? "flex-start"
                              : "flex-end",
                          flexWrap: "wrap",
                          gap: 8,
                          opacity: (config.status_pills_enabled ?? true) ? 1 : 0.35,
                          transition: "opacity 0.2s ease",
                        }}
                      >
                        {isSplit ? (
                          <>
                            <div
                              ref={statusLeftZoneRef}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 5,
                                flexWrap: "wrap",
                                minWidth: 76,
                                minHeight: 34,
                                padding: "3px 6px",
                                borderRadius: 12,
                                border:
                                  dragPill?.dragging && dropTarget?.side === "left"
                                    ? "1px dashed var(--accent)"
                                    : dragPill?.dragging
                                      ? "1px dashed rgba(255,255,255,0.2)"
                                      : "1px dashed transparent",
                                background:
                                  dragPill?.dragging && dropTarget?.side === "left"
                                    ? "rgba(10,132,255,0.12)"
                                    : "transparent",
                                transition: "border-color 0.14s ease, background 0.14s ease",
                              }}
                            >
                              {leftPills.length === 0 && (
                                <span style={{ fontSize: 9.5, fontWeight: 600, color: "var(--text-muted)", padding: "0 6px" }}>
                                  {lang === "id" ? "Kiri" : "Left"}
                                </span>
                              )}
                              {renderZonePills(leftPills, "left")}
                            </div>
                            <div
                              ref={statusRightZoneRef}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 5,
                                flexWrap: "wrap",
                                justifyContent: "flex-end",
                                minWidth: 76,
                                minHeight: 34,
                                padding: "3px 6px",
                                borderRadius: 12,
                                border:
                                  dragPill?.dragging && dropTarget?.side === "right"
                                    ? "1px dashed var(--accent)"
                                    : dragPill?.dragging
                                      ? "1px dashed rgba(255,255,255,0.2)"
                                      : "1px dashed transparent",
                                background:
                                  dragPill?.dragging && dropTarget?.side === "right"
                                    ? "rgba(10,132,255,0.12)"
                                    : "transparent",
                                transition: "border-color 0.14s ease, background 0.14s ease",
                              }}
                            >
                              {rightPills.length === 0 && (
                                <span style={{ fontSize: 9.5, fontWeight: 600, color: "var(--text-muted)", padding: "0 6px" }}>
                                  {lang === "id" ? "Kanan" : "Right"}
                                </span>
                              )}
                              {renderZonePills(rightPills, "right")}
                            </div>
                          </>
                        ) : (
                          <div
                            ref={statusSingleZoneRef}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 5,
                              flexWrap: "wrap",
                              minHeight: 34,
                            }}
                          >
                            {renderZonePills(activePills, "single")}
                          </div>
                        )}
                      </div>
                      {showMiniSysMon && (
                        <div
                          style={{
                            width: "100%",
                            maxWidth: 280,
                            padding: "8px 10px",
                            borderRadius: 12,
                            background: "var(--seg-bg)",
                            border: "1px solid var(--card-border)",
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "6px 12px",
                            fontSize: 10,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {[
                            ["CPU", tick?.telemetry.cpu_percent ?? 0, "#0A84FF"],
                            ["RAM", tick?.telemetry.mem_percent ?? 0, "#30D158"],
                            ["GPU", tick?.telemetry.gpu_percent ?? 0, "#BF5AF2"],
                            ["Disk", tick?.telemetry.disk_percent ?? 0, "#FF9F0A"],
                          ].map(([lbl, pct, col]) => (
                            <div key={String(lbl)} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ fontWeight: 600 }}>{lbl}</span>
                                <span>{Math.round(Number(pct))}%</span>
                              </div>
                              <div style={{ height: 4, borderRadius: 99, background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
                                <div style={{ width: `${Math.min(100, Math.max(0, Number(pct)))}%`, height: "100%", background: String(col) }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {dragPill?.dragging && (
                        <div
                          style={{
                            position: "fixed",
                            left: dragPill.curX,
                            top: dragPill.curY,
                            transform: "translate(-50%, -50%) scale(1.06)",
                            pointerEvents: "none",
                            zIndex: 999,
                            ...capStyle({
                              ...pillWidthStyle(dragPill.id),
                              boxShadow: "0 8px 22px rgba(0,0,0,0.42)",
                              borderColor: "var(--accent)",
                              cursor: "grabbing",
                            }),
                          }}
                        >
                          {pillContent(dragPill.id)}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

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

                  <SectionLabel text={tr(lang, "sec.display")} />
                  <div style={cardStyle}>
                    <RowToggle
                      title={tr(lang, "display.autoScale")}
                      desc={(() => {
                        const m = tick?.monitor ?? monitorInfo;
                        if (!m) return tr(lang, "display.autoScaleDesc");
                        return `${tr(lang, "display.detected")}: ${m.physical_w}×${m.physical_h} (${m.tier}) • ${Math.round(m.scale_factor * 100)}% DPI • ${m.auto_ui_scale.toFixed(2)}×`;
                      })()}
                      checked={config.auto_scale_monitor ?? true}
                      onChange={(v) => saveConfig({ ...config, auto_scale_monitor: v })}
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

                  {/* macOS 26 Tahoe Icon & Widget Style (#1) */}
                  <SectionLabel text={tr(lang, "iconStyle.title")} />
                  <div style={{ ...cardStyle, padding: "12px 15px", display: "flex", flexDirection: "column", gap: 11 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      {(
                        [
                          ["default", tr(lang, "iconStyle.default")],
                          ["dark", tr(lang, "iconStyle.dark")],
                          ["clear", tr(lang, "iconStyle.clear")],
                          ["tinted", tr(lang, "iconStyle.tinted")],
                        ] as [string, string][]
                      ).map(([sid, slabel]) => {
                        const active = (config.icon_style || "default") === sid;
                        const resolvedTint =
                          !config.icon_tint_color || config.icon_tint_color === "auto"
                            ? dominantHex
                            : config.icon_tint_color;
                        return (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => saveConfig({ ...config, icon_style: sid })}
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 6,
                              padding: "8px 4px",
                              borderRadius: 12,
                              background: active ? "var(--seg-active)" : "var(--seg-bg)",
                              border: active ? "2px solid var(--accent)" : "1px solid var(--card-border)",
                              cursor: "pointer",
                            }}
                          >
                            <AppIcon
                              name="Finder"
                              path="C:\Windows\explorer.exe"
                              finderIconStyle={config.dock.finder_icon_style}
                              iconStyle={sid}
                              iconStyleTone={config.icon_style_tone}
                              iconTintColor={resolvedTint}
                              size={34}
                            />
                            <span style={{ fontSize: 10.5, fontWeight: active ? 700 : 500 }}>{slabel}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 14 }}>
                      {(
                        [
                          ["light", tr(lang, "iconStyle.light")],
                          ["dark", tr(lang, "iconStyle.dark")],
                          ["auto", tr(lang, "iconStyle.auto")],
                        ] as [string, string][]
                      ).map(([tid, tlabel]) => {
                        const sel = (config.icon_style_tone || "auto") === tid;
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => saveConfig({ ...config, icon_style_tone: tid })}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: 11.5,
                              fontWeight: sel ? 600 : 500,
                              color: sel ? "var(--text-primary)" : "var(--text-secondary)",
                              cursor: "pointer",
                            }}
                          >
                            <span
                              style={{
                                width: 14,
                                height: 14,
                                borderRadius: 99,
                                border: sel ? "4.5px solid #0A84FF" : "1.5px solid var(--card-border)",
                                background: sel ? "#FFFFFF" : "rgba(255,255,255,0.12)",
                                display: "inline-block",
                              }}
                            />
                            {tlabel}
                          </button>
                        );
                      })}
                    </div>
                    {divider}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 550 }}>{tr(lang, "iconStyle.colorLabel")}</span>
                      <TahoeColorPicker
                        value={config.icon_tint_color || "auto"}
                        themeColor={dominantHex}
                        allowAuto
                        lang={lang}
                        onChange={(hex) => saveConfig({ ...config, icon_tint_color: hex })}
                      />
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
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "di.hoverSensitivity")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "di.hoverSensitivityDesc")} •{" "}
                          {(config.notch.hover_sensitivity || "medium") === "low"
                            ? lang === "id"
                              ? "Tepi atas 5px"
                              : "Top edge 5px"
                            : (config.notch.hover_sensitivity || "medium") === "high"
                              ? lang === "id"
                                ? "Area luas 32px"
                                : "Wide zone 32px"
                              : lang === "id"
                                ? "Seimbang 15px"
                                : "Balanced 15px"}
                        </div>
                      </div>
                      <AnimatedSegmented
                        value={
                          config.notch.hover_sensitivity === "low" || config.notch.hover_sensitivity === "high"
                            ? config.notch.hover_sensitivity
                            : "medium"
                        }
                        turbo={Boolean(config.turbo_mode)}
                        minWidth={210}
                        options={[
                          { value: "low", label: tr(lang, "di.sensLow") },
                          { value: "medium", label: tr(lang, "di.sensMedium") },
                          { value: "high", label: tr(lang, "di.sensHigh") },
                        ]}
                        onChange={(v) =>
                          saveConfig({
                            ...config,
                            notch: { ...config.notch, hover_sensitivity: v },
                          })
                        }
                      />
                    </div>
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
                        gap: 8,
                      }}
                    >
                      <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--text-secondary)" }}>
                          {tr(lang, "preview.live")}
                        </span>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {(
                            [
                              ["clock", lang === "id" ? "Jam" : "Clock"],
                              ["lyrics", lang === "id" ? "Lirik" : "Lyrics"],
                              ["note", lang === "id" ? "Catatan" : "Note"],
                              ["chat", "Chat"],
                            ] as ["clock" | "lyrics" | "note" | "chat", string][]
                          ).map(([m, label]) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setIslandPrevMode(m)}
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 999,
                                background: islandPrevMode === m ? "var(--accent)" : "var(--seg-bg)",
                                color: islandPrevMode === m ? "#FFFFFF" : "var(--text-secondary)",
                                border: "1px solid var(--card-border)",
                                cursor: "pointer",
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {islandPrevMode === "clock" && (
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
                      )}

                      {islandPrevMode === "lyrics" && (
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                            height: Math.max(32, Math.round((config.notch.lyric_font_size ?? 12) * 2.05 + 8)),
                            padding: "0 16px",
                            borderRadius: 999,
                            background: "#000000",
                            border: "1px solid rgba(255,255,255,0.14)",
                          }}
                        >
                          <span
                            style={{
                              fontSize: config.notch.lyric_font_size ?? 12,
                              fontWeight: 600,
                              color: config.notch.lyric_highlight_color || "#67E8F9",
                            }}
                          >
                            {lang === "id" ? "♪ Hati-hati di jalan" : "♪ Dancing in the"}
                          </span>
                          <span
                            style={{
                              fontSize: config.notch.lyric_font_size ?? 12,
                              fontWeight: 500,
                              color: "rgba(255,255,255,0.52)",
                            }}
                          >
                            {lang === "id" ? "ya..." : "moonlight..."}
                          </span>
                        </div>
                      )}

                      {islandPrevMode === "note" && (
                        <div
                          style={{
                            width: 248,
                            padding: "9px 12px",
                            borderRadius: 14,
                            background: "rgba(255, 214, 10, 0.2)",
                            border: "1px solid rgba(255, 214, 10, 0.45)",
                            color: "#FFF8CC",
                            fontSize: 11.5,
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, opacity: 0.78 }}>
                            <span>Sticky Note</span>
                            <span style={{ display: "inline-flex", gap: 3 }}>
                              {["#FFD60A", "#30D158", "#64D2FF", "#FF375F", "#BF5AF2"].map((c) => (
                                <span key={c} style={{ width: 7, height: 7, borderRadius: 99, background: c }} />
                              ))}
                            </span>
                          </div>
                          <div>{lang === "id" ? "Beli kopi & cek jadwal rapat jam 3" : "Grab coffee & review 3 PM notes"}</div>
                        </div>
                      )}

                      {islandPrevMode === "chat" && (() => {
                        const meta = {
                          whatsapp: { name: "WhatsApp", color: "#25D366", sender: "Budi", msg: "Otw sekarang!" },
                          discord: { name: "Discord", color: "#5865F2", sender: "Alex", msg: "Join voice?" },
                          telegram: { name: "Telegram", color: "#26A5E4", sender: "Siti", msg: "File sent ✓" },
                          line: { name: "LINE", color: "#06C755", sender: "Dina", msg: "Sampai ketemu!" },
                        }[islandPrevApp];
                        return (
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                            <div
                              style={{
                                width: 266,
                                height: 48,
                                padding: "0 12px",
                                borderRadius: 999,
                                background: "#000000",
                                border: "1px solid rgba(255,255,255,0.14)",
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                              }}
                            >
                              <div
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 99,
                                  background: meta.color,
                                  color: "#FFFFFF",
                                  fontWeight: 700,
                                  fontSize: 12,
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                {meta.sender[0]}
                              </div>
                              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                                <span style={{ fontSize: 9.5, fontWeight: 700, color: meta.color }}>{meta.name} · now</span>
                                <span style={{ fontSize: 11.5, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  <strong>{meta.sender}</strong> <span style={{ opacity: 0.78 }}>{meta.msg}</span>
                                </span>
                              </div>
                            </div>
                            <div style={{ display: "flex", gap: 4 }}>
                              {(["whatsapp", "discord", "telegram", "line"] as const).map((appId) => (
                                <button
                                  key={appId}
                                  type="button"
                                  onClick={() => setIslandPrevApp(appId)}
                                  style={{
                                    fontSize: 9.5,
                                    fontWeight: 600,
                                    padding: "1.5px 7px",
                                    borderRadius: 999,
                                    background: islandPrevApp === appId ? "rgba(255,255,255,0.2)" : "var(--seg-bg)",
                                    color: islandPrevApp === appId ? "#FFFFFF" : "var(--text-secondary)",
                                    cursor: "pointer",
                                  }}
                                >
                                  {appId === "whatsapp" ? "WA" : appId === "discord" ? "Discord" : appId === "telegram" ? "TG" : "LINE"}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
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
                    <RowToggle
                      title={tr(lang, "di.autoSync")}
                      desc={tr(lang, "di.autoSyncDesc")}
                      checked={config.notch.lyrics_auto_sync ?? true}
                      onChange={(v) =>
                        saveConfig({ ...config, notch: { ...config.notch, lyrics_auto_sync: v } })
                      }
                    />
                    {divider}
                    <div
                      style={{
                        padding: "11px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 14,
                        opacity: config.notch.lyric_color_match_artwork ? 0.5 : 1,
                        transition: "opacity 0.16s ease",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "di.lyricColor")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "di.lyricColorDesc")}
                        </div>
                      </div>
                      <TahoeColorPicker
                        value={config.notch.lyric_highlight_color || "#67E8F9"}
                        themeColor={dominantHex}
                        lang={lang}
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

                  <div style={cardStyle}>
                    <div
                      style={{
                        padding: "12px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{tr(lang, "tab.notifications")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {lang === "id"
                            ? "Atur durasi, antrean & aplikasi chat (WhatsApp, Discord, Telegram, LINE)"
                            : "Configure duration, queue & chat apps (WhatsApp, Discord, Telegram, LINE)"}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="glass-pill-btn active"
                        onClick={() => setTab("notifications")}
                        style={{ fontSize: 11.5, padding: "5px 12px", flexShrink: 0 }}
                      >
                        {lang === "id" ? "Buka →" : "Manage →"}
                      </button>
                    </div>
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
                        ["notes", lang === "id" ? "Catatan (Sticky Notes)" : "Notes (Sticky Notes)"],
                      ] as [string, string][]
                    ).map(([id, lbl], i, arr) => {
                      const currentTabs =
                        config.notch.enabled_tabs && config.notch.enabled_tabs.length > 0
                          ? config.notch.enabled_tabs
                          : ["media", "focus", "calendar"];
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
                        <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "dock.indicatorColor")}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                          {tr(lang, "dock.indicatorColorDesc")}
                        </div>
                      </div>
                      <TahoeColorPicker
                        value={config.dock.indicator_color || "#FFFFFF"}
                        themeColor={dominantHex}
                        lang={lang}
                        onChange={(hex) =>
                          saveConfig({ ...config, dock: { ...config.dock, indicator_color: hex } })
                        }
                      />
                    </div>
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
                      title={tr(lang, "dock.showLabels")}
                      desc={tr(lang, "dock.showLabelsDesc")}
                      checked={config.dock.show_app_labels ?? true}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, show_app_labels: v } })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "dock.showPreview")}
                      desc={tr(lang, "dock.showPreviewDesc")}
                      checked={config.dock.show_window_preview ?? true}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, show_window_preview: v } })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "general.hideTaskbar")}
                      desc={tr(lang, "general.hideTaskbarDesc")}
                      checked={config.dock.hide_windows_taskbar}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, hide_windows_taskbar: v } })}
                    />
                    {divider}
                    <RowToggle
                      title={tr(lang, "dock.winAutoHide")}
                      desc={tr(lang, "dock.winAutoHideDesc")}
                      checked={config.dock.auto_hide_windows_taskbar ?? true}
                      onChange={(v) => saveConfig({ ...config, dock: { ...config.dock, auto_hide_windows_taskbar: v } })}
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
                    {/* 4-Corner Position & Split Mode (#6, #8) */}
                    <div style={{ padding: "11px 15px", display: "flex", flexDirection: "column", gap: 9 }}>
                      <div style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "status.position")}</div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7, opacity: config.status_pills_split ? 0.5 : 1 }}>
                        {(
                          [
                            ["top-left", tr(lang, "status.posTopLeft")],
                            ["top-right", tr(lang, "status.posTopRight")],
                            ["bottom-left", tr(lang, "status.posBottomLeft")],
                            ["bottom-right", tr(lang, "status.posBottomRight")],
                          ] as [string, string][]
                        ).map(([posId, posLbl]) => {
                          const active = (config.status_pills_position || "top-right") === posId;
                          return (
                            <button
                              key={posId}
                              type="button"
                              disabled={Boolean(config.status_pills_split)}
                              onClick={() => saveConfig({ ...config, status_pills_position: posId })}
                              style={{
                                padding: "7px 10px",
                                borderRadius: 9,
                                fontSize: 11.5,
                                fontWeight: active ? 700 : 500,
                                background: active ? "var(--seg-active)" : "var(--seg-bg)",
                                border: active ? "1.5px solid var(--accent)" : "1px solid var(--card-border)",
                                color: "var(--text-primary)",
                                cursor: config.status_pills_split ? "not-allowed" : "pointer",
                              }}
                            >
                              {posLbl}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {divider}
                    <RowToggle
                      title={tr(lang, "status.splitMode")}
                      desc={tr(lang, "status.splitModeDesc")}
                      checked={Boolean(config.status_pills_split)}
                      onChange={(v) => saveConfig({ ...config, status_pills_split: v })}
                    />
                    {config.status_pills_split && (
                      <>
                        {divider}
                        <div style={{ padding: "11px 15px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                          <span style={{ fontSize: 13, fontWeight: 550 }}>{tr(lang, "status.splitEdge")}</span>
                          <AnimatedSegmented
                            value={config.status_pills_split_edge === "bottom" ? "bottom" : "top"}
                            turbo={Boolean(config.turbo_mode)}
                            minWidth={170}
                            options={[
                              { value: "top", label: tr(lang, "status.edgeTop") },
                              { value: "bottom", label: tr(lang, "status.edgeBottom") },
                            ]}
                            onChange={(edge) =>
                              saveConfig({ ...config, status_pills_split_edge: edge })
                            }
                          />
                        </div>
                      </>
                    )}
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
                    <div style={{ padding: "10px 15px 6px", fontSize: 11, color: "var(--text-secondary)" }}>
                      {config.status_pills_split
                        ? lang === "id"
                          ? "Atur posisi Kiri / Kanan dan urutan setiap pil"
                          : "Choose Left / Right side and reorder each pill"
                        : lang === "id"
                          ? "Gunakan panah ↑ / ↓ untuk mengubah urutan pil"
                          : "Use ↑ / ↓ arrows to reorder pills"}
                    </div>
                    {(() => {
                      const PILL_META: Record<string, [string, string]> = {
                        usb: [lang === "id" ? "USB / Flash Drive" : "USB Drive", lang === "id" ? "Muncul saat dicolok" : "Shows when plugged in"],
                        system: [lang === "id" ? "Monitor Sistem" : "System Monitor", "CPU, RAM, GPU & Disk"],
                        wifi: ["Wi-Fi", lang === "id" ? "Pilih & atur Wi-Fi" : "Switch Wi-Fi networks"],
                        volume: ["Volume", lang === "id" ? "Mixer suara aplikasi" : "App volume mixer"],
                        date: [lang === "id" ? "Tanggal" : "Date", lang === "id" ? "Buka kalender" : "Opens Calendar"],
                        battery: [lang === "id" ? "Baterai" : "Battery", lang === "id" ? "Sisa & status daya" : "Level & charging"],
                        clock: [lang === "id" ? "Jam" : "Clock", lang === "id" ? "Waktu saat ini" : "Current time"],
                        tray: ["System Tray", lang === "id" ? "Aplikasi minimize" : "Background apps"],
                        power: [lang === "id" ? "Tombol Daya" : "Power Menu", lang === "id" ? "Sleep, Restart, Mati" : "Sleep & Restart"],
                      };
                      const ALL_IDS = Object.keys(PILL_META);
                      const isSplit = Boolean(config.status_pills_split);
                      const activeList =
                        config.status_pills_items && config.status_pills_items.length > 0
                          ? config.status_pills_items
                          : ALL_IDS;
                      const orderedIds = [
                        ...activeList.filter((x) => x in PILL_META),
                        ...ALL_IDS.filter((x) => !activeList.includes(x)),
                      ];
                      const leftList = config.status_pills_left_items ?? ["date", "clock"];
                      const rightList = config.status_pills_right_items ?? [
                        "usb",
                        "system",
                        "wifi",
                        "volume",
                        "battery",
                        "tray",
                        "power",
                      ];

                      const moveItem = (id: string, dir: -1 | 1) => {
                        if (isSplit) {
                          const inLeft = leftList.includes(id);
                          const src = [...(inLeft ? leftList : rightList)];
                          const i = src.indexOf(id);
                          const j = i + dir;
                          if (i < 0 || j < 0 || j >= src.length) return;
                          [src[i], src[j]] = [src[j], src[i]];
                          saveConfig({
                            ...config,
                            status_pills_left_items: inLeft ? src : leftList,
                            status_pills_right_items: inLeft ? rightList : src,
                          });
                        } else {
                          const base = [...orderedIds];
                          const i = base.indexOf(id);
                          const j = i + dir;
                          if (i < 0 || j < 0 || j >= base.length) return;
                          [base[i], base[j]] = [base[j], base[i]];
                          saveConfig({
                            ...config,
                            status_pills_items: base.filter((x) => activeList.includes(x)),
                          });
                        }
                      };

                      const setSide = (id: string, target: "left" | "right") => {
                        const nl = leftList.filter((x) => x !== id);
                        const nr = rightList.filter((x) => x !== id);
                        if (target === "left") nl.push(id);
                        else nr.push(id);
                        saveConfig({
                          ...config,
                          status_pills_left_items: nl,
                          status_pills_right_items: nr,
                        });
                      };

                      const displayRows = isSplit
                        ? [
                            ...leftList.filter((x) => x in PILL_META),
                            ...rightList.filter((x) => x in PILL_META),
                            ...ALL_IDS.filter((x) => !leftList.includes(x) && !rightList.includes(x)),
                          ]
                        : orderedIds;

                      return displayRows.map((id, idx, arr) => {
                        const [lbl, desc] = PILL_META[id];
                        const isLeft = leftList.includes(id);
                        const checked = isSplit
                          ? leftList.includes(id) || rightList.includes(id)
                          : activeList.includes(id);
                        return (
                          <React.Fragment key={id}>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                padding: "9px 15px",
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: 12.8, fontWeight: 550 }}>{lbl}</div>
                                <div style={{ fontSize: 10.5, color: "var(--text-secondary)" }}>{desc}</div>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                                {isSplit && checked && (
                                  <div style={{ display: "flex", borderRadius: 7, overflow: "hidden", border: "1px solid var(--card-border)" }}>
                                    <button
                                      type="button"
                                      onClick={() => setSide(id, "left")}
                                      style={{
                                        fontSize: 9.5,
                                        fontWeight: 700,
                                        padding: "3px 7px",
                                        background: isLeft ? "var(--accent)" : "var(--seg-bg)",
                                        color: isLeft ? "#FFFFFF" : "var(--text-secondary)",
                                        cursor: "pointer",
                                      }}
                                    >
                                      L
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSide(id, "right")}
                                      style={{
                                        fontSize: 9.5,
                                        fontWeight: 700,
                                        padding: "3px 7px",
                                        background: !isLeft ? "var(--accent)" : "var(--seg-bg)",
                                        color: !isLeft ? "#FFFFFF" : "var(--text-secondary)",
                                        cursor: "pointer",
                                      }}
                                    >
                                      R
                                    </button>
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => moveItem(id, -1)}
                                  title="Move left / up"
                                  style={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 6,
                                    background: "var(--seg-bg)",
                                    border: "1px solid var(--card-border)",
                                    color: "var(--text-primary)",
                                    fontSize: 11,
                                    cursor: "pointer",
                                  }}
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveItem(id, 1)}
                                  title="Move right / down"
                                  style={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 6,
                                    background: "var(--seg-bg)",
                                    border: "1px solid var(--card-border)",
                                    color: "var(--text-primary)",
                                    fontSize: 11,
                                    cursor: "pointer",
                                  }}
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  className={`mac-toggle ${checked ? "on" : ""}`}
                                  onClick={() => {
                                    if (isSplit) {
                                      if (checked) {
                                        saveConfig({
                                          ...config,
                                          status_pills_left_items: leftList.filter((x) => x !== id),
                                          status_pills_right_items: rightList.filter((x) => x !== id),
                                        });
                                      } else {
                                        saveConfig({
                                          ...config,
                                          status_pills_right_items: [...rightList, id],
                                        });
                                      }
                                    } else {
                                      if (checked && activeList.length <= 1) return;
                                      const updated = checked
                                        ? activeList.filter((p) => p !== id)
                                        : [...activeList, id];
                                      saveConfig({ ...config, status_pills_items: updated });
                                    }
                                  }}
                                >
                                  <span className="mac-toggle-knob" />
                                </button>
                              </div>
                            </div>
                            {idx < arr.length - 1 && divider}
                          </React.Fragment>
                        );
                      });
                    })()}
                  </div>

                  <SectionLabel text={tr(lang, "status.clickActions")} />
                  <div style={cardStyle}>
                    {[
                      [lang === "id" ? "Monitor Sistem" : "System Monitor", lang === "id" ? "Lihat CPU, RAM, GPU & Disk" : "View CPU, RAM, GPU & Disk", "Task Manager"],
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

              {/* --- TAB: NOTIFICATIONS (DEDICATED #9, #12) --- */}
              {tab === "notifications" && (() => {
                const nCfg = config.notifications ?? {
                  default_duration_secs: 3.0,
                  system_duration_secs: 3.5,
                  queue_instead_of_replace: true,
                  whatsapp: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
                  discord: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
                  telegram: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
                  line: { enabled: true, duration_secs: 3.0, suppress_native_banner: true },
                  calls: { enabled: true, duration_secs: 15.0, suppress_native_banner: true },
                };
                const patchNotif = (next: Partial<typeof nCfg>) =>
                  saveConfig({ ...config, notifications: { ...nCfg, ...next } });
                const appRows: Array<{
                  key: "whatsapp" | "discord" | "telegram" | "line" | "calls";
                  name: string;
                  color: string;
                }> = [
                  { key: "whatsapp", name: "WhatsApp", color: "#25D366" },
                  { key: "discord", name: "Discord", color: "#5865F2" },
                  { key: "telegram", name: "Telegram", color: "#26A5E4" },
                  { key: "line", name: "LINE", color: "#06C755" },
                  { key: "calls", name: lang === "id" ? "Panggilan Masuk" : "Incoming Calls", color: "#34C759" },
                ];
                return (
                  <>
                    <SectionLabel text={lang === "id" ? "ANTREAN & DURASI" : "QUEUE & DURATION"} />
                    <div style={cardStyle}>
                      <RowToggle
                        title={lang === "id" ? "Antrekan Notifikasi (Jangan Timpa)" : "Queue Alerts (Never Overwrite)"}
                        desc={
                          lang === "id"
                            ? "Notifikasi Power Saver & chat tidak hilang saat mengatur kecerahan/volume"
                            : "Important alerts wait in line instead of being replaced"
                        }
                        checked={nCfg.queue_instead_of_replace}
                        onChange={(v) => patchNotif({ queue_instead_of_replace: v })}
                      />
                      {divider}
                      <PillSliderRow
                        title={lang === "id" ? "Durasi Default Chat" : "Default Chat Duration"}
                        valueLabel={
                          nCfg.default_duration_secs === 0
                            ? "Manual"
                            : `${nCfg.default_duration_secs.toFixed(1)}s`
                        }
                        min={0}
                        max={15}
                        step={0.5}
                        value={nCfg.default_duration_secs}
                        onChange={(v) => patchNotif({ default_duration_secs: Math.round(v * 2) / 2 })}
                      />
                      {divider}
                      <PillSliderRow
                        title={lang === "id" ? "Durasi Notifikasi Sistem & Baterai" : "System & Battery Duration"}
                        valueLabel={
                          nCfg.system_duration_secs === 0
                            ? "Manual"
                            : `${nCfg.system_duration_secs.toFixed(1)}s`
                        }
                        min={0}
                        max={15}
                        step={0.5}
                        value={nCfg.system_duration_secs}
                        onChange={(v) => patchNotif({ system_duration_secs: Math.round(v * 2) / 2 })}
                      />
                    </div>

                    <SectionLabel text={lang === "id" ? "PENGATURAN PER APLIKASI" : "PER-APP CHAT ALERTS"} />
                    <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                      {appRows.map(({ key, name, color }) => {
                        const rule = nCfg[key];
                        const isExpanded = Boolean(expandedNotifApps[key]);
                        const patchRule = (p: Partial<typeof rule>) =>
                          patchNotif({ [key]: { ...rule, ...p } });
                        const toggleExpand = () =>
                          setExpandedNotifApps((prev) => ({ ...prev, [key]: !prev[key] }));
                        return (
                          <div key={key} style={cardStyle}>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                padding: "10px 15px",
                              }}
                            >
                              <button
                                type="button"
                                onClick={toggleExpand}
                                style={{
                                  flex: 1,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 9,
                                  background: "transparent",
                                  border: "none",
                                  padding: 0,
                                  color: "inherit",
                                  cursor: "pointer",
                                  textAlign: "left",
                                  minWidth: 0,
                                }}
                              >
                                <span
                                  style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: 99,
                                    background: color,
                                    flexShrink: 0,
                                  }}
                                />
                                <span style={{ fontSize: 13, fontWeight: 650 }}>{name}</span>
                              </button>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                                <span
                                  onClick={toggleExpand}
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 600,
                                    padding: "2px 7px",
                                    borderRadius: 6,
                                    background: "var(--seg-bg)",
                                    border: "1px solid var(--card-border)",
                                    color: "var(--text-secondary)",
                                    fontVariantNumeric: "tabular-nums",
                                    cursor: "pointer",
                                  }}
                                >
                                  {rule.duration_secs === 0
                                    ? "Manual"
                                    : `${rule.duration_secs.toFixed(1)}s`}
                                </span>
                                <button
                                  type="button"
                                  onClick={toggleExpand}
                                  aria-label={isExpanded ? "Collapse" : "Expand"}
                                  style={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 6,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    background: "var(--seg-bg)",
                                    border: "1px solid var(--card-border)",
                                    color: "var(--text-secondary)",
                                    cursor: "pointer",
                                  }}
                                >
                                  <ChevronDown
                                    size={13}
                                    style={{
                                      transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
                                      transition: "transform 0.18s ease",
                                    }}
                                  />
                                </button>
                                <button
                                  type="button"
                                  className={`mac-toggle ${rule.enabled ? "on" : ""}`}
                                  onClick={() => patchRule({ enabled: !rule.enabled })}
                                >
                                  <span className="mac-toggle-knob" />
                                </button>
                              </div>
                            </div>
                            {rule.enabled && isExpanded && (
                              <>
                                {divider}
                                <PillSliderRow
                                  title={lang === "id" ? "Tahan Selama (0 = tutup manual)" : "Auto-Dismiss (0 = manual close)"}
                                  valueLabel={
                                    rule.duration_secs === 0
                                      ? "Manual"
                                      : `${rule.duration_secs.toFixed(1)}s`
                                  }
                                  min={0}
                                  max={15}
                                  step={0.5}
                                  value={rule.duration_secs}
                                  onChange={(v) => patchRule({ duration_secs: Math.round(v * 2) / 2 })}
                                />
                                {key !== "calls" && (
                                  <>
                                    {divider}
                                    <RowToggle
                                      title={lang === "id" ? "Sembunyikan Banner Bawaan Windows" : "Hide Native Windows Banner"}
                                      checked={rule.suppress_native_banner}
                                      onChange={(v) => patchRule({ suppress_native_banner: v })}
                                    />
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <SectionLabel text={tr(lang, "sec.alerts")} />
                    <div style={cardStyle}>
                      <RowToggle
                        title={tr(lang, "sound.showHud")}
                        desc={tr(lang, "sound.showHudDesc")}
                        checked={config.notch.show_sound_hud ?? true}
                        onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, show_sound_hud: v } })}
                      />
                      {divider}
                      <RowToggle
                        title={tr(lang, "display.showHud")}
                        desc={tr(lang, "display.showHudDesc")}
                        checked={config.notch.show_brightness_hud ?? true}
                        onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, show_brightness_hud: v } })}
                      />
                      {divider}
                      <RowToggle
                        title={tr(lang, "di.batteryHud")}
                        desc={tr(lang, "di.batteryHudDesc")}
                        checked={config.notch.show_battery_hud ?? true}
                        onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, show_battery_hud: v } })}
                      />
                      {divider}
                      <RowToggle
                        title={tr(lang, "di.lowBatteryHud")}
                        desc={tr(lang, "di.lowBatteryHudDesc")}
                        checked={config.notch.show_low_battery_hud ?? true}
                        onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, show_low_battery_hud: v } })}
                      />
                      {divider}
                      <RowToggle
                        title={tr(lang, "di.screenshotHud")}
                        desc={tr(lang, "di.screenshotHudDesc")}
                        checked={config.notch.show_screenshot_hud ?? true}
                        onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, show_screenshot_hud: v } })}
                      />
                      {divider}
                      <RowToggle
                        title={tr(lang, "di.hideNativeOsd")}
                        desc={tr(lang, "di.hideNativeOsdDesc")}
                        checked={config.notch.hide_native_osd ?? true}
                        onChange={(v) => saveConfig({ ...config, notch: { ...config.notch, hide_native_osd: v } })}
                      />
                    </div>
                  </>
                );
              })()}

              {/* --- TAB: GAMING MODE --- */}
              {tab === "gaming" && (() => {
                const gCfg = config.gaming ?? {
                  enabled: false,
                  show_media_and_lyrics: true,
                  show_notifications: true,
                  custom_games: [],
                };
                const liveActive = !!(tick?.gaming_active ?? gamingStatus?.active) && gCfg.enabled;
                const liveGame = tick?.active_game_name ?? gamingStatus?.game_name;
                const addCustomGame = () => {
                  const cleaned = newGameExe.trim();
                  if (!cleaned) return;
                  const normalized = cleaned.toLowerCase().endsWith(".exe") ? cleaned : `${cleaned}.exe`;
                  if (gCfg.custom_games.some((x) => x.toLowerCase() === normalized.toLowerCase())) {
                    setNewGameExe("");
                    return;
                  }
                  saveConfig({
                    ...config,
                    gaming: {
                      ...gCfg,
                      custom_games: [...gCfg.custom_games, normalized],
                    },
                  });
                  setNewGameExe("");
                };
                return (
                  <>
                    {/* Live Status Card */}
                    <div
                      style={{
                        ...cardStyle,
                        padding: "13px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        borderColor: liveActive ? "rgba(48, 209, 88, 0.55)" : undefined,
                        background: liveActive ? "rgba(48, 209, 88, 0.14)" : cardStyle.background,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 99,
                            background: !gCfg.enabled
                              ? "rgba(142,142,147,0.7)"
                              : liveActive
                                ? "#30D158"
                                : "#FFD60A",
                          }}
                        />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700 }}>
                            {!gCfg.enabled
                              ? tr(lang, "gaming.statusOff")
                              : liveActive
                                ? `${tr(lang, "gaming.statusActive")}${liveGame ? ` • ${liveGame}` : ""}`
                                : tr(lang, "gaming.statusIdle")}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                            {tr(lang, "gaming.enableDesc")}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={cardStyle}>
                      <RowToggle
                        title={tr(lang, "gaming.enable")}
                        desc={tr(lang, "gaming.enableDesc")}
                        checked={gCfg.enabled}
                        onChange={(v) => saveConfig({ ...config, gaming: { ...gCfg, enabled: v } })}
                      />
                      {divider}
                      <RowToggle
                        title={tr(lang, "gaming.mediaLyrics")}
                        desc={tr(lang, "gaming.mediaLyricsDesc")}
                        checked={gCfg.show_media_and_lyrics}
                        onChange={(v) => saveConfig({ ...config, gaming: { ...gCfg, show_media_and_lyrics: v } })}
                      />
                      {divider}
                      <RowToggle
                        title={tr(lang, "gaming.notifs")}
                        desc={tr(lang, "gaming.notifsDesc")}
                        checked={gCfg.show_notifications}
                        onChange={(v) => saveConfig({ ...config, gaming: { ...gCfg, show_notifications: v } })}
                      />
                    </div>

                    <SectionLabel text={tr(lang, "gaming.customTitle")} />
                    <div style={cardStyle}>
                      <div style={{ padding: "11px 15px", display: "flex", gap: 8, alignItems: "center" }}>
                        <input
                          value={newGameExe}
                          onChange={(e) => setNewGameExe(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") addCustomGame();
                          }}
                          placeholder={tr(lang, "gaming.customPlaceholder")}
                          style={{
                            flex: 1,
                            padding: "6px 10px",
                            borderRadius: 8,
                            background: "var(--seg-bg)",
                            border: "1px solid var(--card-border)",
                            fontSize: 12,
                            color: "var(--text-primary)",
                          }}
                        />
                        <button
                          onClick={addCustomGame}
                          className="glass-pill-btn active"
                          style={{ fontSize: 11.5, padding: "6px 12px", flexShrink: 0 }}
                        >
                          <Plus size={12} /> {tr(lang, "gaming.add")}
                        </button>
                      </div>
                      {gCfg.custom_games.length === 0 ? (
                        <div style={{ padding: "0 15px 12px", fontSize: 11, color: "var(--text-secondary)" }}>
                          {tr(lang, "gaming.customEmpty")}
                        </div>
                      ) : (
                        gCfg.custom_games.map((exe) => (
                          <React.Fragment key={exe}>
                            {divider}
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 15px" }}>
                              <span style={{ fontSize: 12.5, fontWeight: 500 }}>{exe}</span>
                              <button
                                onClick={() =>
                                  saveConfig({
                                    ...config,
                                    gaming: {
                                      ...gCfg,
                                      custom_games: gCfg.custom_games.filter((x) => x !== exe),
                                    },
                                  })
                                }
                                style={{ color: "#FF6961", padding: 4 }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </React.Fragment>
                        ))
                      )}
                    </div>
                  </>
                );
              })()}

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
                    Yangini • v{about?.yangitu_version ?? "1.3.0"}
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
                          : `${tr(lang, "update.upToDate")} • v${about?.yangitu_version ?? "1.3.0"}`}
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
                      [
                        "Display",
                        (() => {
                          const m = tick?.monitor ?? monitorInfo;
                          return m
                            ? `${m.physical_w}×${m.physical_h} (${m.tier}) • ${Math.round(m.scale_factor * 100)}% DPI`
                            : "—";
                        })(),
                      ],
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

            {/* Sticky Save / Discard Confirmation Bar */}
            {(isDirty || savedToast) && (
              <div
                className="anim-pop-in"
                style={{
                  flexShrink: 0,
                  padding: "10px 20px",
                  borderTop: "1px solid var(--separator)",
                  background: isLiquidGlass ? "rgba(10, 14, 24, 0.56)" : "var(--glass-bg-elevated)",
                  backdropFilter: "blur(20px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <span style={{ fontSize: 12.2, fontWeight: 600, color: savedToast && !isDirty ? "#30D158" : "var(--text-primary)" }}>
                  {isDirty ? tr(lang, "settings.unsaved") : `✓ ${tr(lang, "settings.saved")}`}
                </span>
                {isDirty && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button
                      className="glass-pill-btn"
                      style={{ fontSize: 11.8, padding: "6px 13px" }}
                      onClick={discardDraft}
                    >
                      {tr(lang, "settings.discard")}
                    </button>
                    <button
                      className="glass-pill-btn active"
                      style={{
                        fontSize: 11.8,
                        padding: "6px 15px",
                        background: "#0A84FF",
                        borderColor: "rgba(255,255,255,0.34)",
                        color: "#FFFFFF",
                        fontWeight: 700,
                      }}
                      disabled={saving}
                      onClick={commitDraft}
                    >
                      {tr(lang, "settings.saveChanges")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Unsaved Changes Warning Modal */}
        {showUnsavedModal && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(0,0,0,0.48)",
              backdropFilter: "blur(8px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 80,
              borderRadius: 22,
            }}
          >
            <div
              className="anim-pop-in"
              style={{
                width: 368,
                padding: "20px 22px 18px",
                borderRadius: 18,
                background: "rgba(24, 28, 38, 0.96)",
                border: "1px solid rgba(255,255,255,0.22)",
                boxShadow: "0 24px 60px rgba(0,0,0,0.56)",
                color: "#FFFFFF",
                display: "flex",
                flexDirection: "column",
                gap: 10,
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 15.5, fontWeight: 700 }}>
                {tr(lang, "settings.unsavedTitle")}
              </div>
              <div style={{ fontSize: 12.2, color: "rgba(255,255,255,0.74)", lineHeight: 1.45 }}>
                {tr(lang, "settings.unsavedDesc")}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 6 }}>
                <button
                  className="glass-pill-btn active"
                  style={{
                    justifyContent: "center",
                    padding: "8px 14px",
                    fontSize: 12.5,
                    fontWeight: 700,
                    background: "#0A84FF",
                    color: "#FFFFFF",
                    borderColor: "rgba(255,255,255,0.3)",
                  }}
                  onClick={async () => {
                    await persistConfig(config);
                    forceClose();
                  }}
                >
                  {tr(lang, "settings.saveClose")}
                </button>
                <button
                  className="glass-pill-btn"
                  style={{
                    justifyContent: "center",
                    padding: "8px 14px",
                    fontSize: 12.5,
                    color: "#FF6961",
                  }}
                  onClick={() => {
                    discardDraft();
                    forceClose();
                  }}
                >
                  {tr(lang, "settings.discardClose")}
                </button>
                <button
                  className="glass-pill-btn"
                  style={{
                    justifyContent: "center",
                    padding: "7px 14px",
                    fontSize: 12.2,
                  }}
                  onClick={() => setShowUnsavedModal(false)}
                >
                  {tr(lang, "settings.cancel")}
                </button>
              </div>
            </div>
          </div>
        )}
        {showQuitModal && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 100,
              background: "rgba(0, 0, 0, 0.56)",
              backdropFilter: "blur(8px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
            }}
          >
            <div
              className="anim-pop-in"
              style={{
                width: 368,
                padding: "20px 22px 18px",
                borderRadius: 18,
                background: "rgba(24, 28, 38, 0.96)",
                border: "1px solid rgba(255,255,255,0.22)",
                boxShadow: "0 24px 60px rgba(0,0,0,0.56)",
                color: "#FFFFFF",
                display: "flex",
                flexDirection: "column",
                gap: 10,
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 15.5, fontWeight: 700 }}>
                {tr(lang, "quit.title")}
              </div>
              <div style={{ fontSize: 12.2, color: "rgba(255,255,255,0.74)", lineHeight: 1.45 }}>
                {tr(lang, "quit.desc")}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 6 }}>
                <button
                  className="glass-pill-btn active"
                  style={{
                    justifyContent: "center",
                    padding: "8px 14px",
                    fontSize: 12.5,
                    fontWeight: 700,
                    background: "#FF453A",
                    color: "#FFFFFF",
                    borderColor: "rgba(255,255,255,0.28)",
                  }}
                  onClick={() => {
                    api.quitYangitu().catch(() => {});
                  }}
                >
                  {tr(lang, "quit.confirm")}
                </button>
                <button
                  className="glass-pill-btn"
                  style={{
                    justifyContent: "center",
                    padding: "7px 14px",
                    fontSize: 12.2,
                  }}
                  onClick={() => setShowQuitModal(false)}
                >
                  {tr(lang, "settings.cancel")}
                </button>
              </div>
            </div>
          </div>
        )}
      </GlassSurface>
    </div>
  );
};
