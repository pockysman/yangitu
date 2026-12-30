import React, { useEffect, useRef, useState } from "react";
import { FolderOpen, RefreshCw } from "lucide-react";
import { api } from "../api";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";
import type { RemovableDriveInfo } from "../types";

/** Crisp authentic macOS 3D silver/white External Hard Drive icon matching user reference */
export const ExternalDriveGlyph: React.FC<{ color?: string; size?: number }> = ({
  size = 16,
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <defs>
        <linearGradient id={`ed-top-${uid}`} x1="16" y1="3" x2="16" y2="21.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#F1F4F8" />
          <stop offset="100%" stopColor="#DFE5EE" />
        </linearGradient>
        <linearGradient id={`ed-mid-${uid}`} x1="16" y1="18.5" x2="16" y2="24.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A9B0BA" />
          <stop offset="100%" stopColor="#858D99" />
        </linearGradient>
        <linearGradient id={`ed-front-${uid}`} x1="4" y1="26" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C8CFD8" />
          <stop offset="28%" stopColor="#ECEFF4" />
          <stop offset="72%" stopColor="#D7DDE6" />
          <stop offset="100%" stopColor="#B8C0CC" />
        </linearGradient>
      </defs>
      {/* Subtle outer aluminum body bevel */}
      <path
        d="M8.6 3.6h14.8c1.1 0 2 .75 2.25 1.82l2.85 16.2c.1.58.15 1.18.15 1.78v2.6a3 3 0 0 1-3 3H6.35a3 3 0 0 1-3-3v-2.6c0-.6.05-1.2.15-1.78l2.85-16.2A2.32 2.32 0 0 1 8.6 3.6Z"
        fill="#BCC4CF"
        stroke="rgba(0,0,0,0.22)"
        strokeWidth="0.6"
      />
      {/* Top white/silver glossy perspective surface */}
      <path
        d="M8.9 4.5h14.2c.78 0 1.44.54 1.62 1.3l2.42 13.7H4.86l2.42-13.7c.18-.76.84-1.3 1.62-1.3Z"
        fill={`url(#ed-top-${uid})`}
      />
      {/* Mid-grey recessed metallic band */}
      <path
        d="M4.86 19.2h22.28l.45 2.75c.06.38-.24.72-.62.72H5.03a.62.62 0 0 1-.62-.72l.45-2.75Z"
        fill={`url(#ed-mid-${uid})`}
      />
      {/* Front brushed aluminum face */}
      <path
        d="M4.3 22.8h23.4v2.9a2.3 2.3 0 0 1-2.3 2.3H6.6a2.3 2.3 0 0 1-2.3-2.3v-2.9Z"
        fill={`url(#ed-front-${uid})`}
      />
      {/* Dark horizontal front slot */}
      <rect x="7.8" y="24.85" width="16.4" height="1.35" rx="0.68" fill="#49505A" />
      {/* Subtle top edge highlight */}
      <path d="M9.4 4.8h13.2" stroke="#FFFFFF" strokeWidth="0.7" opacity="0.85" strokeLinecap="round" />
    </svg>
  );
};

