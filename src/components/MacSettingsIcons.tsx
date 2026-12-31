import React from "react";
import type { ThemeId } from "../types";

interface GlyphProps {
  size?: number;
  color?: string;
}

/** Crisp centered macOS SF Symbol gear (true optical center 12,12) */
export const MacSettingsGearIcon: React.FC<GlyphProps> = ({ size = 14, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Zm0 2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6Z"
      fill={color}
    />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M10.45 2.5a1.1 1.1 0 0 0-1.08.88l-.33 1.64a7.7 7.7 0 0 0-1.36.56l-1.4-.93a1.1 1.1 0 0 0-1.39.14L3.79 5.89a1.1 1.1 0 0 0-.14 1.39l.93 1.4a7.7 7.7 0 0 0-.56 1.36l-1.64.33a1.1 1.1 0 0 0-.88 1.08v1.56c0 .52.37.97.88 1.08l1.64.33c.14.47.33.93.56 1.36l-.93 1.4a1.1 1.1 0 0 0 .14 1.39l1.1 1.1c.37.37.95.43 1.39.14l1.4-.93c.43.23.89.42 1.36.56l.33 1.64c.11.51.56.88 1.08.88h1.56c.52 0 .97-.37 1.08-.88l.33-1.64a7.7 7.7 0 0 0 1.36-.56l1.4.93a1.1 1.1 0 0 0 1.39-.14l1.1-1.1a1.1 1.1 0 0 0 .14-1.39l-.93-1.4c.23-.43.42-.89.56-1.36l1.64-.33a1.1 1.1 0 0 0 .88-1.08v-1.56a1.1 1.1 0 0 0-.88-1.08l-1.64-.33a7.7 7.7 0 0 0-.56-1.36l.93-1.4a1.1 1.1 0 0 0-.14-1.39l-1.1-1.1a1.1 1.1 0 0 0-1.39-.14l-1.4.93a7.7 7.7 0 0 0-1.36-.56l-.33-1.64a1.1 1.1 0 0 0-1.08-.88h-1.56Zm1.55 5.2a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6Z"
      fill={color}
    />
  </svg>
);

/** Authentic macOS Media / Dynamic Island SF-Symbol play icon (matches Photo 2) */
export const MacDynamicIslandIcon: React.FC<GlyphProps> = ({ size = 14, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <path
      d="M7.6 5.1c0-1.06 1.18-1.7 2.08-1.12l10.2 6.62c.83.54.83 1.76 0 2.3l-10.2 6.62c-.9.58-2.08-.06-2.08-1.12V5.1Z"
      fill={color}
    />
  </svg>
);

/** Authentic macOS Desktop & Dock SF-Symbol display with floating dock pill */
export const MacDesktopDockIcon: React.FC<GlyphProps> = ({ size = 14, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <rect
      x="2.5"
      y="4.5"
      width="19"
      height="15"
      rx="3.4"
      stroke={color}
      strokeWidth="1.9"
    />
    <rect x="6" y="14.2" width="12" height="3" rx="1.5" fill={color} />
    <circle cx="8.6" cy="15.7" r="0.8" fill="rgba(0,0,0,0.45)" />
    <circle cx="12" cy="15.7" r="0.8" fill="rgba(0,0,0,0.45)" />
    <circle cx="15.4" cy="15.7" r="0.8" fill="rgba(0,0,0,0.45)" />
  </svg>
);

/** Authentic macOS Control Center dual horizontal toggle sliders SF-Symbol */
export const MacControlCenterIcon: React.FC<GlyphProps> = ({ size = 14, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <rect x="3" y="4.5" width="18" height="6.2" rx="3.1" stroke={color} strokeWidth="1.75" />
    <circle cx="15.9" cy="7.6" r="2.2" fill={color} />
    <rect x="3" y="13.3" width="18" height="6.2" rx="3.1" stroke={color} strokeWidth="1.75" />
    <circle cx="8.1" cy="16.4" r="2.2" fill={color} />
  </svg>
);

/** Authentic macOS Privacy & Security solid padlock SF-Symbol (matches Photo 2) */
export const MacPrivacyShieldIcon: React.FC<GlyphProps> = ({ size = 14, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <path
      d="M7.6 10.2V7.8a4.4 4.4 0 0 1 8.8 0v2.4"
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <rect x="4.8" y="10" width="14.4" height="10.8" rx="3.1" fill={color} />
    <circle cx="12" cy="15.3" r="1.4" fill="rgba(0,0,0,0.38)" />
  </svg>
);

/** Authentic macOS System Information circular 'i' emblem */
export const MacAboutInfoIcon: React.FC<GlyphProps> = ({ size = 14, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <circle cx="12" cy="12" r="9.2" stroke={color} strokeWidth="1.9" />
    <circle cx="12" cy="7.8" r="1.3" fill={color} />
    <rect x="10.95" y="10.6" width="2.1" height="6.4" rx="1.05" fill={color} />
  </svg>
);

/** Crisp macOS Notifications red bell SF-Symbol */
export const MacNotificationsIcon: React.FC<GlyphProps> = ({ size = 14, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <path
      d="M12 3.2a5.5 5.5 0 0 0-5.5 5.5v3.2l-1.6 2.7a1 1 0 0 0 .86 1.5h12.48a1 1 0 0 0 .86-1.5l-1.6-2.7V8.7A5.5 5.5 0 0 0 12 3.2Z"
      fill={color}
    />
    <path
      d="M9.6 17.8a2.4 2.4 0 0 0 4.8 0"
      stroke={color}
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

/** Crisp macOS SF-Symbol Game Controller icon */
export const MacGamingIcon: React.FC<GlyphProps> = ({ size = 15, color = "#FFFFFF" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
    <path
      d="M7.2 6.8h9.6a4.4 4.4 0 0 1 4.2 3.1l1 3.4a3.3 3.3 0 0 1-5.4 3.4L14.8 15H9.2l-1.8 1.7a3.3 3.3 0 0 1-5.4-3.4l1-3.4A4.4 4.4 0 0 1 7.2 6.8Z"
      fill={color}
    />
    <path
      d="M8.2 9.8v3.2M6.6 11.4h3.2"
      stroke="rgba(0,0,0,0.48)"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <circle cx="15.8" cy="10.6" r="0.95" fill="rgba(0,0,0,0.48)" />
    <circle cx="17.7" cy="12.2" r="0.95" fill="rgba(0,0,0,0.48)" />
  </svg>
);

interface MacSidebarSquircleProps {
  theme: ThemeId;
  gradient: string;
  active?: boolean;
  size?: number;
  children: React.ReactNode;
}

export const MacSidebarSquircle: React.FC<MacSidebarSquircleProps> = ({
  theme,
  gradient,
  active = false,
  size = 26,
  children,
}) => {
  const isLiquidGlass = theme === "liquid-glass";
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: isLiquidGlass ? Math.round(size * 0.29) : Math.round(size * 0.27),
        background: isLiquidGlass
          ? active
            ? "rgba(255, 255, 255, 0.22)"
            : "rgba(255, 255, 255, 0.11)"
          : gradient,
        border: isLiquidGlass
          ? active
            ? "1px solid rgba(255, 255, 255, 0.34)"
            : "1px solid rgba(255, 255, 255, 0.22)"
          : "0.5px solid rgba(255, 255, 255, 0.22)",
        color: "#FFFFFF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        boxShadow: isLiquidGlass
          ? "inset 0 1px 0 rgba(255, 255, 255, 0.38), inset 0 -1px 0 rgba(255, 255, 255, 0.1), 0 2px 6px rgba(0, 0, 0, 0.18)"
          : "inset 0 1px 0 rgba(255, 255, 255, 0.38), 0 1px 3px rgba(0, 0, 0, 0.24)",
        transition: "background 0.16s ease, border-color 0.16s ease",
      }}
    >
      {children}
    </div>
  );
};
