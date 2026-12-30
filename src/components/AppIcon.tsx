import React, { useEffect, useState } from "react";
import { api } from "../api";

interface AppIconProps {
  name: string;
  path: string;
  kind?: string;
  dataUrl?: string | null;
  size?: number;
  trashCount?: number;
}

const iconMemo = new Map<string, string | null>();

export const AppIcon: React.FC<AppIconProps> = ({
  name,
  path,
  kind = "app",
  dataUrl,
  size = 48,
  trashCount = 0,
}) => {
  const [src, setSrc] = useState<string | null>(dataUrl ?? null);

  const lower = `${kind}:${name}:${path}`.toLowerCase();
  const isFinder = lower.includes("builtin-finder") || (path.toLowerCase().endsWith("explorer.exe") && name.toLowerCase() === "finder");
  const isLaunchpad = path === "spotlight:apps" || name.toLowerCase() === "launchpad";
  const isSettings = path === "builtin:settings" || name.toLowerCase() === "settings";
  const isTrash = path === "builtin:trash";
  const isTerminal =
    name.toLowerCase() === "terminal" ||
    path.toLowerCase().endsWith("\\wt.exe") ||
    path.toLowerCase().endsWith("\\windowsterminal.exe");
  const isNotes =
    name.toLowerCase() === "notes" ||
    path.toLowerCase().endsWith("\\notepad.exe");
  const isCalc =
    name.toLowerCase() === "calculator" ||
    path.toLowerCase().endsWith("\\calc.exe");
  const isDiscord =
    name.toLowerCase() === "discord" &&
    path.toLowerCase().endsWith("\\update.exe");

  useEffect(() => {
    if (
      isFinder ||
      isLaunchpad ||
      isSettings ||
      isTrash ||
      isTerminal ||
      isNotes ||
      isCalc ||
      isDiscord
    )
      return;
    if (dataUrl) {
      setSrc(dataUrl);
      return;
    }
    if (!path) return;
    const key = path.toLowerCase();
    if (iconMemo.has(key)) {
      setSrc(iconMemo.get(key) ?? null);
      return;
    }
    let alive = true;
    api
      .getAppIcon(path)
      .then((res) => {
        iconMemo.set(key, res);
        if (alive) setSrc(res);
      })
      .catch(() => {
        iconMemo.set(key, null);
      });
    return () => {
      alive = false;
    };
  }, [path, dataUrl, isFinder, isLaunchpad, isSettings, isTrash, isTerminal, isNotes, isCalc, isDiscord]);

  const dim = { width: size, height: size, borderRadius: size * 0.24 };

  // Handcrafted macOS 26 Tahoe Finder icon
  if (isFinder) {
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="finderBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#65D0FF" />
            <stop offset="55%" stopColor="#1C8EFF" />
            <stop offset="100%" stopColor="#0A59DC" />
          </linearGradient>
          <linearGradient id="finderFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8FBFF" />
            <stop offset="100%" stopColor="#CFE6FF" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#finderBg)" />
        <path
          d="M34 2H47C55.3 2 62 8.7 62 17V47C62 55.3 55.3 62 47 62H31C30 48 30 34 34 2Z"
          fill="url(#finderFace)"
          opacity="0.95"
        />
        <path d="M2 2.5C2 2.5 22 2 34 2C30 14 28 24 27 33H33C31 44 30.5 53 31 62H17" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        <rect x="19" y="19" width="4" height="9" rx="2" fill="#182235" />
        <rect x="41" y="19" width="4" height="9" rx="2" fill="#182235" />
        <path d="M18 42C24 49.5 40 49.5 46 42" fill="none" stroke="#182235" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
      </svg>
    );
  }

  // Handcrafted macOS 26 Tahoe Launchpad icon
  if (isLaunchpad) {
    const tiles = [
      ["#FF6B6B", "#FF3B30"],
      ["#FFD166", "#FF9500"],
      ["#6EE7B7", "#34C759"],
      ["#60A5FA", "#0A84FF"],
      ["#A78BFA", "#5856D6"],
      ["#F472B6", "#FF2D55"],
      ["#38BDF8", "#00B4D8"],
      ["#FDBA74", "#F97316"],
      ["#86EFAC", "#22C55E"],
    ];
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="lpBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(48,54,74,0.92)" />
            <stop offset="100%" stopColor="rgba(22,26,38,0.96)" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#lpBg)" />
        {tiles.map(([c1, c2], idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const x = 11 + col * 15;
          const y = 11 + row * 15;
          return (
            <rect
              key={idx}
              x={x}
              y={y}
              width="12"
              height="12"
              rx="3.6"
              fill={c2}
              stroke={c1}
              strokeWidth="0.6"
            />
          );
        })}
        <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
      </svg>
    );
  }

  // Handcrafted macOS 26 Tahoe Terminal icon
  if (isTerminal) {
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="termBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#323846" />
            <stop offset="100%" stopColor="#141820" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#termBg)" />
        <path d="M16 23L27 32L16 41" fill="none" stroke="#F8FAFC" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="31" y1="41" x2="46" y2="41" stroke="#38BDF8" strokeWidth="4.4" strokeLinecap="round" />
        <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
      </svg>
    );
  }

  // Handcrafted macOS 26 Tahoe Notes icon
  if (isNotes) {
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="noteTop" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE168" />
            <stop offset="100%" stopColor="#F6B91E" />
          </linearGradient>
          <clipPath id="noteClip">
            <rect x="2" y="2" width="60" height="60" rx="15" />
          </clipPath>
        </defs>
        <g clipPath="url(#noteClip)">
          <rect x="2" y="2" width="60" height="60" fill="#FCFBF7" />
          <rect x="2" y="2" width="60" height="19" fill="url(#noteTop)" />
          <line x1="12" y1="30" x2="52" y2="30" stroke="rgba(0,0,0,0.12)" strokeWidth="2" strokeLinecap="round" />
          <line x1="12" y1="40" x2="52" y2="40" stroke="rgba(0,0,0,0.12)" strokeWidth="2" strokeLinecap="round" />
          <line x1="12" y1="50" x2="38" y2="50" stroke="rgba(0,0,0,0.12)" strokeWidth="2" strokeLinecap="round" />
        </g>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" />
      </svg>
    );
  }

  // Handcrafted macOS 26 Tahoe Calculator icon
  if (isCalc) {
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="calcBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#43464E" />
            <stop offset="100%" stopColor="#1E2026" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#calcBg)" />
        <rect x="11" y="10" width="42" height="14" rx="4" fill="#0F1115" />
        <text x="48" y="21" textAnchor="end" fontSize="11" fontWeight="700" fill="#E5E7EB" fontFamily="monospace">26</text>
        <circle cx="18" cy="34" r="5" fill="#63666E" />
        <circle cx="32" cy="34" r="5" fill="#63666E" />
        <circle cx="46" cy="34" r="5" fill="#FF9F0A" />
        <circle cx="18" cy="48" r="5" fill="#63666E" />
        <circle cx="32" cy="48" r="5" fill="#63666E" />
        <circle cx="46" cy="48" r="5" fill="#FF9F0A" />
        <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
      </svg>
    );
  }

  // Handcrafted Discord squircle (since Discord's Update.exe stub has a generic icon)
  if (isDiscord) {
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="discBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7289FF" />
            <stop offset="100%" stopColor="#5865F2" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#discBg)" />
        <path
          d="M44.5 22.2A24 24 0 0 0 38.6 20.4l-.8 1.6a21.5 21.5 0 0 0-11.6 0l-.8-1.6a24 24 0 0 0-5.9 1.8C15.8 27.6 14.8 32.9 15.3 38.1a24.3 24.3 0 0 0 7.2 3.7l1.5-2.1a15.7 15.7 0 0 1-2.4-1.2l.6-.5a17.2 17.2 0 0 0 19.6 0l.6.5c-.8.4-1.6.8-2.4 1.2l1.5 2.1a24.3 24.3 0 0 0 7.2-3.7c.6-6-.9-11.2-4.2-15.9ZM26.5 34.8c-1.4 0-2.6-1.3-2.6-2.9s1.1-2.9 2.6-2.9 2.6 1.3 2.6 2.9-1.1 2.9-2.6 2.9Zm11 0c-1.4 0-2.6-1.3-2.6-2.9s1.1-2.9 2.6-2.9 2.6 1.3 2.6 2.9-1.1 2.9-2.6 2.9Z"
          fill="#FFFFFF"
        />
        <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
      </svg>
    );
  }

  // Handcrafted macOS System Settings icon
  if (isSettings) {
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="setBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9FA6B5" />
            <stop offset="100%" stopColor="#5D6472" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#setBg)" />
        <circle cx="32" cy="32" r="18" fill="none" stroke="#E7ECF5" strokeWidth="6" strokeDasharray="6 5.2" />
        <circle cx="32" cy="32" r="12.5" fill="#2A303D" stroke="#DCE3EE" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="5.5" fill="#0A84FF" opacity="0.85" />
        <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" />
      </svg>
    );
  }

  // Handcrafted macOS Glass Trash / Recycle Bin icon
  if (isTrash) {
    const full = trashCount > 0;
    return (
      <svg viewBox="0 0 64 64" style={{ width: size, height: size, display: "block" }}>
        <defs>
          <linearGradient id="binBody" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(220,230,248,0.82)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.92)" />
            <stop offset="100%" stopColor="rgba(180,192,216,0.78)" />
          </linearGradient>
        </defs>
        {full && (
          <>
            <polygon points="20,18 28,10 38,16 32,24" fill="#E8EEF8" stroke="rgba(0,0,0,0.12)" strokeWidth="1" />
            <polygon points="34,15 44,12 46,22 36,24" fill="#CFE2FF" stroke="rgba(0,0,0,0.1)" strokeWidth="1" />
          </>
        )}
        <path
          d="M15 17H49L45 55C44.7 57.3 42.8 59 40.5 59H23.5C21.2 59 19.3 57.3 19 55L15 17Z"
          fill="url(#binBody)"
          stroke="rgba(255,255,255,0.7)"
          strokeWidth="1.2"
        />
        <ellipse cx="32" cy="17" rx="17" ry="4" fill="rgba(160,175,200,0.55)" stroke="rgba(255,255,255,0.85)" strokeWidth="1" />
        <line x1="25" y1="26" x2="26.5" y2="51" stroke="rgba(60,74,98,0.28)" strokeWidth="2" strokeLinecap="round" />
        <line x1="32" y1="26" x2="32" y2="51" stroke="rgba(60,74,98,0.28)" strokeWidth="2" strokeLinecap="round" />
        <line x1="39" y1="26" x2="37.5" y2="51" stroke="rgba(60,74,98,0.28)" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (src) {
    return (
      <div
        style={{
          ...dim,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.32))",
        }}
      >
        <img
          src={src}
          alt={name}
          draggable={false}
          style={{ width: size * 0.92, height: size * 0.92, objectFit: "contain" }}
        />
      </div>
    );
  }

  // Fallback stylish monogram squircle
  const initial = (name.trim()[0] || "A").toUpperCase();
  const hue = (name.split("").reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360;
  return (
    <div
      style={{
        ...dim,
        background: `linear-gradient(145deg, hsl(${hue}, 82%, 62%), hsl(${(hue + 28) % 360}, 78%, 44%))`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.44,
        fontWeight: 700,
        color: "#fff",
        border: "1px solid rgba(255,255,255,0.38)",
        boxShadow: "0 4px 12px rgba(0,0,0,0.28)",
      }}
    >
      {initial}
    </div>
  );
};