const EjectGlyph: React.FC<{ color: string; size?: number }> = ({ color, size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" style={{ display: "block", flexShrink: 0 }}>
    <path d="M8 2.6L13.2 9.2H2.8L8 2.6Z" fill={color} />
    <rect x="2.8" y="11" width="10.4" height="2" rx="0.9" fill={color} />
  </svg>
);

export const UsbPopoverWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";
  const isLight = config.theme === "frosted-light";
  const isLiquidGlass = config.theme === "liquid-glass";

  const [drives, setDrives] = useState<RemovableDriveInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [ejecting, setEjecting] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [closing, setClosing] = useState(false);
  const mountedAtRef = useRef(Date.now());

  const refresh = () => {
    setLoading(true);
    api
      .listUsbDrives()
      .then((res) => setDrives(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const smoothClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("usb-popover").catch(() => {});
    }, 140);
  };

  useEffect(() => {
    mountedAtRef.current = Date.now();
    refresh();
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

  const handleEject = async (letter: string) => {
    setEjecting(letter);
    setNotice(null);
    try {
      const msg = await api.ejectUsbDrive(letter);
      setNotice({ ok: true, text: msg });
      const next = await api.listUsbDrives();
      setDrives(next);
      if (next.length === 0) {
        window.setTimeout(smoothClose, 650);
      }
    } catch (err) {
      setNotice({ ok: false, text: String(err) });
    } finally {
      setEjecting(null);
    }
  };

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
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <ExternalDriveGlyph color={iconColor} size={17} />
              <div>
                <div className="sf-display" style={{ fontSize: 14, fontWeight: 700, letterSpacing: "-0.015em" }}>
                  {tr(lang, "usb.title")}
                </div>
                <div style={{ fontSize: 10.5, color: "var(--text-secondary)" }}>
                  {tr(lang, "usb.subtitle")}
                </div>
              </div>
            </div>
            <button
              onClick={refresh}
              title="Refresh"
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: subtleBg,
                border: "1px solid var(--card-border)",
                color: iconColor,
              }}
            >
              <RefreshCw size={12} className={loading ? "spin-slow" : ""} />
            </button>
          </div>

          <div
            className="settings-scroll"
            style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: 7 }}
          >
            {drives.length === 0 && !loading ? (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  textAlign: "center",
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  padding: 16,
                  borderRadius: 12,
                  background: subtleBg,
                  border: "1px solid var(--card-border)",
                }}
              >
                {tr(lang, "usb.empty")}
              </div>
            ) : (
              drives.map((d) => {
                const used = Math.max(0, d.total_gb - d.free_gb);
                const pct = d.total_gb > 0 ? Math.min(100, Math.round((used / d.total_gb) * 100)) : 0;
                const busy = ejecting === d.letter;
                return (
                  <div
                    key={d.letter}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 7,
                      padding: "10px 11px",
                      borderRadius: 13,
                      background: subtleBg,
                      border: "1px solid var(--card-border)",
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <div
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 9,
                          background: "rgba(10,132,255,0.22)",
                          border: "1px solid rgba(10,132,255,0.38)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 11,
                          fontWeight: 700,
                          color: isLight ? "#0A58CA" : "#7DD3FC",
                          flexShrink: 0,
                        }}
                      >
                        {d.letter}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 650, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {d.label}
                        </div>
                        <div style={{ fontSize: 10.2, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                          {d.free_gb.toFixed(1)} GB {tr(lang, "usb.free")} / {d.total_gb.toFixed(1)} GB
                          {d.fs_name ? ` • ${d.fs_name}` : ""}
                        </div>
                      </div>
                    </div>

                    <div style={{ height: 4, borderRadius: 99, background: "var(--slider-track)", overflow: "hidden" }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${pct}%`,
                          borderRadius: 99,
                          background: pct > 90 ? "#FF453A" : "var(--accent)",
                        }}
                      />
                    </div>

                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="glass-pill-btn"
                        style={{ flex: 1, justifyContent: "center", fontSize: 11, padding: "5px 8px" }}
                        onClick={() => api.openUsbDrive(d.letter).catch(() => {})}
                      >
                        <FolderOpen size={11.5} /> {tr(lang, "usb.open")}
                      </button>
                      <button
                        disabled={busy}
                        className="glass-pill-btn active"
                        style={{
                          flex: 1,
                          justifyContent: "center",
                          fontSize: 11,
                          padding: "5px 8px",
                          background: "rgba(255, 159, 10, 0.88)",
                          color: "#000000",
                          fontWeight: 700,
                          border: "none",
                        }}
                        onClick={() => handleEject(d.letter)}
                      >
                        <EjectGlyph color="#000000" size={11} />
                        {busy ? "…" : tr(lang, "usb.eject")}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {notice && (
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "6px 10px",
                borderRadius: 9,
                textAlign: "center",
                background: notice.ok ? "rgba(48,209,88,0.18)" : "rgba(255,69,58,0.18)",
                color: notice.ok ? "#7CFF9B" : "#FF857E",
              }}
            >
              {notice.text}
            </div>
          )}
        </div>
      </GlassSurface>
    </div>
  );
};
