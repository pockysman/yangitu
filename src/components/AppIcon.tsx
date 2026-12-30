import React, { useEffect, useState } from "react";
import { api } from "../api";

interface AppIconProps {
  name: string;
  path: string;
  kind?: string;
  finderIconStyle?: string;
  dataUrl?: string | null;
  size?: number;
  trashCount?: number;
}

const iconMemo = new Map<string, string | null>();

// Load all authentic SVG icons from vinceliuice/WhiteSur-icon-theme bundled in src/assets/whitesur/
const whitesurModules = import.meta.glob<string>("../assets/whitesur/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

const WHITESUR: Record<string, string> = {};
for (const [filepath, url] of Object.entries(whitesurModules)) {
  const filename = filepath.split("/").pop()?.replace(/\.svg$/i, "").toLowerCase();
  if (filename) {
    WHITESUR[filename] = url;
  }
}

function resolveWhiteSurIcon(
  name: string,
  path: string,
  kind: string,
  trashCount: number,
  finderIconStyle: string = "finder"
): string | null {
  const n = (name || "").toLowerCase();
  const p = (path || "").toLowerCase();
  const k = (kind || "").toLowerCase();

  // Built-in shell icons
  if (k === "builtin-finder" || (p.endsWith("explorer.exe") && n === "finder") || n === "finder" || n === "file explorer") {
    if (finderIconStyle === "windows") return null; // Fall back to native explorer.exe icon
    if (finderIconStyle === "blue-folder") return WHITESUR["blue-folder"] ?? WHITESUR["finder"] ?? null;
    return WHITESUR["finder"] ?? null;
  }
  if (p === "spotlight:apps" || n === "launchpad") {
    return WHITESUR["launchpad"] ?? null;
  }
  if (p === "builtin:settings" || n === "settings" || n === "yangitu settings") {
    return WHITESUR["settings"] ?? null;
  }
  if (p === "builtin:trash" || n === "trash" || n === "recycle bin") {
    return (trashCount > 0 ? WHITESUR["trash-full"] : WHITESUR["trash"]) ?? WHITESUR["trash"] ?? null;
  }
  if (
    n === "terminal" ||
    n === "windows terminal" ||
    n === "powershell" ||
    n === "command prompt" ||
    p.endsWith("\\wt.exe") ||
    p.endsWith("\\windowsterminal.exe") ||
    p.endsWith("\\powershell.exe") ||
    p.endsWith("\\pwsh.exe") ||
    p.endsWith("\\cmd.exe")
  ) {
    return WHITESUR["terminal"] ?? null;
  }
  if (n === "notes" || n === "notepad" || p.endsWith("\\notepad.exe")) {
    return WHITESUR["notes"] ?? null;
  }
  if (n === "calculator" || p.endsWith("\\calc.exe") || p.includes("calculator")) {
    return WHITESUR["calculator"] ?? null;
  }
  if (n === "spotlight" || n === "search") {
    return WHITESUR["spotlight"] ?? null;
  }

  // Popular desktop apps mapped to WhiteSur-icon-theme SVGs
  if (n.includes("chrome") || p.endsWith("\\chrome.exe")) return WHITESUR["chrome"] ?? null;
  if (n === "edge" || n.includes("microsoft edge") || p.endsWith("\\msedge.exe")) return WHITESUR["edge"] ?? null;
  if (n.includes("brave") || p.endsWith("\\brave.exe")) return WHITESUR["brave"] ?? null;
  if (n.includes("firefox") || p.endsWith("\\firefox.exe")) return WHITESUR["firefox"] ?? null;
  if (n.includes("opera") || p.endsWith("\\opera.exe")) return WHITESUR["opera"] ?? null;
  if (n.includes("vs code") || n.includes("visual studio code") || p.endsWith("\\code.exe")) return WHITESUR["vscode"] ?? null;
  if (n.includes("antigravity") || p.includes("antigravity")) return WHITESUR["antigravity"] ?? null;
  if (n.includes("spotify") || p.includes("spotify.exe")) return WHITESUR["spotify"] ?? null;
  if (n.includes("discord") || p.includes("discord")) return WHITESUR["discord"] ?? null;
  if (n.includes("telegram") || p.includes("telegram")) return WHITESUR["telegram"] ?? null;
  if (n.includes("whatsapp") || p.includes("whatsapp")) return WHITESUR["whatsapp"] ?? null;
  if (n.includes("slack") || p.includes("slack.exe")) return WHITESUR["slack"] ?? null;
  if (n.includes("obsidian") || p.includes("obsidian")) return WHITESUR["obsidian"] ?? null;
  if (n.includes("notion") || p.includes("notion")) return WHITESUR["notion"] ?? null;
  if (n.includes("vlc") || p.endsWith("\\vlc.exe")) return WHITESUR["vlc"] ?? null;
  if (n === "obs" || n.includes("obs studio") || p.includes("obs64.exe")) return WHITESUR["obs"] ?? null;
  if (n.includes("steam") || p.endsWith("\\steam.exe")) return WHITESUR["steam"] ?? null;
  if (n.includes("figma") || p.includes("figma")) return WHITESUR["figma"] ?? null;
  if (n.includes("youtube music") || p.includes("ytmusic")) return WHITESUR["youtube-music"] ?? null;
  if (n.includes("youtube")) return WHITESUR["youtube"] ?? null;
  if (n.includes("zoom") || p.endsWith("\\zoom.exe")) return WHITESUR["zoom"] ?? null;
  if (n.includes("postman") || p.includes("postman")) return WHITESUR["postman"] ?? null;
  if (n.includes("blender") || p.endsWith("\\blender.exe")) return WHITESUR["blender"] ?? null;
  if (n.includes("gimp") || p.includes("gimp")) return WHITESUR["gimp"] ?? null;
  if (n.includes("calendar")) return WHITESUR["calendar"] ?? null;
  if (n.includes("mail") || n.includes("outlook")) return WHITESUR["mail"] ?? null;
  if (n.includes("music")) return WHITESUR["music"] ?? null;

  return null;
}

export const AppIcon: React.FC<AppIconProps> = ({
  name,
  path,
  kind = "app",
  finderIconStyle = "finder",
  dataUrl,
  size = 48,
  trashCount = 0,
}) => {
  const whiteSurUrl = resolveWhiteSurIcon(name, path, kind, trashCount, finderIconStyle);
  const [src, setSrc] = useState<string | null>(dataUrl ?? null);

  useEffect(() => {
    if (whiteSurUrl) return;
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
  }, [path, dataUrl, whiteSurUrl]);

  const dim = { width: size, height: size, borderRadius: size * 0.225 };
  const dropShadow = "drop-shadow(0 3px 6px rgba(0,0,0,0.3))";

  if (whiteSurUrl) {
    return (
      <img
        src={whiteSurUrl}
        alt={name}
        draggable={false}
        style={{
          width: size,
          height: size,
          display: "block",
          objectFit: "contain",
          filter: dropShadow,
        }}
      />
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
          filter: dropShadow,
        }}
      >
        <img
          src={src}
          alt={name}
          draggable={false}
          style={{ width: size * 0.94, height: size * 0.94, objectFit: "contain" }}
        />
      </div>
    );
  }

  const initial = (name.trim()[0] || "A").toUpperCase();
  const hue = (name.split("").reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360;
  return (
    <div
      style={{
        ...dim,
        background: `linear-gradient(155deg, hsl(${hue}, 82%, 62%), hsl(${(hue + 26) % 360}, 78%, 44%))`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.44,
        fontWeight: 700,
        color: "#fff",
        border: "1px solid rgba(255,255,255,0.38)",
        boxShadow: "0 3px 8px rgba(0,0,0,0.28)",
      }}
    >
      {initial}
    </div>
  );
};
