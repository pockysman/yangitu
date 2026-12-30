import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";

export const WindowsLogoGlyph: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 13,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={{ display: "block", flexShrink: 0 }}>
    <rect x="2.5" y="2.5" width="8.6" height="8.6" rx="1.6" />
    <rect x="12.9" y="2.5" width="8.6" height="8.6" rx="1.6" />
    <rect x="2.5" y="12.9" width="8.6" height="8.6" rx="1.6" />
    <rect x="12.9" y="12.9" width="8.6" height="8.6" rx="1.6" />
  </svg>
);

export const AppleLogoGlyph: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 14,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={{ display: "block", flexShrink: 0 }}>
    <path d="M16.36 12.69c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.68-.39 6.64 1.11 8.81.74 1.06 1.61 2.25 2.76 2.21 1.11-.04 1.53-.71 2.87-.71 1.34 0 1.72.71 2.88.69 1.19-.02 1.94-1.08 2.67-2.15.84-1.23 1.19-2.42 1.21-2.48-.03-.01-2.36-.91-2.38-3.56ZM14.17 6.2c.61-.74 1.02-1.77.91-2.8-.88.04-1.95.59-2.58 1.33-.56.65-1.06 1.7-.93 2.71.98.08 1.99-.5 2.6-1.24Z" />
  </svg>
);

/** Authentic macOS SF Symbol: moon.fill */
export const SfMoonGlyph: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 14,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={{ display: "block", flexShrink: 0 }}>
    <path d="M19.45 14.32A8.1 8.1 0 0 1 9.68 4.55a.68.68 0 0 0-.86-.85A9.38 9.38 0 1 0 20.3 15.18a.68.68 0 0 0-.85-.86Z" />
  </svg>
);

/** Authentic macOS SF Symbol: arrow.clockwise */
export const SfRestartGlyph: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 14,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", flexShrink: 0 }}>
    <path
      d="M19.2 12.6a7.2 7.2 0 1 1-2.15-5.73L19.1 8.9"
      stroke={color}
      strokeWidth="2.15"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19.35 4.4v4.65h-4.65"
      stroke={color}
      strokeWidth="2.15"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Authentic macOS SF Symbol: power */
export const SfPowerGlyph: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 14,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", flexShrink: 0 }}>
    <path
      d="M12 3.6v7.4"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M7.3 6.2a7.5 7.5 0 1 0 9.4 0"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const PowerPopoverWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";
  const isLight = config.theme === "frosted-light";
  const isLiquidGlass = config.theme === "liquid-glass";
  const isApple = config.power_pill_logo === "apple";
  const isClassic = config.power_menu_style === "classic";

  const [closing, setClosing] = useState(false);
  const mountedAtRef = useRef(Date.now());

  const smoothClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("power-popover").catch(() => {});
    }, 140);
  };

  useEffect(() => {
    mountedAtRef.current = Date.now();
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
  const rowBg = isLiquidGlass
    ? "rgba(255, 255, 255, 0.085)"
    : isLight
      ? "rgba(255, 255, 255, 0.56)"
      : "rgba(255, 255, 255, 0.075)";

  const runPower = (action: "sleep" | "restart" | "shutdown") => {
    smoothClose();
    api.runSystemAction(action).catch(() => {});
  };

  const rows = [
    {
      id: "sleep" as const,
      label: tr(lang, "power.sleep"),
      classicLabel: tr(lang, "power.sleep"),
      color: "#BF5AF2",
      icon: <SfMoonGlyph color="#BF5AF2" size={12} />,
    },
    {
      id: "restart" as const,
      label: tr(lang, "power.restart"),
      classicLabel: `${tr(lang, "power.restart")}…`,
      color: "#FF9F0A",
      icon: <SfRestartGlyph color="#FF9F0A" size={12} />,
    },
    {
      id: "shutdown" as const,
      label: tr(lang, "power.shutdown"),
      classicLabel: `${tr(lang, "power.shutdown")}…`,
      color: "#FF453A",
      icon: <SfPowerGlyph color="#FF453A" size={12} />,
    },
  ];

  return (
    <div
      className={closing ? "anim-win-close" : "anim-pop-in"}
      style={{ width: "100%", height: "100%", padding: 0 }}
    >
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={isClassic ? 11 : 15}
        style={{
          width: "100%",
          height: "100%",
          boxShadow: isLiquidGlass
            ? "inset 0 1px 0.5px rgba(255,255,255,0.68), inset 0 -1px 0.5px rgba(255,255,255,0.22), 0 18px 46px rgba(0,0,0,0.42)"
            : "0 18px 44px rgba(0,0,0,0.4)",
        }}
      >
        {isClassic ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "100%",
              height: "100%",
              padding: "5px",
              justifyContent: "center",
              gap: 1,
            }}
          >
            {rows.map((r) => (
              <button
                key={r.id}
                className="power-classic-row"
                onClick={() => runPower(r.id)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  padding: "5px 9px",
                  borderRadius: 6,
                  background: "transparent",
                  border: "none",
                  color: isLight ? "#1C1C1E" : "#FFFFFF",
                  fontSize: 11.2,
                  lineHeight: 1.25,
                  fontWeight: 500,
                  letterSpacing: "-0.01em",
                  textAlign: "left",
                  transition: "background 0.1s ease, color 0.1s ease",
                  cursor: "pointer",
                }}
              >
                {r.classicLabel}
              </button>
            ))}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "100%",
              height: "100%",
              padding: "7px",
              justifyContent: "center",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "1px 4px 2px" }}>
              {isApple ? (
                <AppleLogoGlyph color={iconColor} size={12} />
              ) : (
                <WindowsLogoGlyph color={iconColor} size={11} />
              )}
              <span className="sf-display" style={{ fontSize: 11.2, fontWeight: 700, letterSpacing: "-0.015em" }}>
                {tr(lang, "power.title")}
              </span>
            </div>

            {rows.map((r) => (
              <button
                key={r.id}
                className="power-menu-row"
                onClick={() => runPower(r.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 8px",
                  borderRadius: 9,
                  background: rowBg,
                  border: "1px solid var(--card-border)",
                  color: "var(--text-primary)",
                  fontSize: 11.2,
                  lineHeight: 1.25,
                  fontWeight: 600,
                  textAlign: "left",
                  transition: "background 0.14s ease, transform 0.12s ease",
                  cursor: "pointer",
                }}
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 6,
                    background: `${r.color}26`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {r.icon}
                </span>
                <span>{r.label}</span>
              </button>
            ))}
          </div>
        )}
      </GlassSurface>

      <style>{`
        .power-menu-row:hover {
          background: var(--tile-bg-hover) !important;
          transform: translateY(-0.5px);
        }
        .power-menu-row:active {
          transform: scale(0.97);
        }
        .power-classic-row:hover {
          background: var(--accent, #0A84FF) !important;
          color: #FFFFFF !important;
        }
        .power-classic-row:active {
          filter: brightness(0.94);
        }
      `}</style>
    </div>
  );
};
