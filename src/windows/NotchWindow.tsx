import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  Battery,
  BatteryCharging,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FastForward,
  File,
  FolderOpen,
  Link2,
  Pause,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Rewind,
  Send,
  Share2,
  Star,
  StickyNote,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  api,
  onGCalUpdated,
  onHudEvent,
  onLyricsUpdated,
  onNotchOpenTab,
  onNotchProximity,
  onNotchForceCollapse,
  onNotifHistoryUpdated,
  onScreenshotNotif,
  onSocialNotif,
  onStatusPillsVisible,
  onUpdateAvailable,
} from "../api";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";
import type {
  AppointmentItem,
  HudEvent,
  LyricsPayload,
  NotifHistoryItem,
  QuickShareStatus,
  ScreenshotEvent,
  SocialNotifEvent,
  StickyNoteItem,
  UpdateInfo,
} from "../types";

type NotchTab = "media" | "notifs" | "focus" | "quick-share" | "calendar" | "notes";
type FocusProfile = "dnd" | "work" | "study";

const ALL_TABS: NotchTab[] = ["media", "notifs", "focus", "quick-share", "calendar", "notes"];

let cachedMeasureCanvas: HTMLCanvasElement | null = null;
function measureLyricTextWidth(text: string, fontSize: number): number {
  if (!text) return 0;
  try {
    if (!cachedMeasureCanvas) {
      cachedMeasureCanvas = document.createElement("canvas");
    }
    const ctx = cachedMeasureCanvas.getContext("2d");
    if (ctx) {
      ctx.font = `600 ${fontSize}px "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
      return ctx.measureText(text).width;
    }
  } catch {
    // Fallback below if canvas unavailable
  }
  return text.length * (fontSize * 0.62);
}

const STICKY_COLORS: Record<string, { bg: string; border: string; dot: string; text: string }> = {
  yellow: { bg: "rgba(255, 214, 10, 0.22)", border: "rgba(255, 214, 10, 0.45)", dot: "#FFD60A", text: "#FFF8CC" },
  green: { bg: "rgba(48, 209, 88, 0.2)", border: "rgba(48, 209, 88, 0.42)", dot: "#30D158", text: "#DCFCE7" },
  blue: { bg: "rgba(100, 210, 255, 0.2)", border: "rgba(100, 210, 255, 0.42)", dot: "#64D2FF", text: "#E0F2FE" },
  pink: { bg: "rgba(255, 55, 95, 0.22)", border: "rgba(255, 55, 95, 0.42)", dot: "#FF375F", text: "#FFE4EC" },
  purple: { bg: "rgba(191, 90, 242, 0.22)", border: "rgba(191, 90, 242, 0.44)", dot: "#BF5AF2", text: "#F3E8FF" },
};

function socialAppMeta(app: string): { bg: string; grad: string; label: string; accent: string } {
  switch (app) {
    case "discord":
      return { bg: "#5865F2", grad: "linear-gradient(135deg, #5865F2 0%, #3C45A5 100%)", label: "Discord", accent: "#8E9BFF" };
    case "telegram":
      return { bg: "#26A5E4", grad: "linear-gradient(135deg, #26A5E4 0%, #1B7FB2 100%)", label: "Telegram", accent: "#5EC8FF" };
    case "line":
      return { bg: "#06C755", grad: "linear-gradient(135deg, #06C755 0%, #049B42 100%)", label: "LINE", accent: "#4ADE80" };
    default:
      return { bg: "#25D366", grad: "linear-gradient(135deg, #25D366 0%, #128C7E 100%)", label: "WhatsApp", accent: "#34C759" };
  }
}

function formatRelTime(tsMs: number, now: number, lang: string): string {
  const diff = Math.max(0, Math.floor((now - tsMs) / 1000));
  if (diff < 60) return lang === "id" ? "baru" : "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

/** Crisp SF-Symbols-style solid crescent moon with ZERO outer glow/spill */
const AppleMoonIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 15,
  color = "#BF5AF2",
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ display: "block", flexShrink: 0 }}
  >
    <path
      d="M20.354 15.354A9 9 0 0 1 8.646 3.646 9.003 9.003 0 0 0 12 21a9.003 9.003 0 0 0 8.354-5.646Z"
      fill={color}
    />
  </svg>
);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(secs: number): string {
  if (!isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShortDate(iso: string, lang: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(lang === "id" ? "id-ID" : "en-US", {
    day: "numeric",
    month: "short",
  });
}

function formatIdleClock(now: Date, format24h: boolean): string {
  const mins = String(now.getMinutes()).padStart(2, "0");
  if (format24h) {
    return `${String(now.getHours()).padStart(2, "0")}:${mins}`;
  }
  const h = now.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${mins} ${ampm}`;
}

/** Solid green lightning bolt matching macOS Dynamic Island Charging pill */
const ChargingBoltGlyph: React.FC<{ color?: string; size?: number }> = ({
  color = "#30D158",
  size = 15,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", flexShrink: 0 }}>
    <path d="M13.5 2L4.8 13.4h6.1l-.8 8.6 9.1-11.8h-6.2l.5-8.2Z" fill={color} />
  </svg>
);

/** Crisp horizontal battery glyph matching Dynamic Island Charging pill */
const ChargingBatteryGlyph: React.FC<{ pct: number; color?: string }> = ({
  pct,
  color = "#30D158",
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const fillW = Math.max(2, (clamped / 100) * 16.5);
  return (
    <svg width="26" height="14" viewBox="0 0 26 14" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <rect x="1" y="1.4" width="21" height="11.2" rx="3.2" stroke={color} strokeWidth="1.5" opacity={0.82} />
      <rect x="3.2" y="3.5" width={fillW} height="7" rx="1.7" fill={color} />
      <path d="M23.3 4.8v4.4a1.3 1.3 0 0 0 1.2-1.3V6.1a1.3 1.3 0 0 0-1.2-1.3Z" fill={color} opacity={0.82} />
    </svg>
  );
};

const PlatformBadge: React.FC<{ platform: string; size?: number }> = ({
  platform,
  size = 14,
}) => {
  switch (platform) {
    case "youtube":
      return (
        <svg width={Math.round(size * 1.28)} height={size} viewBox="0 0 24 17" style={{ flexShrink: 0, display: "block" }}>
          <rect width="24" height="17" rx="4.5" fill="#FF0000" />
          <polygon points="9.6,4.8 16.4,8.5 9.6,12.2" fill="#FFFFFF" />
        </svg>
      );
    case "youtube-music":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0, display: "block" }}>
          <circle cx="12" cy="12" r="11" fill="#FF0000" />
          <circle cx="12" cy="12" r="6.5" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
          <polygon points="10.2,8.8 15.6,12 10.2,15.2" fill="#FFFFFF" />
        </svg>
      );
    case "spotify":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0, display: "block" }}>
          <circle cx="12" cy="12" r="11" fill="#1DB954" />
          <path d="M6.8 9.2c3.5-1 7.6-.8 10.6.9M7.6 12.6c2.9-.8 6.2-.6 8.7.8M8.4 15.7c2.3-.6 4.9-.5 7 .6" fill="none" stroke="#000000" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "apple-music":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0, display: "block" }}>
          <rect width="24" height="24" rx="6" fill="#FA243C" />
          <path d="M16 6.5v8.2a2.2 2.2 0 1 1-1.5-2.1V9.3l-5 1.1v5.8a2.2 2.2 0 1 1-1.5-2.1V8.6l8-2.1Z" fill="#FFFFFF" />
        </svg>
      );
    case "soundcloud":
      return (
        <svg width={Math.round(size * 1.25)} height={size} viewBox="0 0 28 18" style={{ flexShrink: 0, display: "block" }}>
          <path d="M14.5 16h9.2a3.3 3.3 0 0 0 .3-6.6 5.2 5.2 0 0 0-9.5-2.1V16Z" fill="#FF5500" />
          <rect x="9.8" y="6.5" width="2" height="9.5" rx="1" fill="#FF5500" />
          <rect x="6" y="8.5" width="2" height="7.5" rx="1" fill="#FF5500" />
          <rect x="2.2" y="10.5" width="2" height="5.5" rx="1" fill="#FF5500" />
        </svg>
      );
    default:
      return null;
  }
};

function formatMediaLabel(
  title: string | undefined,
  artist: string | undefined,
  lang: string
): { primary: string; secondary: string } {
  const t = (title || "").trim();
  const a = (artist || "").trim();
  if (!a) return { primary: t || tr(lang, "notch.notPlaying"), secondary: "" };
  if (!t) return { primary: a, secondary: "" };
  if (t.toLowerCase().includes(a.toLowerCase())) {
    return { primary: t, secondary: "" };
  }
  return { primary: t, secondary: a };
}

const BatteryGauge: React.FC<{ pct: number; fillColor: string }> = ({ pct, fillColor }) => (
  <div
    style={{
      position: "relative",
      width: 28,
      height: 13,
      borderRadius: 4,
      border: "1.4px solid rgba(255,255,255,0.42)",
      padding: 1.5,
      display: "flex",
      alignItems: "center",
    }}
  >
    <div
      style={{
        height: "100%",
        width: `${pct}%`,
        borderRadius: 2,
        background: fillColor,
        transition: "width 0.18s ease",
      }}
    />
    <div
      style={{
        position: "absolute",
        right: -3.5,
        width: 2,
        height: 5,
        borderRadius: "0 2px 2px 0",
        background: "rgba(255,255,255,0.42)",
      }}
    />
  </div>
);

export const NotchWindow: React.FC = () => {
  const ctx = useWindowContext();
  const { config } = useYangituConfig(ctx?.dominant_rgb);
  const lang = config.language || "en";
  const tick = useStateTick();
  const isLiquidGlass = config.theme === "liquid-glass";
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<NotchTab>("media");
  const [starred, setStarred] = useState(false);
  const [recentActivity, setRecentActivity] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lyrics, setLyrics] = useState<LyricsPayload | null>(null);
  const [hud, setHud] = useState<HudEvent | null>(null);
  const [socialNotif, setSocialNotif] = useState<SocialNotifEvent | null>(null);
  const [screenshotNotif, setScreenshotNotif] = useState<ScreenshotEvent | null>(null);
  const [updateNotif, setUpdateNotif] = useState<UpdateInfo | null>(null);
  const [notifHistory, setNotifHistory] = useState<NotifHistoryItem[]>([]);
  const [gcalEvents, setGcalEvents] = useState<AppointmentItem[]>([]);
  const [gcalSyncing, setGcalSyncing] = useState(false);
  const [cursorNear, setCursorNear] = useState(false);
  const [statusPillsVisible, setStatusPillsVisible] = useState(true);
  const [clockNow, setClockNow] = useState(() => new Date());
  const [scrubPct, setScrubPct] = useState<number | null>(null);
  const [optimisticSeek, setOptimisticSeek] = useState<{ secs: number; atMs: number } | null>(null);
  const scrubTrackRef = useRef<HTMLDivElement>(null);

  // Sticky Notes state
  const stickyNotes: StickyNoteItem[] = config.notch.sticky_notes || [];
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteColor, setNoteColor] = useState("yellow");
  const [noteFocused, setNoteFocused] = useState(false);
  const noteSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (noteFocused) return;
    if (activeNoteId) {
      const found = stickyNotes.find((n) => n.id === activeNoteId);
      if (found) {
        setNoteText(found.text);
        setNoteColor(found.color || "yellow");
        return;
      }
    }
    if (stickyNotes.length > 0) {
      setActiveNoteId(stickyNotes[0].id);
      setNoteText(stickyNotes[0].text);
      setNoteColor(stickyNotes[0].color || "yellow");
    } else {
      setActiveNoteId(null);
      setNoteText("");
      setNoteColor("yellow");
    }
  }, [stickyNotes, activeNoteId, noteFocused]);

  const scheduleSaveNote = (id: string | null, text: string, color: string) => {
    if (noteSaveTimerRef.current) window.clearTimeout(noteSaveTimerRef.current);
    noteSaveTimerRef.current = window.setTimeout(() => {
      api
        .saveStickyNote(id, text, color)
        .then((list) => {
          if (!id && list.length > 0) {
            setActiveNoteId(list[0].id);
          }
        })
        .catch(() => {});
    }, 320);
  };

  // Focus Mode state
  const [focusActive, setFocusActive] = useState(false);
  const [focusProfile, setFocusProfile] = useState<FocusProfile>("dnd");
  const [focusDurationMins, setFocusDurationMins] = useState<number>(25);
  const [focusEndsAtMs, setFocusEndsAtMs] = useState<number | null>(null);

  // Quick Share state
  const [qsStatus, setQsStatus] = useState<QuickShareStatus | null>(null);
  const [qsNotice, setQsNotice] = useState<string | null>(null);

  // Calendar & Appointments state
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [calMonth, setCalMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDate(new Date()));
  const [addingApt, setAddingApt] = useState(false);
  const [aptTime, setAptTime] = useState("09:00");
  const [aptTitle, setAptTitle] = useState("");

  const leaveTimer = useRef<number | null>(null);
  const activityTimer = useRef<number | null>(null);
  const hudTimer = useRef<number | null>(null);
  const socialTimer = useRef<number | null>(null);
  const ssTimer = useRef<number | null>(null);
  const updateTimer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const configRef = useRef(config);
  configRef.current = config;
  const noteFocusedRef = useRef(noteFocused);
  noteFocusedRef.current = noteFocused;
  const addingAptRef = useRef(false);
  addingAptRef.current = addingApt;
  const activeImportantRef = useRef<"none" | "social" | "screenshot" | "update" | "hud-important" | "hud-transient">("none");
  const notifQueueRef = useRef<Array<{ kind: "social" | "hud" | "screenshot" | "update"; payload: unknown; durationMs: number }>>([]);
  const advanceQueueRef = useRef<() => void>(() => {});
  const prevMediaSig = useRef<string>("");
  const lyricViewportRef = useRef<HTMLDivElement>(null);
  const lyricTextRef = useRef<HTMLSpanElement>(null);
  const [lyricOverflowPx, setLyricOverflowPx] = useState(0);

  const media = tick?.media;
  const hasMedia = !!media?.has_session;
  const isPlaying = !!media?.is_playing;
  const autoHide = config.notch.auto_hide ?? true;
  const showLyrics = config.notch.show_lyrics ?? true;
  const romanizeLyrics = config.notch.romanize_lyrics ?? true;
  const lyricFontSize = Math.max(10, Math.min(18, config.notch.lyric_font_size ?? 12));
  const lyricColor = config.notch.lyric_highlight_color || "#67E8F9";
  const lyricMatchArt = !!config.notch.lyric_color_match_artwork;
  const lyricsOffsetSecs = config.notch.lyrics_offset_secs ?? 0;
  const turbo = !!config.turbo_mode;
  const topOffset = Math.max(0, Math.min(24, config.notch.top_offset ?? 8));
  const platform = media?.source_platform || "";
  const label = formatMediaLabel(media?.title, media?.artist, lang);
  const telemetry = tick?.telemetry;
  const shelf = config.notch.drop_shelf || [];
  const appointments = config.notch.appointments || [];
  const scale = Math.max(0.8, Math.min(1.35, config.notch.scale || 1.2));
  const expScale = Math.max(0.82, Math.min(1.06, 0.88 + (scale - 1.0) * 0.42));
  const trackKey = `${(media?.title || "").trim().toLowerCase()}|${(media?.artist || "").trim().toLowerCase()}`;

  const visibleTabs: NotchTab[] = useMemo(() => {
    const raw = config.notch.enabled_tabs;
    if (!raw || raw.length === 0) return ALL_TABS;
    const filtered = ALL_TABS.filter((id) => raw.includes(id));
    return filtered.length > 0 ? filtered : ALL_TABS;
  }, [config.notch.enabled_tabs]);

  useEffect(() => {
    if (!visibleTabs.includes(tab)) {
      setTab(visibleTabs[0]);
    }
  }, [visibleTabs, tab]);

  const tabIdx = Math.max(0, visibleTabs.indexOf(tab));
  const panePct = 100 / Math.max(1, visibleTabs.length);

  const profileMeta = (p: FocusProfile) => {
    if (p === "work") {
      return { label: tr(lang, "focus.work"), color: "#5E5CE6", icon: <Briefcase size={13} /> };
    }
    if (p === "study") {
      return { label: tr(lang, "focus.study"), color: "#64D2FF", icon: <BookOpen size={13} /> };
    }
    return { label: tr(lang, "focus.dnd"), color: "#BF5AF2", icon: <AppleMoonIcon size={13} color="#BF5AF2" /> };
  };

  useEffect(() => {
    let mounted = true;
    api.getCurrentLyrics().then((res) => { if (mounted && res) setLyrics(res); }).catch(() => {});
    api.getQuickShareStatus().then((s) => { if (mounted) setQsStatus(s); }).catch(() => {});
    api.getGoogleCalendarEvents().then((evs) => { if (mounted) setGcalEvents(evs); }).catch(() => {});
    api.getNotificationHistory().then((items) => { if (mounted) setNotifHistory(items); }).catch(() => {});

    const unlistenLyrics = onLyricsUpdated((payload) => { if (mounted) setLyrics(payload); });
    const unlistenGcal = onGCalUpdated((evs) => { if (mounted) setGcalEvents(evs); });
    const unlistenHist = onNotifHistoryUpdated((items) => { if (mounted) setNotifHistory(items); });
    const showSocialNow = (ev: SocialNotifEvent, durationMs: number) => {
      activeImportantRef.current = "social";
      setSocialNotif(ev);
      setExpanded(false);
      if (socialTimer.current) window.clearTimeout(socialTimer.current);
      if (durationMs > 0) {
        socialTimer.current = window.setTimeout(() => {
          if (!mounted) return;
          setSocialNotif(null);
          activeImportantRef.current = "none";
          advanceQueueRef.current();
        }, durationMs);
      }
    };

    const showSsNow = (ev: ScreenshotEvent, durationMs: number) => {
      activeImportantRef.current = "screenshot";
      setScreenshotNotif(ev);
      setExpanded(false);
      if (ssTimer.current) window.clearTimeout(ssTimer.current);
      if (durationMs > 0) {
        ssTimer.current = window.setTimeout(() => {
          if (!mounted) return;
          setScreenshotNotif(null);
          activeImportantRef.current = "none";
          advanceQueueRef.current();
        }, durationMs);
      }
    };

    const showHudNow = (evt: HudEvent, durationMs: number, important: boolean) => {
      activeImportantRef.current = important ? "hud-important" : "hud-transient";
      setHud(evt);
      if (hudTimer.current) window.clearTimeout(hudTimer.current);
      if (durationMs > 0) {
        hudTimer.current = window.setTimeout(() => {
          if (!mounted) return;
          setHud(null);
          activeImportantRef.current = "none";
          advanceQueueRef.current();
        }, durationMs);
      }
    };

    advanceQueueRef.current = () => {
      if (!mounted || activeImportantRef.current !== "none") return;
      const next = notifQueueRef.current.shift();
      if (!next) return;
      if (next.kind === "social") showSocialNow(next.payload as SocialNotifEvent, next.durationMs);
      else if (next.kind === "screenshot") showSsNow(next.payload as ScreenshotEvent, next.durationMs);
      else if (next.kind === "hud") showHudNow(next.payload as HudEvent, next.durationMs, true);
    };

    const unlistenSocial = onSocialNotif((ev) => {
      if (!mounted) return;
      const nc = configRef.current.notifications;
      const rule =
        ev.kind === "call"
          ? nc?.calls
          : ev.app === "discord"
            ? nc?.discord
            : ev.app === "telegram"
              ? nc?.telegram
              : ev.app === "line"
                ? nc?.line
                : nc?.whatsapp;
      const durSecs = rule ? rule.duration_secs : ev.kind === "call" ? 15 : (nc?.default_duration_secs ?? 3);
      const ms = durSecs === 0 ? 0 : Math.max(1500, durSecs * 1000);
      const useQueue = nc?.queue_instead_of_replace ?? true;
      if (
        useQueue &&
        (activeImportantRef.current === "social" ||
          activeImportantRef.current === "screenshot" ||
          activeImportantRef.current === "hud-important")
      ) {
        notifQueueRef.current.push({ kind: "social", payload: ev, durationMs: ms });
        return;
      }
      showSocialNow(ev, ms);
    });
    const unlistenSs = onScreenshotNotif((ev) => {
      if (!mounted) return;
      const nc = configRef.current.notifications;
      const sysSecs = nc?.system_duration_secs ?? 3.5;
      const ms = sysSecs === 0 ? 0 : Math.max(2000, sysSecs * 1000);
      if (
        (nc?.queue_instead_of_replace ?? true) &&
        (activeImportantRef.current === "social" || activeImportantRef.current === "hud-important")
      ) {
        notifQueueRef.current.push({ kind: "screenshot", payload: ev, durationMs: ms });
        return;
      }
      showSsNow(ev, ms);
    });
    const showUpdateBanner = (info: UpdateInfo) => {
      if (!mounted || !info.has_update) return;
      activeImportantRef.current = "update";
      setUpdateNotif(info);
      setExpanded(false);
      if (updateTimer.current) window.clearTimeout(updateTimer.current);
      updateTimer.current = window.setTimeout(() => {
        if (!mounted) return;
        setUpdateNotif(null);
        if (activeImportantRef.current === "update") activeImportantRef.current = "none";
        advanceQueueRef.current();
      }, 10_000);
    };
    api.getUpdateStatus().then(showUpdateBanner).catch(() => {});
    const unlistenUpdate = onUpdateAvailable(showUpdateBanner);
    const unlistenHud = onHudEvent((evt) => {
      if (!mounted) return;
      const nc = configRef.current.notifications;
      const isImportantHud =
        evt.kind === "energy-saver" ||
        evt.kind === "low-battery" ||
        evt.kind === "charging" ||
        evt.kind === "unplugged" ||
        evt.kind === "focus-on" ||
        evt.kind === "focus-off" ||
        evt.kind === "focus-done" ||
        evt.kind === "quick-share";
      const sysMs = (nc?.system_duration_secs ?? 3.5) === 0 ? 0 : Math.max(2000, (nc?.system_duration_secs ?? 3.5) * 1000);
      const ms = isImportantHud ? sysMs : 1150;

      // Never let transient volume/brightness tweaks overwrite an active Energy Saver / Chat / Screenshot alert!
      if (
        !isImportantHud &&
        (activeImportantRef.current === "social" ||
          activeImportantRef.current === "screenshot" ||
          activeImportantRef.current === "hud-important" ||
          activeImportantRef.current === "update")
      ) {
        return;
      }
      if (
        isImportantHud &&
        (nc?.queue_instead_of_replace ?? true) &&
        (activeImportantRef.current === "social" ||
          activeImportantRef.current === "screenshot" ||
          activeImportantRef.current === "hud-important")
      ) {
        notifQueueRef.current.push({ kind: "hud", payload: evt, durationMs: ms });
        return;
      }
      showHudNow(evt, ms, isImportantHud);
    });
    const unlistenProx = onNotchProximity((near) => {
      if (!mounted) return;
      setCursorNear(near);
      if (!near && !addingAptRef.current && !noteFocusedRef.current) {
        if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
        leaveTimer.current = window.setTimeout(() => {
          if (!addingAptRef.current && !noteFocusedRef.current) {
            setExpanded(false);
          }
        }, 160);
      }
    });
    const unlistenForceCollapse = onNotchForceCollapse(() => {
      if (!mounted || addingAptRef.current || noteFocusedRef.current) return;
      setExpanded(false);
      setCursorNear(false);
    });
    const onWinBlur = () => {
      if (!mounted || addingAptRef.current || noteFocusedRef.current) return;
      setExpanded(false);
    };
    window.addEventListener("blur", onWinBlur);
    const unlistenStatusVis = onStatusPillsVisible((vis) => {
      if (mounted) setStatusPillsVisible(vis);
    });
    const clockInterval = window.setInterval(() => {
      if (mounted) setClockNow(new Date());
    }, 10_000);
    const unlistenOpenTab = onNotchOpenTab((rawTab) => {
      if (!mounted) return;
      const valid = (ALL_TABS as string[]).includes(rawTab) ? (rawTab as NotchTab) : "calendar";
      setTab(valid);
      setExpanded(true);
    });
    const unlistenDrop = getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "drop" && event.payload.paths?.length) {
          api.addShelfItems(event.payload.paths).catch(() => {});
          setTab("quick-share");
          setExpanded(true);
        }
      })
      .catch(() => () => {});

    return () => {
      mounted = false;
      if (socialTimer.current) window.clearTimeout(socialTimer.current);
      if (ssTimer.current) window.clearTimeout(ssTimer.current);
      if (updateTimer.current) window.clearTimeout(updateTimer.current);
      unlistenLyrics.then((u) => u());
      unlistenGcal.then((u) => u());
      unlistenHist.then((u) => u());
      unlistenSocial.then((u) => u());
      unlistenSs.then((u) => u());
      unlistenUpdate.then((u) => u());
      unlistenHud.then((u) => u());
      unlistenProx.then((u) => u());
      unlistenForceCollapse.then((u) => u());
      window.removeEventListener("blur", onWinBlur);
      unlistenStatusVis.then((u) => u());
      window.clearInterval(clockInterval);
      unlistenOpenTab.then((u) => u());
      unlistenDrop.then((u) => {
        if (typeof u === "function") u();
      });
      if (hudTimer.current) window.clearTimeout(hudTimer.current);
      if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
      if (activityTimer.current) window.clearTimeout(activityTimer.current);
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    setStarred(false);
    if (!hasMedia) { setLyrics(null); return; }
    api.getCurrentLyrics().then((res) => {
      if (res && res.track_key === trackKey) setLyrics(res);
    }).catch(() => {});
  }, [hasMedia, trackKey]);

  const mediaSig = `${media?.has_session ? 1 : 0}|${media?.is_playing ? 1 : 0}|${media?.title || ""}|${media?.artist || ""}`;
  useEffect(() => {
    if (prevMediaSig.current && prevMediaSig.current !== mediaSig) {
      setRecentActivity(true);
      if (activityTimer.current) window.clearTimeout(activityTimer.current);
      activityTimer.current = window.setTimeout(() => setRecentActivity(false), 650);
    }
    prevMediaSig.current = mediaSig;
  }, [mediaSig]);

  // Smooth 50ms (20fps) clock while playing for crisp karaoke lyric color sweep!
  useEffect(() => {
    if ((!hasMedia || !isPlaying) && !focusActive) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), isPlaying ? 50 : 500);
    return () => window.clearInterval(id);
  }, [hasMedia, isPlaying, focusActive, media?.position_updated_ms, media?.title]);

  useEffect(() => {
    if (!focusActive || !focusEndsAtMs) return;
    if (nowMs >= focusEndsAtMs) {
      setFocusActive(false);
      setFocusEndsAtMs(null);
      api.notifyFocusComplete(profileMeta(focusProfile).label).catch(() => {});
    }
  }, [focusActive, focusEndsAtMs, nowMs, focusProfile]);

  useEffect(() => {
    if (expanded && tab === "quick-share") {
      api.getQuickShareStatus().then(setQsStatus).catch(() => {});
    }
  }, [expanded, tab]);

  const focusRemainingSecs =
    focusActive && focusEndsAtMs ? Math.max(0, Math.ceil((focusEndsAtMs - nowMs) / 1000)) : 0;

  const livePosition = (() => {
    if (!media || !hasMedia) return 0;
    const dur = media.duration_secs || 0;
    if (optimisticSeek && Date.now() - optimisticSeek.atMs < 750) {
      return dur > 0 ? Math.min(dur, Math.max(0, optimisticSeek.secs)) : Math.max(0, optimisticSeek.secs);
    }
    const base = media.position_secs || 0;
    const rate = media.playback_rate && media.playback_rate > 0 ? media.playback_rate : 1.0;
    let pos = base;
    if (media.is_playing && media.position_updated_ms > 0) {
      const elapsed = Math.max(0, (nowMs - media.position_updated_ms) / 1000);
      pos = base + Math.min(elapsed, 600) * rate;
    }
    return dur > 0 ? Math.min(dur, Math.max(0, pos)) : Math.max(0, pos);
  })();

  const durationSecs = media?.duration_secs ?? 0;
  const displayedPosition =
    scrubPct !== null && durationSecs > 0 ? (scrubPct / 100) * durationSecs : livePosition;
  const remainingSecs = Math.max(0, durationSecs - displayedPosition);
  const progress =
    scrubPct !== null
      ? scrubPct
      : durationSecs > 1
        ? Math.min(100, Math.max(0, (livePosition / durationSecs) * 100))
        : 0;

  const pctFromClientX = (clientX: number): number => {
    const el = scrubTrackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
  };

  const commitSeekPct = (pct: number) => {
    if (durationSecs <= 1) return;
    const target = (pct / 100) * durationSecs;
    setOptimisticSeek({ secs: target, atMs: Date.now() });
    api.seekMedia(target).catch(() => {});
  };

  const autoSyncEnabled = config.notch.lyrics_auto_sync ?? true;
  const trackOffsetVal = config.notch.lyrics_track_offsets?.[trackKey];
  const manualOffsetSecs = trackOffsetVal !== undefined ? trackOffsetVal : lyricsOffsetSecs;
  const autoOffsetSecs = autoSyncEnabled && lyrics?.found ? (lyrics.auto_sync_offset_secs ?? 0) : 0;
  const effectiveLyricOffset = autoOffsetSecs + manualOffsetSecs;

  const activeLyricInfo = (() => {
    if (!showLyrics || !hasMedia || !isPlaying || !lyrics?.found || lyrics.track_key !== trackKey || lyrics.lines.length === 0) {
      return null;
    }
    const t = livePosition + effectiveLyricOffset;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].time_secs <= t) idx = i;
      else break;
    }
    if (idx < 0) return null;
    const line = lyrics.lines[idx];
    const displayText = romanizeLyrics && line.romanized ? line.romanized : line.text;
    const start = line.time_secs;
    const nextStart = lyrics.lines[idx + 1]?.time_secs;
    const lineDur = Math.max(1.2, Math.min(8.0, (nextStart ?? start + 4.0) - start));
    const pct = Math.max(0, Math.min(1, (t - start) / lineDur));
    return { idx, text: displayText, pct };
  })();

  const isEnergySaverHud =
    !expanded && !!hud && (hud.kind === "energy-saver" || hud.kind === "low-battery");
  const isHudActive = !!hud && !expanded;
  const isWideHud =
    isHudActive &&
    (hud?.kind === "charging" ||
      hud?.kind === "unplugged" ||
      hud?.kind === "focus-on" ||
      hud?.kind === "focus-off" ||
      hud?.kind === "focus-done" ||
      hud?.kind === "quick-share");
  const gamingActive = !!tick?.gaming_active && !!config.gaming?.enabled;
  const gamingAllowMedia = !gamingActive || (config.gaming?.show_media_and_lyrics ?? true);
  const gamingAllowNotifs = !gamingActive || (config.gaming?.show_notifications ?? true);
  const isSsActive = !expanded && gamingAllowNotifs && !!screenshotNotif;
  const isUpdateActive = !expanded && !gamingActive && !isSsActive && !!updateNotif;
  const isSocialActive = !expanded && !isSsActive && !isUpdateActive && gamingAllowNotifs && !!socialNotif;
  const effectiveHudActive = isHudActive && gamingAllowNotifs;
  const format24h = config.time_format === "24h";
  const statusPillsClockHidden =
    !statusPillsVisible ||
    !config.status_pills_enabled ||
    !(config.status_pills_items && config.status_pills_items.length > 0
      ? config.status_pills_items
      : ["clock"]
    ).includes("clock");
  const isLyricsCandidate =
    !expanded && !isSsActive && !isSocialActive && !effectiveHudActive && gamingAllowMedia && !!activeLyricInfo;
  const isFocusCandidate =
    !expanded && !gamingActive && !isSsActive && !isSocialActive && !effectiveHudActive && focusActive && !isPlaying && !isLyricsCandidate;
  const isAlcoveCandidate =
    !expanded && !isSsActive && !isSocialActive && !effectiveHudActive && gamingAllowMedia && hasMedia && !isLyricsCandidate && !isFocusCandidate;
  const isClockIdle =
    !gamingActive &&
    (config.notch.show_idle_clock ?? true) &&
    statusPillsClockHidden &&
    !expanded &&
    !isSsActive &&
    !isSocialActive &&
    !effectiveHudActive &&
    !isLyricsCandidate &&
    !isFocusCandidate &&
    !isAlcoveCandidate;
  const fullscreenActive = !!tick?.fullscreen_active;
  const shouldShowCompact = gamingActive
    ? isSsActive || isSocialActive || effectiveHudActive || isLyricsCandidate || isAlcoveCandidate
    : fullscreenActive
      ? isSsActive || isSocialActive || effectiveHudActive || isLyricsCandidate || cursorNear
      : isSsActive ||
        isUpdateActive ||
        isSocialActive ||
        effectiveHudActive ||
        isPlaying ||
        focusActive ||
        recentActivity ||
        cursorNear ||
        isClockIdle ||
        !autoHide;
  const isIdleHidden = gamingActive
    ? !shouldShowCompact
    : fullscreenActive
      ? !expanded && !shouldShowCompact
      : autoHide && !expanded && !shouldShowCompact;
  const isLyricsCompact =
    !expanded && !isSsActive && !isSocialActive && !effectiveHudActive && gamingAllowMedia && shouldShowCompact && !!activeLyricInfo;
  const isFocusCompact =
    !expanded && !gamingActive && !isSsActive && !isSocialActive && !effectiveHudActive && focusActive && !isPlaying && !isLyricsCompact;
  const isAlcoveCompact =
    !expanded && !isSsActive && !isSocialActive && !effectiveHudActive && gamingAllowMedia && hasMedia && !isLyricsCompact && !isFocusCompact;

  const lyricsHeight = Math.max(36, Math.round(lyricFontSize * 2.15 + 10));
  const measuredLyricPx = activeLyricInfo
    ? Math.ceil(measureLyricTextWidth(activeLyricInfo.text, lyricFontSize))
    : 0;
  const lyricsWidth = activeLyricInfo
    ? Math.max(132, Math.min(596, measuredLyricPx + 64))
    : 160;

  // Dynamic expanded width ensures all tabs fit crisply at 12.2px matching Status Pills!
  const expW = Math.min(460, Math.max(Math.round(388 * expScale), visibleTabs.length * 86 + 32));
  const expH = Math.round(190 * expScale);

  const shellState = isSsActive
    ? { w: 392, h: 64, r: 999, op: 1, ty: 0, sc: 1, mode: "screenshot" }
    : isUpdateActive
    ? { w: 392, h: 60, r: 999, op: 1, ty: 0, sc: 1, mode: "update" }
    : isSocialActive && socialNotif
    ? socialNotif.kind === "call"
      ? { w: 382, h: 62, r: 999, op: 1, ty: 0, sc: 1, mode: "call" }
      : { w: 382, h: 56, r: 999, op: 1, ty: 0, sc: 1, mode: "whatsapp" }
    : isEnergySaverHud
    ? { w: 384, h: 66, r: 999, op: 1, ty: 0, sc: 1, mode: "energy-saver" }
    : isWideHud && effectiveHudActive
    ? { w: 296, h: 38, r: 999, op: 1, ty: 0, sc: 1, mode: "hud" }
    : effectiveHudActive
      ? { w: 272, h: 34, r: 999, op: 1, ty: 0, sc: 1, mode: "hud" }
      : expanded && !gamingActive
        ? { w: expW, h: expH, r: 28, op: 1, ty: 0, sc: 1, mode: "expanded" }
        : isIdleHidden
          ? { w: 96, h: 10, r: 999, op: 0, ty: -10, sc: 0.75, mode: "compact" }
          : isLyricsCompact
            ? { w: lyricsWidth, h: lyricsHeight, r: 999, op: 1, ty: 0, sc: 1, mode: "lyrics" }
            : isFocusCompact
              ? { w: 162, h: 30, r: 999, op: 1, ty: 0, sc: 1, mode: "focus-pill" }
              : isAlcoveCompact
                ? { w: 200, h: 32, r: 999, op: 1, ty: 0, sc: 1, mode: "alcove" }
                : isClockIdle
                  ? { w: format24h ? 104 : 126, h: 32, r: 999, op: 1, ty: 0, sc: 1, mode: "clock-pill" }
                  : { w: 120, h: 26, r: 999, op: 1, ty: 0, sc: 1, mode: "peek" };

  // Measure real rendered lyric pixel overflow (including enlarged 16-18px font sizes!)
  useLayoutEffect(() => {
    if (!isLyricsCompact || !activeLyricInfo) {
      setLyricOverflowPx(0);
      return;
    }
    const vp = lyricViewportRef.current;
    const tx = lyricTextRef.current;
    if (!vp || !tx) {
      setLyricOverflowPx(0);
      return;
    }
    const measure = () => {
      const rawOver = Math.ceil(tx.scrollWidth - vp.clientWidth);
      setLyricOverflowPx(rawOver > 2 ? rawOver + 10 : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    ro.observe(tx);
    return () => ro.disconnect();
  }, [isLyricsCompact, activeLyricInfo?.idx, activeLyricInfo?.text, lyricsWidth, lyricFontSize]);

  useEffect(() => {
    api
      .resizeNotch(
        expanded,
        isSsActive || isSocialActive || isHudActive || (shouldShowCompact && (hasMedia || focusActive)),
        shellState.mode,
        shellState.w
      )
      .catch(() => {});
  }, [expanded, isSocialActive, isHudActive, isClockIdle, shouldShowCompact, hasMedia, focusActive, shellState.mode, shellState.w, topOffset, autoHide]);

  const openExpanded = () => {
    if (gamingActive || isSsActive || isUpdateActive || isSocialActive) return;
    if (leaveTimer.current) { window.clearTimeout(leaveTimer.current); leaveTimer.current = null; }
    setCursorNear(true);
    if (!expanded) setExpanded(true);
  };

  const collapseSoon = () => {
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      if (addingApt || noteFocused) return;
      setExpanded(false);
      if (!isPlaying && !focusActive && autoHide) setRecentActivity(false);
    }, 280);
  };

  const showTempNotice = (msg: string) => {
    setQsNotice(msg);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setQsNotice(null), 2400);
  };

  const toggleFocus = () => {
    const meta = profileMeta(focusProfile);
    if (focusActive) {
      setFocusActive(false);
      setFocusEndsAtMs(null);
      api.setFocusMode(false, meta.label, 0).catch(() => {});
    } else {
      setFocusActive(true);
      setFocusEndsAtMs(focusDurationMins > 0 ? Date.now() + focusDurationMins * 60_000 : null);
      api.setFocusMode(true, meta.label, focusDurationMins).catch(() => {});
    }
  };

  const submitAppointment = () => {
    const title = aptTitle.trim();
    if (!title) return;
    api
      .addAppointment(selectedDate, aptTime || "09:00", title)
      .then(() => {
        setAptTitle("");
        setAddingApt(false);
      })
      .catch(() => {});
  };

  // Calendar month cells
  const calData = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday-first index (0..6)
    const offset = (first.getDay() + 6) % 7;
    const cells: ({ day: number; iso: string } | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDate(new Date(year, month, d)) });
    }
    const labelStr = calMonth.toLocaleDateString(lang === "id" ? "id-ID" : "en-US", {
      month: "short",
      year: "numeric",
    });
    return { cells, labelStr };
  }, [calMonth, lang]);

  const allAppointments = useMemo(() => {
    const merged = [...appointments, ...gcalEvents];
    merged.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    return merged;
  }, [appointments, gcalEvents]);

  const aptDates = useMemo(() => {
    const set = new Set<string>();
    for (const a of allAppointments) set.add(a.date);
    return set;
  }, [allAppointments]);

  const dayAppointments = useMemo(
    () => allAppointments.filter((a) => a.date === selectedDate),
    [allAppointments, selectedDate]
  );

  const upcomingAppointments = useMemo(
    () => allAppointments.filter((a) => a.date >= todayIso).slice(0, 4),
    [allAppointments, todayIso]
  );

  // IMPORTANT: Keep renderKey constant while expanded so the 4-tab horizontal carousel slides smoothly!
  const renderKey = isSsActive && screenshotNotif
    ? `ss-${screenshotNotif.id}`
    : isUpdateActive && updateNotif
    ? `upd-${updateNotif.latest_version}`
    : isSocialActive && socialNotif
    ? `social-${socialNotif.id}`
    : isHudActive
    ? `hud-${hud?.kind}`
    : expanded
      ? "expanded"
      : isIdleHidden
        ? "idle"
        : isLyricsCompact
          ? "lyrics"
          : isFocusCompact
            ? "focus-pill"
            : isAlcoveCompact
              ? "alcove"
              : isClockIdle
                ? "clock-pill"
                : "peek";

  const activeFocusMeta = profileMeta(focusProfile);
  const weekDays = lang === "id" ? ["S", "S", "R", "K", "J", "S", "M"] : ["M", "T", "W", "T", "F", "S", "S"];

  const useLensGlass = isLiquidGlass && expanded;
  const lensWallpaper = ctx?.clear_wallpaper_data_url ?? ctx?.wallpaper_data_url;
  const screenW = ctx?.screen_w ?? 1536;
  const screenH = ctx?.screen_h ?? 864;
  const shellOffsetX = Math.round(((ctx?.win_w ?? 440) - shellState.w) / 2);
  const shellOffsetY = !expanded && isIdleHidden ? 0 : topOffset;
  const winX = ctx?.win_x ?? 0;
  const winY = ctx?.win_y ?? 0;
  const lgTextShadow = useLensGlass ? "0 1px 6px rgba(0, 0, 0, 0.52)" : undefined;
  const artColor =
    hasMedia && media?.artwork_accent_hex ? media.artwork_accent_hex : "#FFFFFF";
  const effectiveLyricColor =
    lyricMatchArt && hasMedia && media?.artwork_accent_hex
      ? media.artwork_accent_hex
      : lyricColor;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
        background: "transparent",
      }}
    >
      <div
        className="island-morph-shell"
        onMouseEnter={!isSocialActive && !isSsActive && !isUpdateActive ? openExpanded : undefined}
        onMouseLeave={!isSocialActive && !isSsActive && !isUpdateActive ? collapseSoon : undefined}
        onClick={!expanded && !isSocialActive && !isSsActive && !isUpdateActive ? openExpanded : undefined}
        style={{
          marginTop: !expanded && isIdleHidden ? 0 : Math.max(6, topOffset),
          width: shellState.w,
          height: shellState.h,
          borderRadius: shellState.r,
          opacity: shellState.op,
          pointerEvents: !expanded && isIdleHidden ? "none" : "auto",
          transform: `translateY(${shellState.ty}px) scale(${shellState.sc})`,
          background: useLensGlass ? "rgba(8, 12, 20, 0.28)" : "#000000",
          border: useLensGlass
            ? "1px solid rgba(255, 255, 255, 0.46)"
            : expanded
              ? "1px solid rgba(255, 255, 255, 0.08)"
              : isLiquidGlass && !isIdleHidden
                ? "1px solid rgba(255, 255, 255, 0.14)"
                : "none",
          boxShadow: useLensGlass
            ? "inset 0 1.5px 1px rgba(255, 255, 255, 0.72), inset 0 -1.5px 1.5px rgba(255, 255, 255, 0.42), inset 1.5px 0 2px rgba(125, 211, 252, 0.34), inset -1.5px 0 2px rgba(255, 200, 145, 0.28), 0 16px 40px rgba(0, 0, 0, 0.42)"
            : undefined,
          overflow: "hidden",
          cursor: expanded ? "default" : "pointer",
          color: "#FFFFFF",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          position: "relative",
        }}
      >
        {useLensGlass && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "inherit",
              overflow: "hidden",
              pointerEvents: "none",
              zIndex: 0,
            }}
          >
            {lensWallpaper && (
              <div
                style={{
                  position: "absolute",
                  inset: -16,
                  backgroundImage: `url("${lensWallpaper}")`,
                  backgroundRepeat: "no-repeat",
                  backgroundSize: `${screenW}px ${screenH}px`,
                  backgroundPosition: `${-(winX + shellOffsetX) + 16}px ${-(winY + shellOffsetY) + 16}px`,
                  transform: "scale(1.045)",
                  transformOrigin: "center",
                  filter: "saturate(135%) contrast(1.08) brightness(1.03)",
                }}
              />
            )}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(0, 0, 0, 0.82) 0%, rgba(0, 0, 0, 0.44) 30%, rgba(12, 16, 26, 0.1) 60%, rgba(12, 16, 26, 0.16) 100%)",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "radial-gradient(120% 55% at 50% -20%, rgba(255, 255, 255, 0.24) 0%, transparent 62%), linear-gradient(155deg, rgba(255, 255, 255, 0.14) 0%, transparent 34%, transparent 74%, rgba(125, 211, 252, 0.14) 94%, rgba(255, 200, 145, 0.1) 100%)",
              }}
            />
          </div>
        )}
        <div
          key={renderKey}
          className="island-content-fade"
          style={{
            position: "relative",
            zIndex: 3,
            width: "100%",
            height: "100%",
            padding: expanded ? "10px 14px 11px" : isHudActive ? "0 16px" : "0 11px",
            display: "flex",
            flexDirection: expanded ? "column" : "row",
            alignItems: expanded ? "stretch" : "center",
            justifyContent: expanded
              ? "space-between"
              : isAlcoveCompact || isFocusCompact || isHudActive
                ? "space-between"
                : "center",
            gap: expanded ? 7 : 7,
          }}
        >
          {/* --- WHATSAPP / DISCORD / TELEGRAM / LINE MESSAGE BANNER --- */}
          {isSocialActive &&
            socialNotif &&
            (socialNotif.kind === "whatsapp" || socialNotif.kind === "message") &&
            (() => {
              const meta = socialAppMeta(socialNotif.app);
              return (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    api.focusNotificationApp(socialNotif.app).catch(() => {});
                    setSocialNotif(null);
                  }}
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 11,
                    padding: "0 4px",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ position: "relative", width: 38, height: 38, flexShrink: 0 }}>
                    {socialNotif.avatar_data_url ? (
                      <img
                        src={socialNotif.avatar_data_url}
                        alt=""
                        style={{ width: 38, height: 38, borderRadius: 999, objectFit: "cover", display: "block" }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 999,
                          background: meta.grad,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 15,
                          fontWeight: 700,
                          color: "#FFFFFF",
                        }}
                      >
                        {(socialNotif.sender || meta.label).charAt(0).toUpperCase()}
                      </div>
                    )}
                    {/* Per-app mini badge bottom-right */}
                    <div
                      style={{
                        position: "absolute",
                        right: -2,
                        bottom: -2,
                        width: 16,
                        height: 16,
                        borderRadius: 999,
                        background: meta.bg,
                        border: "2px solid #000000",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {socialNotif.app === "telegram" ? (
                        <svg width="8.5" height="8.5" viewBox="0 0 24 24" fill="#FFFFFF">
                          <path d="M21 4 3 11l6.5 2.2L19 7l-7.2 7.8V20l3.2-3.4L19 19l2-15Z" />
                        </svg>
                      ) : socialNotif.app === "discord" ? (
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="#FFFFFF">
                          <path d="M19.5 6.2A15.8 15.8 0 0 0 15.6 5l-.2.4a14 14 0 0 1 3.4 1.3 13 13 0 0 0-13.6 0A14 14 0 0 1 8.6 5.4L8.4 5a15.8 15.8 0 0 0-3.9 1.2C2 9.9 1.3 13.5 1.7 17a15.8 15.8 0 0 0 4.8 2.4l.9-1.5a10 10 0 0 1-1.5-.7l.3-.3a11.3 11.3 0 0 0 11.6 0l.3.3a10 10 0 0 1-1.5.7l.9 1.5a15.8 15.8 0 0 0 4.8-2.4c.5-4.1-.8-7.7-2.8-10.8ZM8.7 14.8c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" />
                        </svg>
                      ) : (
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="#FFFFFF">
                          <path d="M12 3C6.8 3 2.5 6.8 2.5 11.4c0 1.8.6 3.5 1.8 4.9L3 21l5-1.3c1.2.5 2.6.8 4 .8 5.2 0 9.5-3.8 9.5-8.4S17.2 3 12 3Z" />
                        </svg>
                      )}
                    </div>
                  </div>
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                    <span style={{ fontSize: 11, fontWeight: 650, color: meta.accent, lineHeight: 1.15 }}>
                      {meta.label} · {socialNotif.subtitle || "now"}
                    </span>
                    <div style={{ fontSize: 12.8, lineHeight: 1.25, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                      <span style={{ fontWeight: 700, color: "#FFFFFF" }}>{socialNotif.sender}</span>
                      {socialNotif.body ? (
                        <span style={{ fontWeight: 450, color: "rgba(255,255,255,0.78)" }}> {socialNotif.body}</span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (socialTimer.current) window.clearTimeout(socialTimer.current);
                      setSocialNotif(null);
                      activeImportantRef.current = "none";
                      advanceQueueRef.current();
                    }}
                    title="Dismiss"
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 99,
                      background: "rgba(255,255,255,0.14)",
                      color: "rgba(255,255,255,0.88)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      cursor: "pointer",
                    }}
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })()}

          {/* --- INCOMING CALL BANNER (matches Salman ismail reference) --- */}
          {isSocialActive && socialNotif && socialNotif.kind === "call" && (
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 11,
                padding: "0 2px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0, flex: 1 }}>
                {socialNotif.avatar_data_url ? (
                  <img
                    src={socialNotif.avatar_data_url}
                    alt=""
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 999,
                      objectFit: "cover",
                      flexShrink: 0,
                      border: "1.5px solid rgba(255,255,255,0.22)",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 999,
                      background: "linear-gradient(135deg, #5E5CE6 0%, #0A84FF 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 16,
                      fontWeight: 700,
                      color: "#FFFFFF",
                      flexShrink: 0,
                    }}
                  >
                    {(socialNotif.sender || "C").charAt(0).toUpperCase()}
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 10.8, fontWeight: 500, color: "rgba(255,255,255,0.58)", lineHeight: 1.2 }}>
                    {socialNotif.subtitle || "mobile"}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: 1.25 }}>
                    {socialNotif.sender}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <button
                  title={lang === "id" ? "Tolak" : "Decline"}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSocialNotif(null);
                  }}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 999,
                    background: "#FF3B30",
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <Phone size={16} fill="#FFFFFF" color="#FFFFFF" style={{ transform: "rotate(135deg)" }} />
                </button>
                <button
                  title={lang === "id" ? "Jawab" : "Answer"}
                  onClick={(e) => {
                    e.stopPropagation();
                    api.focusNotificationApp(socialNotif.app).catch(() => {});
                    setSocialNotif(null);
                  }}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 999,
                    background: "#34C759",
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <Phone size={16} fill="#FFFFFF" color="#FFFFFF" />
                </button>
              </div>
            </div>
          )}

          {/* --- SCREENSHOT SAVED BANNER WITH LIVE PREVIEW --- */}
          {isSsActive && screenshotNotif && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                api.openScreenshotFile(screenshotNotif.file_path).catch(() => {});
                setScreenshotNotif(null);
              }}
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                gap: 11,
                padding: "0 4px",
                cursor: "pointer",
              }}
            >
              <img
                src={screenshotNotif.preview_data_url}
                alt=""
                style={{
                  width: 58,
                  height: 42,
                  borderRadius: 10,
                  objectFit: "cover",
                  border: "1px solid rgba(255,255,255,0.22)",
                  flexShrink: 0,
                  display: "block",
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#FFFFFF", lineHeight: 1.2 }}>
                  {tr(lang, "ss.saved")}
                </div>
                <div style={{ fontSize: 10.6, color: "rgba(255,255,255,0.62)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 1.5 }}>
                  {screenshotNotif.subtitle}
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  api.openScreenshotFile(screenshotNotif.file_path).catch(() => {});
                  setScreenshotNotif(null);
                }}
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "5px 11px",
                  borderRadius: 999,
                  background: "rgba(10,132,255,0.9)",
                  color: "#FFFFFF",
                  flexShrink: 0,
                }}
              >
                {tr(lang, "ss.open")}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setScreenshotNotif(null);
                }}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.12)",
                  color: "rgba(255,255,255,0.75)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}

          {/* --- UPDATE AVAILABLE BANNER --- */}
          {isUpdateActive && updateNotif && (
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "0 12px 0 14px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: "linear-gradient(180deg, #38BDF8 0%, #0A84FF 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#FFFFFF",
                    fontSize: 15,
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  ↑
                </div>
                <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span style={{ fontSize: 13.2, fontWeight: 700, color: "#FFFFFF", lineHeight: 1.2 }}>
                    {tr(lang, "update.available")} • v{updateNotif.latest_version}
                  </span>
                  <span style={{ fontSize: 11, color: "rgba(255,255,255,0.68)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {tr(lang, "update.desc")}
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    api.openUpdateUrl(updateNotif.download_url || updateNotif.release_url).catch(() => {});
                    setUpdateNotif(null);
                  }}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    background: "#0A84FF",
                    color: "#FFFFFF",
                    fontSize: 11.8,
                    fontWeight: 700,
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {tr(lang, "update.upgrade")}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (updateTimer.current) window.clearTimeout(updateTimer.current);
                    setUpdateNotif(null);
                  }}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background: "rgba(255,255,255,0.14)",
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          )}

          {/* --- HUD PILLS --- */}
          {!isSsActive && !isUpdateActive && !isSocialActive && isHudActive && hud && (() => {
            // Exact iPhone-style golden-yellow Energy Saver / Low Battery pill
            if (hud.kind === "energy-saver" || hud.kind === "low-battery") {
              const pct = Math.max(0, Math.min(100, Math.round(hud.value)));
              const isSaver = hud.kind === "energy-saver" || hud.muted;
              const pillBg = isSaver ? "#FFCC00" : "#FF453A";
              const subColor = isSaver ? "#F5C451" : "#FF6961";
              const iconFg = isSaver ? "#000000" : "#FFFFFF";
              const barW = Math.max(3, Math.round((pct / 100) * 26));
              return (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 8px 0 12px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    <span style={{ fontSize: 15.5, fontWeight: 700, color: "#FFFFFF", letterSpacing: "-0.015em", lineHeight: 1.15 }}>
                      {lang === "id" ? `Baterai ${pct}%` : `${pct}% ${tr(lang, "bat.batteryLabel")}`}
                    </span>
                    <span style={{ fontSize: 12.6, fontWeight: 550, color: subColor, lineHeight: 1.2 }}>
                      {isSaver ? tr(lang, "bat.lowPowerEnabled") : tr(lang, "bat.lowBattery")}
                    </span>
                  </div>
                  <div
                    style={{
                      width: 72,
                      height: 42,
                      borderRadius: 999,
                      background: pillBg,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <svg width="38" height="20" viewBox="0 0 38 20" fill="none">
                      <rect x="2" y="2.5" width="30" height="15" rx="4.5" stroke={iconFg} strokeWidth="2.8" />
                      <rect x="5.5" y="6" width={Math.min(23, Math.max(4, barW))} height="8" rx="2.2" fill={iconFg} />
                      <path d="M34.2 6.8v6.4a2 2 0 0 0 1.8-2V8.8a2 2 0 0 0-1.8-2Z" fill={iconFg} />
                    </svg>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (hudTimer.current) window.clearTimeout(hudTimer.current);
                      setHud(null);
                      activeImportantRef.current = "none";
                      advanceQueueRef.current();
                    }}
                    title="Dismiss"
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 99,
                      background: "rgba(255,255,255,0.14)",
                      color: "#FFFFFF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      marginLeft: 4,
                      cursor: "pointer",
                    }}
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            }
            if (hud.kind === "charging" || hud.kind === "unplugged") {
              const isCharging = hud.kind === "charging";
              const pct = Math.max(0, Math.min(100, Math.round(hud.value)));
              const fillColor = isCharging
                ? "#30D158"
                : pct <= 20
                  ? "#FF453A"
                  : pct <= 40
                    ? "#FF9F0A"
                    : "#FFFFFF";
              const txt = isCharging
                ? tr(lang, "hud.charging")
                : tr(lang, "hud.unplugged");
              return (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {isCharging ? (
                      <ChargingBoltGlyph color="#30D158" size={14} />
                    ) : (
                      <Battery size={17} strokeWidth={2.2} color={pct <= 20 ? "#FF9F0A" : "#FFFFFF"} />
                    )}
                    <span style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: "-0.015em", whiteSpace: "nowrap", color: "#FFFFFF" }}>
                      {txt}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: fillColor, fontVariantNumeric: "tabular-nums" }}>
                      {pct}%
                    </span>
                    {isCharging ? (
                      <ChargingBatteryGlyph pct={pct} color="#30D158" />
                    ) : (
                      <BatteryGauge pct={pct} fillColor={fillColor} />
                    )}
                  </div>
                </>
              );
            }

            if (hud.kind === "focus-on" || hud.kind === "focus-off" || hud.kind === "focus-done") {
              const isDone = hud.kind === "focus-done";
              const isOn = hud.kind === "focus-on";
              const accent = isDone ? "#30D158" : isOn ? "#BF5AF2" : "rgba(255,255,255,0.6)";
              const title = isDone
                ? tr(lang, "hud.focusDone")
                : isOn
                  ? tr(lang, "hud.focusOn")
                  : tr(lang, "hud.focusOff");
              const badge = isOn && hud.value > 0 ? `${hud.value}m` : hud.label || "";
              return (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {isDone ? (
                      <CheckCircle2 size={17} color="#30D158" />
                    ) : (
                      <AppleMoonIcon size={16} color={accent} />
                    )}
                    <span style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap" }}>{title}</span>
                  </div>
                  {badge && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: accent, fontVariantNumeric: "tabular-nums" }}>
                      {badge}
                    </span>
                  )}
                </>
              );
            }

            if (hud.kind === "quick-share") {
              return (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Share2 size={16} color="#38BDF8" />
                    <span style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap" }}>Quick Share</span>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: "#7DD3FC", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 130 }}>
                    {hud.label || ""}
                  </span>
                </>
              );
            }

            return (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {hud.kind === "brightness" ? (
                    <Sun size={16} strokeWidth={2.2} color="#FFFFFF" />
                  ) : hud.muted || hud.value === 0 ? (
                    <VolumeX size={16} strokeWidth={2.2} color="#FFFFFF" />
                  ) : (
                    <Volume2 size={16} strokeWidth={2.2} color="#FFFFFF" />
                  )}
                  <span style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
                    {hud.kind === "brightness" ? tr(lang, "hud.brightness") : tr(lang, "hud.sound")}
                  </span>
                </div>
                <div style={{ width: 82, height: 6, borderRadius: 999, background: "rgba(255,255,255,0.22)", overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${hud.muted ? 0 : Math.max(0, Math.min(100, hud.value))}%`,
                      borderRadius: 999,
                      background: "#FFFFFF",
                      transition: "width 0.08s linear",
                    }}
                  />
                </div>
              </>
            );
          })()}

          {/* --- COMPACT LIVE PILLS --- */}
          {!isHudActive && !expanded && isFocusCompact && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <AppleMoonIcon size={14} color={activeFocusMeta.color} />
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {activeFocusMeta.label}
                </span>
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: activeFocusMeta.color, fontVariantNumeric: "tabular-nums" }}>
                {focusEndsAtMs ? formatTime(focusRemainingSecs) : "ON"}
              </span>
            </>
          )}

          {/* Clean Compact Media Pill — Album Art + Waveform only (no clock/battery) */}
          {!isHudActive && !expanded && isAlcoveCompact && (
            <>
              {media?.thumbnail_data_url ? (
                <img src={media.thumbnail_data_url} alt="" style={{ width: 20, height: 20, borderRadius: 6, objectFit: "cover", flexShrink: 0 }} />
              ) : (
                <PlatformBadge platform={platform} size={15} />
              )}
              <div
                className={`alcove-eq ${isPlaying ? "" : "paused"}`}
                style={{ ["--eq-color" as string]: artColor }}
              >
                <span /><span /><span /><span /><span />
              </div>
            </>
          )}

          {/* Synchronized Karaoke Lyrics — zero right-edge clip, luminous cyan-to-white read sweep */}
          {!isHudActive && !expanded && isLyricsCompact && activeLyricInfo && (() => {
            const pct = Math.round(activeLyricInfo.pct * 1000) / 10;
            const hasOverflow = lyricOverflowPx > 2;
            const panProgress = Math.max(0, Math.min(1, (activeLyricInfo.pct - 0.14) / 0.72));
            const panPx = hasOverflow ? lyricOverflowPx * panProgress : 0;
            const maskLeft = panPx > 4 ? "transparent 0%, #000 3%" : "#000 0%";
            const maskRight = hasOverflow && lyricOverflowPx - panPx > 4 ? "#000 97%, transparent 100%" : "#000 100%";
            const mask = panPx > 4 || (hasOverflow && lyricOverflowPx - panPx > 4)
              ? `linear-gradient(90deg, ${maskLeft}, ${maskRight})`
              : undefined;
            return (
              <>
                <PlatformBadge platform={platform} size={13} />
                <div
                  ref={lyricViewportRef}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: "hidden",
                    display: "flex",
                    justifyContent: hasOverflow ? "flex-start" : "center",
                    padding: "0 4px",
                    maskImage: mask,
                    WebkitMaskImage: mask,
                  }}
                >
                  <span
                    ref={lyricTextRef}
                    key={activeLyricInfo.idx}
                    className="anim-lyric-in"
                    style={{
                      display: "inline-block",
                      whiteSpace: "nowrap",
                      paddingRight: hasOverflow ? 12 : 2,
                      fontSize: lyricFontSize,
                      fontWeight: 600,
                      letterSpacing: "-0.005em",
                      backgroundImage: `linear-gradient(90deg, ${effectiveLyricColor} 0%, #FFFFFF ${pct}%, rgba(255,255,255,0.52) ${Math.min(100, pct + 2.5)}%, rgba(255,255,255,0.52) 100%)`,
                      WebkitBackgroundClip: "text",
                      backgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      color: "transparent",
                      transform: hasOverflow ? `translateX(-${panPx.toFixed(1)}px)` : undefined,
                      transition: hasOverflow ? "transform 0.08s linear" : undefined,
                    }}
                  >
                    {activeLyricInfo.text}
                  </span>
                </div>
              </>
            );
          })()}

          {!isSsActive && !isUpdateActive && !isSocialActive && !effectiveHudActive && !expanded && !isFocusCompact && !isAlcoveCompact && !isLyricsCompact && isClockIdle && (
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: "-0.015em",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
              }}
            >
              {formatIdleClock(clockNow, format24h)}
            </div>
          )}

          {/* --- EXPANDED CUSTOMIZABLE TAB BAR WITH SLIDING PILL INDICATOR --- */}
          {expanded && (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", flexShrink: 0 }}>
              <div
                style={{
                  position: "relative",
                  display: "grid",
                  gridTemplateColumns: `repeat(${visibleTabs.length}, 1fr)`,
                  width: Math.min(expW - 24, Math.max(152, visibleTabs.length * 84)),
                  padding: 2,
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.09)",
                }}
              >
                {/* Sliding active capsule */}
                <div
                  style={{
                    position: "absolute",
                    top: 2,
                    bottom: 2,
                    left: 2,
                    width: `calc(${panePct}% - 1px)`,
                    borderRadius: 999,
                    background: tab === "focus" && focusActive ? activeFocusMeta.color : "rgba(255,255,255,0.18)",
                    transform: `translateX(${tabIdx * 100}%)`,
                    transition: turbo ? "none" : "transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), background 0.2s ease",
                    pointerEvents: "none",
                  }}
                />
                {visibleTabs.map((id) => {
                  const active = tab === id;
                  const lbl =
                    id === "media"
                      ? tr(lang, "notch.media")
                      : id === "notifs"
                        ? tr(lang, "notch.notifs")
                        : id === "focus"
                          ? tr(lang, "notch.focus")
                          : id === "quick-share"
                            ? tr(lang, "notch.quickShare")
                            : id === "notes"
                              ? lang === "id"
                                ? "Catatan"
                                : "Notes"
                              : tr(lang, "notch.calendar");
                  return (
                    <button
                      key={id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setTab(id);
                      }}
                      style={{
                        position: "relative",
                        zIndex: 1,
                        fontSize: 12.2,
                        fontWeight: active ? 700 : 600,
                        letterSpacing: "-0.01em",
                        padding: "3.5px 6px",
                        borderRadius: 999,
                        color: active ? "#FFFFFF" : "rgba(255,255,255,0.58)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        transition: "color 0.2s ease",
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* --- HORIZONTAL SLIDING CAROUSEL VIEWPORT (DYNAMIC CUSTOMIZABLE PANES) --- */}
          {expanded && (
            <div style={{ flex: 1, minHeight: 0, overflow: "hidden", position: "relative" }}>
              <div
                style={{
                  display: "flex",
                  width: `${visibleTabs.length * 100}%`,
                  height: "100%",
                  transform: `translateX(-${tabIdx * panePct}%)`,
                  transition: turbo ? "none" : "transform 0.36s cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {/* PANE: MEDIA */}
                {visibleTabs.includes("media") && (
                <div style={{ width: `${panePct}%`, flexShrink: 0, height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 6, padding: "2px 1px 0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                    {media?.thumbnail_data_url ? (
                      <img src={media.thumbnail_data_url} alt="" style={{ width: 46, height: 46, borderRadius: 11, objectFit: "cover", flexShrink: 0 }} />
                    ) : (
                      <div style={{ width: 46, height: 46, borderRadius: 11, background: "rgba(255,255,255,0.08)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <PlatformBadge platform={platform} size={20} />
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: "-0.015em", color: artColor, transition: "color 0.35s ease", textShadow: lgTextShadow ?? "0 1px 5px rgba(0,0,0,0.45)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", lineHeight: 1.25 }}>
                        {label.primary}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 500, color: useLensGlass ? "rgba(255,255,255,0.82)" : "rgba(255,255,255,0.52)", textShadow: lgTextShadow, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", marginTop: 1 }}>
                        {hasMedia ? label.secondary || platform || "Now Playing" : tr(lang, "notch.playHint")}
                      </div>
                    </div>
                    <div
                      className={`alcove-eq ${isPlaying ? "" : "paused"}`}
                      style={{ height: 14, ["--eq-color" as string]: artColor }}
                    >
                      <span /><span /><span /><span /><span />
                    </div>
                  </div>

                  {/* Interactive Scrub / Seek Bar */}
                  <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: useLensGlass ? "rgba(255,255,255,0.82)" : "rgba(255,255,255,0.52)", textShadow: lgTextShadow, width: 30, fontVariantNumeric: "tabular-nums" }}>
                      {formatTime(displayedPosition)}
                    </span>
                    <div
                      ref={scrubTrackRef}
                      onPointerDown={(e) => {
                        if (!hasMedia || durationSecs <= 1) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setScrubPct(pctFromClientX(e.clientX));
                      }}
                      onPointerMove={(e) => {
                        if (scrubPct === null) return;
                        setScrubPct(pctFromClientX(e.clientX));
                      }}
                      onPointerUp={(e) => {
                        if (scrubPct === null) return;
                        const finalPct = pctFromClientX(e.clientX);
                        setScrubPct(null);
                        commitSeekPct(finalPct);
                      }}
                      onPointerCancel={() => setScrubPct(null)}
                      style={{
                        flex: 1,
                        height: 16,
                        display: "flex",
                        alignItems: "center",
                        cursor: hasMedia && durationSecs > 1 ? "pointer" : "default",
                        touchAction: "none",
                      }}
                    >
                      <div
                        style={{
                          position: "relative",
                          width: "100%",
                          height: scrubPct !== null ? 6.5 : 4.5,
                          borderRadius: 999,
                          background: useLensGlass ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.18)",
                          transition: "height 0.14s ease",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${progress}%`,
                            borderRadius: 999,
                            background: useLensGlass ? "#FFFFFF" : "#D1D1D6",
                            transition: scrubPct !== null ? "none" : "width 0.1s linear",
                          }}
                        />
                        {hasMedia && durationSecs > 1 && scrubPct !== null && (
                          <div
                            style={{
                              position: "absolute",
                              top: "50%",
                              left: `${progress}%`,
                              width: 11,
                              height: 11,
                              borderRadius: 999,
                              background: "#FFFFFF",
                              transform: "translate(-50%, -50%)",
                              boxShadow: "0 1px 4px rgba(0,0,0,0.45)",
                            }}
                          />
                        )}
                      </div>
                    </div>
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: useLensGlass ? "rgba(255,255,255,0.82)" : "rgba(255,255,255,0.52)", textShadow: lgTextShadow, width: 36, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                      {durationSecs > 0 ? `-${formatTime(remainingSecs)}` : "0:00"}
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 12px", filter: useLensGlass ? "drop-shadow(0 1px 4px rgba(0,0,0,0.45))" : undefined }}>
                    <button className="alcove-ctrl-btn" onClick={() => setStarred((s) => !s)} style={{ width: 34, height: 32, color: starred ? "#FFD60A" : "rgba(255,255,255,0.55)" }}>
                      <Star size={17} fill={starred ? "#FFD60A" : "currentColor"} />
                    </button>
                    <button className="alcove-ctrl-btn" onClick={() => api.triggerMedia("prev").catch(() => {})} style={{ width: 38, height: 32 }}>
                      <Rewind size={19} fill="#FFFFFF" color="#FFFFFF" />
                    </button>
                    <button className="alcove-ctrl-btn" onClick={() => api.triggerMedia("toggle").catch(() => {})} style={{ width: 44, height: 34, background: "rgba(255,255,255,0.12)" }}>
                      {isPlaying ? <Pause size={18} fill="#FFFFFF" color="#FFFFFF" /> : <Play size={18} fill="#FFFFFF" color="#FFFFFF" style={{ marginLeft: 2 }} />}
                    </button>
                    <button className="alcove-ctrl-btn" onClick={() => api.triggerMedia("next").catch(() => {})} style={{ width: 38, height: 32 }}>
                      <FastForward size={19} fill="#FFFFFF" color="#FFFFFF" />
                    </button>
                    <button
                      className="alcove-ctrl-btn"
                      onClick={() => {
                        if (visibleTabs.includes("calendar")) setTab("calendar");
                        else if (visibleTabs.includes("notifs")) setTab("notifs");
                      }}
                      style={{ width: 34, height: 32, color: "rgba(255,255,255,0.58)" }}
                    >
                      <CalendarDays size={17} />
                    </button>
                  </div>
                  {/* Quick MV lyric sync offset nudge */}
                  {showLyrics && hasMedia && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        marginTop: -2,
                      }}
                    >
                      <button
                        onClick={() => api.nudgeLyricsOffset(-0.5, trackKey).catch(() => {})}
                        title={lang === "id" ? "Majukan lirik 0.5 detik" : "Shift lyrics -0.5s"}
                        style={{
                          fontSize: 9.5,
                          fontWeight: 600,
                          padding: "1.5px 7px",
                          borderRadius: 999,
                          background: "rgba(255,255,255,0.1)",
                          color: "rgba(255,255,255,0.78)",
                          cursor: "pointer",
                        }}
                      >
                        −0.5s
                      </button>
                      <button
                        onClick={() => api.resetLyricsOffset(trackKey).catch(() => {})}
                        title={lang === "id" ? "Klik untuk reset sync lagu ini" : "Click to reset track sync"}
                        style={{
                          fontSize: 9.2,
                          fontVariantNumeric: "tabular-nums",
                          color: Math.abs(effectiveLyricOffset) > 0.05 ? "#67E8F9" : "rgba(255,255,255,0.52)",
                          background: autoSyncEnabled ? "rgba(103,232,249,0.12)" : "transparent",
                          padding: "1.5px 7px",
                          borderRadius: 999,
                          minWidth: 58,
                          textAlign: "center",
                          cursor: "pointer",
                        }}
                      >
                        {autoSyncEnabled ? "Auto " : "Sync "}
                        {effectiveLyricOffset > 0
                          ? `+${effectiveLyricOffset.toFixed(1)}`
                          : effectiveLyricOffset.toFixed(1)}
                        s
                      </button>
                      <button
                        onClick={() => api.nudgeLyricsOffset(0.5, trackKey).catch(() => {})}
                        title={lang === "id" ? "Mundurkan lirik 0.5 detik" : "Shift lyrics +0.5s"}
                        style={{
                          fontSize: 9.5,
                          fontWeight: 600,
                          padding: "1.5px 7px",
                          borderRadius: 999,
                          background: "rgba(255,255,255,0.1)",
                          color: "rgba(255,255,255,0.78)",
                          cursor: "pointer",
                        }}
                      >
                        +0.5s
                      </button>
                    </div>
                  )}
                </div>
                )}

                {/* PANE: NOTIFICATION HISTORY */}
                {visibleTabs.includes("notifs") && (
                <div style={{ width: `${panePct}%`, flexShrink: 0, height: "100%", display: "flex", flexDirection: "column", gap: 6, minHeight: 0, padding: "2px 1px 0" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#FFFFFF" }}>
                      {tr(lang, "notifs.title")} ({notifHistory.length})
                    </span>
                    {notifHistory.length > 0 && (
                      <button
                        onClick={() => api.clearNotificationHistory().catch(() => {})}
                        style={{
                          fontSize: 9.8,
                          fontWeight: 600,
                          padding: "2px 8px",
                          borderRadius: 999,
                          background: "rgba(255,69,58,0.22)",
                          color: "#FF857E",
                        }}
                      >
                        {tr(lang, "notifs.clearAll")}
                      </button>
                    )}
                  </div>
                  <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4, minHeight: 0 }}>
                    {notifHistory.length === 0 ? (
                      <div
                        style={{
                          flex: 1,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10.5,
                          color: "rgba(255,255,255,0.45)",
                          border: "1px dashed rgba(255,255,255,0.14)",
                          borderRadius: 10,
                          textAlign: "center",
                          padding: 8,
                        }}
                      >
                        {tr(lang, "notifs.empty")}
                      </div>
                    ) : (
                      notifHistory.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => api.focusNotificationApp(item.app).catch(() => {})}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            padding: "5px 8px",
                            borderRadius: 9,
                            background: "rgba(255,255,255,0.08)",
                            cursor: "pointer",
                            flexShrink: 0,
                          }}
                        >
                          {item.avatar_data_url ? (
                            <img
                              src={item.avatar_data_url}
                              alt=""
                              style={{ width: 24, height: 24, borderRadius: 999, objectFit: "cover", flexShrink: 0 }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 999,
                                background: item.app === "whatsapp" ? "#25D366" : item.app === "phone" ? "#34C759" : "rgba(10,132,255,0.65)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 10,
                                fontWeight: 700,
                                color: "#FFFFFF",
                                flexShrink: 0,
                              }}
                            >
                              {(item.sender || "N").charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                              <span style={{ fontSize: 10.6, fontWeight: 700, color: "#FFFFFF", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {item.sender}
                              </span>
                              <span style={{ fontSize: 9, color: "rgba(255,255,255,0.45)", flexShrink: 0 }}>
                                {formatRelTime(item.timestamp_ms, nowMs, lang)}
                              </span>
                            </div>
                            {item.body && (
                              <div style={{ fontSize: 9.8, color: "rgba(255,255,255,0.66)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {item.body}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              api.removeNotificationHistoryItem(item.id).catch(() => {});
                            }}
                            style={{ color: "rgba(255,255,255,0.42)", padding: 2, flexShrink: 0 }}
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                )}

                {/* PANE: FOCUS MODE (Crisp Apple Crescent Moon, ZERO glow spill) */}
                {visibleTabs.includes("focus") && (
                <div style={{ width: `${panePct}%`, flexShrink: 0, height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 6, padding: "2px 1px 0" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                    {(["dnd", "work", "study"] as FocusProfile[]).map((p) => {
                      const meta = profileMeta(p);
                      const active = focusProfile === p;
                      return (
                        <button
                          key={p}
                          onClick={() => setFocusProfile(p)}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 4,
                            padding: "8px 4px",
                            borderRadius: 12,
                            background: active ? `${meta.color}26` : "rgba(255,255,255,0.06)",
                            border: active ? `1px solid ${meta.color}` : "1px solid rgba(255,255,255,0.08)",
                            color: active ? "#FFFFFF" : "rgba(255,255,255,0.62)",
                            transition: "all 0.16s ease",
                          }}
                        >
                          <span style={{ color: active ? meta.color : "rgba(255,255,255,0.65)" }}>{meta.icon}</span>
                          <span style={{ fontSize: 10, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <div style={{ display: "flex", gap: 4 }}>
                      {[0, 15, 25, 45].map((mins) => {
                        const active = focusDurationMins === mins;
                        return (
                          <button
                            key={mins}
                            disabled={focusActive}
                            onClick={() => setFocusDurationMins(mins)}
                            style={{
                              fontSize: 10.5,
                              fontWeight: 600,
                              padding: "4px 8px",
                              borderRadius: 999,
                              background: active ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.07)",
                              color: active ? "#FFFFFF" : "rgba(255,255,255,0.58)",
                              opacity: focusActive && !active ? 0.45 : 1,
                            }}
                          >
                            {mins === 0 ? "∞" : `${mins}m`}
                          </button>
                        );
                      })}
                    </div>
                    <span style={{ fontSize: 10, fontWeight: 700, color: focusActive ? activeFocusMeta.color : "rgba(255,255,255,0.45)", fontVariantNumeric: "tabular-nums" }}>
                      {focusActive
                        ? focusEndsAtMs
                          ? formatTime(focusRemainingSecs)
                          : "DND ON"
                        : tr(lang, "focus.dndHint")}
                    </span>
                  </div>

                  <button
                    onClick={toggleFocus}
                    style={{
                      width: "100%",
                      padding: "7px 12px",
                      borderRadius: 12,
                      background: focusActive ? "rgba(255,69,58,0.22)" : activeFocusMeta.color,
                      border: focusActive ? "1px solid rgba(255,69,58,0.45)" : "none",
                      color: focusActive ? "#FF857E" : "#FFFFFF",
                      fontSize: 12,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <AppleMoonIcon size={13} color={focusActive ? "#FF857E" : "#FFFFFF"} />
                    {focusActive ? tr(lang, "focus.end") : tr(lang, "focus.start")}
                  </button>
                </div>
                )}

                {/* PANE: QUICK SHARE */}
                {visibleTabs.includes("quick-share") && (
                <div style={{ width: `${panePct}%`, flexShrink: 0, height: "100%", display: "flex", flexDirection: "column", gap: 6, minHeight: 0, padding: "2px 1px 0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      onClick={() => { api.pickQuickShareFile().catch(() => {}); }}
                      style={{
                        flex: 1,
                        padding: "5px 9px",
                        borderRadius: 9,
                        background: "rgba(255,255,255,0.12)",
                        fontSize: 11,
                        fontWeight: 600,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 5,
                      }}
                    >
                      <Upload size={12} /> {tr(lang, "qs.pickFile")}
                    </button>
                    <button
                      onClick={() => {
                        api.quickShareSend(shelf[0]?.path ?? null).then((t) => showTempNotice(t)).catch(() => {});
                      }}
                      style={{
                        flex: 1,
                        padding: "5px 9px",
                        borderRadius: 9,
                        background: "#0A84FF",
                        fontSize: 11,
                        fontWeight: 600,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 5,
                      }}
                    >
                      <Share2 size={12} /> {tr(lang, "qs.openApp")}
                    </button>
                    {shelf.length > 0 && (
                      <button
                        onClick={() => api.clearShelf().catch(() => {})}
                        style={{ padding: "5px 7px", borderRadius: 9, background: "rgba(255,69,58,0.2)", color: "#FF857E" }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>

                  {qsNotice && (
                    <div style={{ fontSize: 10, color: "#7DD3FC", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {qsNotice}
                    </div>
                  )}

                  <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4, minHeight: 0 }}>
                    {shelf.length === 0 ? (
                      <div
                        style={{
                          flex: 1,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 3,
                          fontSize: 10.5,
                          color: "rgba(255,255,255,0.45)",
                          border: "1px dashed rgba(255,255,255,0.14)",
                          borderRadius: 10,
                          padding: 6,
                          textAlign: "center",
                        }}
                      >
                        <span>{tr(lang, "qs.empty")}</span>
                        <span style={{ fontSize: 9.5, color: qsStatus?.google_quick_share_path ? "#7DD3FC" : "rgba(255,255,255,0.38)" }}>
                          {qsStatus?.google_quick_share_path ? tr(lang, "qs.detected") : tr(lang, "qs.nearbyFallback")}
                        </span>
                      </div>
                    ) : (
                      shelf.map((it) => (
                        <div
                          key={it.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "4px 8px",
                            borderRadius: 8,
                            background: "#141414",
                            fontSize: 10.8,
                          }}
                        >
                          <File size={12} color="#7DD3FC" style={{ flexShrink: 0 }} />
                          <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.name}</span>
                          <span style={{ fontSize: 9.2, color: "rgba(255,255,255,0.4)" }}>{formatBytes(it.size_bytes)}</span>
                          <button onClick={() => api.quickShareSend(it.path).then((t) => showTempNotice(t)).catch(() => {})} style={{ color: "#38BDF8" }}>
                            <Send size={11.5} />
                          </button>
                          <button onClick={() => api.quickShareLanLink(it.path).then((url) => showTempNotice(`${tr(lang, "qs.linkCopied")}: ${url}`)).catch(() => {})} style={{ color: "#30D158" }}>
                            <Link2 size={12} />
                          </button>
                          <button onClick={() => api.launchApp(it.path).catch(() => {})} style={{ color: "rgba(255,255,255,0.7)" }}>
                            <FolderOpen size={11.5} />
                          </button>
                          <button onClick={() => api.removeShelfItem(it.id).catch(() => {})} style={{ color: "rgba(255,255,255,0.5)" }}>
                            <X size={11} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                )}

                {/* PANE: CALENDAR & APPOINTMENTS */}
                {visibleTabs.includes("calendar") && (
                <div style={{ width: `${panePct}%`, flexShrink: 0, height: "100%", display: "flex", gap: 9, minHeight: 0, padding: "2px 1px 0" }}>
                  {/* Left: Compact interactive month calendar */}
                  <div style={{ width: 152, flexShrink: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 2px" }}>
                      <span style={{ fontSize: 10.8, fontWeight: 700, color: "#FFFFFF" }}>{calData.labelStr}</span>
                      <div style={{ display: "flex", gap: 2 }}>
                        <button
                          onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                          style={{ padding: 2, color: "rgba(255,255,255,0.65)", borderRadius: 5 }}
                        >
                          <ChevronLeft size={12} />
                        </button>
                        <button
                          onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                          style={{ padding: 2, color: "rgba(255,255,255,0.65)", borderRadius: 5 }}
                        >
                          <ChevronRight size={12} />
                        </button>
                      </div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 1, textAlign: "center" }}>
                      {weekDays.map((wd, i) => (
                        <span key={i} style={{ fontSize: 8.5, fontWeight: 600, color: "rgba(255,255,255,0.38)" }}>
                          {wd}
                        </span>
                      ))}
                      {calData.cells.map((cell, i) => {
                        if (!cell) return <span key={`e-${i}`} />;
                        const isToday = cell.iso === todayIso;
                        const isSel = cell.iso === selectedDate;
                        const hasApt = aptDates.has(cell.iso);
                        return (
                          <button
                            key={cell.iso}
                            onClick={() => {
                              setSelectedDate(cell.iso);
                              setAddingApt(false);
                            }}
                            style={{
                              position: "relative",
                              height: 17,
                              borderRadius: 99,
                              fontSize: 9.2,
                              fontWeight: isSel || isToday ? 700 : 500,
                              color: isSel ? "#FFFFFF" : isToday ? "#38BDF8" : "rgba(255,255,255,0.8)",
                              background: isSel ? "#0A84FF" : isToday ? "rgba(56,189,248,0.16)" : "transparent",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            {cell.day}
                            {hasApt && !isSel && (
                              <span
                                style={{
                                  position: "absolute",
                                  bottom: 0.5,
                                  width: 3,
                                  height: 3,
                                  borderRadius: 99,
                                  background: "#38BDF8",
                                }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Appointments for selected date */}
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5, borderLeft: "1px solid rgba(255,255,255,0.1)", paddingLeft: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: "#FFFFFF", whiteSpace: "nowrap" }}>
                        {selectedDate === todayIso ? tr(lang, "cal.today") : formatShortDate(selectedDate, lang)}
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                        {config.notch.google_calendar_ics_url && (
                          <button
                            title={tr(lang, "gcal.syncNow")}
                            onClick={() => {
                              setGcalSyncing(true);
                              api
                                .syncGoogleCalendar()
                                .catch(() => {})
                                .finally(() => setGcalSyncing(false));
                            }}
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: 99,
                              background: "rgba(66,133,244,0.28)",
                              color: "#8AB4F8",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <RefreshCw size={10} className={gcalSyncing ? "spin-slow" : ""} />
                          </button>
                        )}
                        <button
                          onClick={() => setAddingApt((a) => !a)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 2,
                            fontSize: 9.8,
                            fontWeight: 700,
                            padding: "2px 6px",
                            borderRadius: 99,
                            background: addingApt ? "rgba(255,255,255,0.18)" : "#0A84FF",
                            color: "#FFFFFF",
                          }}
                        >
                          {addingApt ? <X size={10} /> : <Plus size={10} />}
                          {addingApt ? "" : tr(lang, "cal.newEvent")}
                        </button>
                      </div>
                    </div>

                    {addingApt ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
                        <input
                          value={aptTime}
                          onChange={(e) => setAptTime(e.target.value)}
                          placeholder="09:00"
                          style={{
                            fontSize: 10.5,
                            padding: "3px 6px",
                            borderRadius: 6,
                            background: "#16161A",
                            border: "1px solid rgba(255,255,255,0.14)",
                            color: "#FFFFFF",
                          }}
                        />
                        <input
                          value={aptTitle}
                          onChange={(e) => setAptTitle(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") submitAppointment(); }}
                          placeholder={tr(lang, "cal.titlePlaceholder")}
                          autoFocus
                          style={{
                            fontSize: 10.5,
                            padding: "4px 6px",
                            borderRadius: 6,
                            background: "#16161A",
                            border: "1px solid rgba(255,255,255,0.14)",
                            color: "#FFFFFF",
                          }}
                        />
                        <button
                          onClick={submitAppointment}
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: "4px 8px",
                            borderRadius: 7,
                            background: "#30D158",
                            color: "#000000",
                          }}
                        >
                          {tr(lang, "cal.add")}
                        </button>
                      </div>
                    ) : (
                      <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3, minHeight: 0 }}>
                        {dayAppointments.length > 0 ? (
                          dayAppointments.map((a) => (
                            <div
                              key={a.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 5,
                                padding: "3px 6px",
                                borderRadius: 6,
                                background: "rgba(255,255,255,0.07)",
                                fontSize: 10,
                              }}
                            >
                              <span style={{ fontWeight: 700, color: a.source === "google" ? "#60A5FA" : "#38BDF8", fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
                                {a.time}
                              </span>
                              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {a.title}
                              </span>
                              {a.source === "google" ? (
                                <span style={{ fontSize: 8.2, fontWeight: 700, padding: "1px 4px", borderRadius: 4, background: "rgba(66,133,244,0.28)", color: "#93C5FD", flexShrink: 0 }}>
                                  GCal
                                </span>
                              ) : (
                                <button onClick={() => api.removeAppointment(a.id).catch(() => {})} style={{ color: "rgba(255,255,255,0.45)" }}>
                                  <X size={10} />
                                </button>
                              )}
                            </div>
                          ))
                        ) : upcomingAppointments.length > 0 ? (
                          <>
                            <span style={{ fontSize: 9, fontWeight: 600, color: "rgba(255,255,255,0.38)" }}>
                              {tr(lang, "cal.upcoming")}
                            </span>
                            {upcomingAppointments.map((a) => (
                              <div
                                key={a.id}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 4,
                                  padding: "2px 5px",
                                  borderRadius: 5,
                                  background: "rgba(255,255,255,0.05)",
                                  fontSize: 9.6,
                                }}
                              >
                                <span style={{ color: "#38BDF8", fontWeight: 700, flexShrink: 0 }}>{formatShortDate(a.date, lang)}</span>
                                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.title}</span>
                              </div>
                            ))}
                          </>
                        ) : (
                          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9.8, color: "rgba(255,255,255,0.4)", textAlign: "center", padding: 4 }}>
                            {tr(lang, "cal.empty")}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                )}

                {/* PANE: STICKY NOTES */}
                {visibleTabs.includes("notes") && (() => {
                  const pal = STICKY_COLORS[noteColor] || STICKY_COLORS.yellow;
                  return (
                    <div
                      style={{
                        width: `${panePct}%`,
                        flexShrink: 0,
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                        minHeight: 0,
                        padding: "2px 1px 0",
                      }}
                    >
                      {/* Header strip: switcher pills + color dots + new/delete */}
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 3, flex: 1, minWidth: 0, overflowX: "auto" }}>
                          {stickyNotes.slice(0, 5).map((n, idx) => {
                            const np = STICKY_COLORS[n.color] || STICKY_COLORS.yellow;
                            const isAct = n.id === activeNoteId;
                            return (
                              <button
                                key={n.id}
                                onClick={() => {
                                  setActiveNoteId(n.id);
                                  setNoteText(n.text);
                                  setNoteColor(n.color || "yellow");
                                }}
                                style={{
                                  fontSize: 9.5,
                                  fontWeight: 700,
                                  padding: "2px 7px",
                                  borderRadius: 999,
                                  background: isAct ? np.bg : "rgba(255,255,255,0.08)",
                                  border: `1px solid ${isAct ? np.border : "rgba(255,255,255,0.12)"}`,
                                  color: isAct ? np.text : "rgba(255,255,255,0.68)",
                                  whiteSpace: "nowrap",
                                  maxWidth: 74,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  cursor: "pointer",
                                }}
                              >
                                {n.text.trim().slice(0, 10) || `#${idx + 1}`}
                              </button>
                            );
                          })}
                          <button
                            onClick={() => {
                              setActiveNoteId(null);
                              setNoteText("");
                              setNoteColor("yellow");
                              api
                                .saveStickyNote(null, "", "yellow")
                                .then((list) => {
                                  if (list.length > 0) setActiveNoteId(list[0].id);
                                })
                                .catch(() => {});
                            }}
                            title={lang === "id" ? "Catatan Baru" : "New Note"}
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 999,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background: "rgba(255,255,255,0.12)",
                              color: "#FFFFFF",
                              flexShrink: 0,
                              cursor: "pointer",
                            }}
                          >
                            <Plus size={11} />
                          </button>
                        </div>

                        {/* 5 pastel color dots */}
                        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                          {Object.entries(STICKY_COLORS).map(([key, c]) => (
                            <button
                              key={key}
                              onClick={() => {
                                setNoteColor(key);
                                scheduleSaveNote(activeNoteId, noteText, key);
                              }}
                              title={key}
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: 999,
                                background: c.dot,
                                border: noteColor === key ? "1.5px solid #FFFFFF" : "1px solid transparent",
                                cursor: "pointer",
                              }}
                            />
                          ))}
                        </div>

                        {activeNoteId && (
                          <button
                            onClick={() => {
                              const delId = activeNoteId;
                              setActiveNoteId(null);
                              api.deleteStickyNote(delId).catch(() => {});
                            }}
                            title={lang === "id" ? "Hapus catatan" : "Delete note"}
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 999,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background: "rgba(255,69,58,0.18)",
                              color: "#FF857E",
                              flexShrink: 0,
                              cursor: "pointer",
                            }}
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>

                      {/* Tinted sticky textarea with auto-save & focus-lock */}
                      <div
                        style={{
                          flex: 1,
                          minHeight: 0,
                          borderRadius: 12,
                          background: pal.bg,
                          border: `1px solid ${pal.border}`,
                          padding: "7px 9px",
                          display: "flex",
                          flexDirection: "column",
                          gap: 3,
                        }}
                      >
                        <textarea
                          value={noteText}
                          onFocus={() => setNoteFocused(true)}
                          onBlur={() => {
                            setNoteFocused(false);
                            if (activeNoteId || noteText.trim().length > 0) {
                              api.saveStickyNote(activeNoteId, noteText, noteColor).catch(() => {});
                            }
                          }}
                          onChange={(e) => {
                            const v = e.target.value;
                            setNoteText(v);
                            scheduleSaveNote(activeNoteId, v, noteColor);
                          }}
                          placeholder={
                            lang === "id"
                              ? "Tulis catatan cepat (tersimpan otomatis)..."
                              : "Write a sticky note (auto-saves)..."
                          }
                          style={{
                            flex: 1,
                            width: "100%",
                            resize: "none",
                            background: "transparent",
                            border: "none",
                            outline: "none",
                            color: pal.text,
                            fontSize: 11.5,
                            lineHeight: 1.4,
                            fontFamily: "inherit",
                          }}
                        />
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", opacity: 0.62, fontSize: 9 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <StickyNote size={9} />
                            {lang === "id" ? "Sticky Note" : "Sticky Note"}
                          </span>
                          <span>{lang === "id" ? "Auto-save" : "Auto-save"}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
