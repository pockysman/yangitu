import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "..", "src", "assets", "whitesur");
fs.mkdirSync(outDir, { recursive: true });

const BASE =
  "https://raw.githubusercontent.com/vinceliuice/WhiteSur-icon-theme/master";

const ICONS = {
  "finder.svg": "src/apps/scalable/file-manager.svg",
  "launchpad.svg": "src/apps/scalable/view-app-grid.svg",
  "terminal.svg": "src/apps/scalable/terminal.svg",
  "notes.svg": "src/apps/scalable/accessories-text-editor.svg",
  "calculator.svg": "src/apps/scalable/calc.svg",
  "settings.svg": "src/apps/scalable/preferences-system.svg",
  "trash.svg": "src/places/scalable/user-trash.svg",
  "trash-full.svg": "src/places/scalable/user-trash-full.svg",
  "spotlight.svg": "src/apps/scalable/preferences-system-search.svg",
  "chrome.svg": "src/apps/scalable/google-chrome.svg",
  "edge.svg": "src/apps/scalable/microsoft-edge.svg",
  "brave.svg": "src/apps/scalable/brave.svg",
  "firefox.svg": "src/apps/scalable/firefox.svg",
  "opera.svg": "src/apps/scalable/opera.svg",
  "vscode.svg": "src/apps/scalable/visual-studio-code.svg",
  "antigravity.svg": "src/apps/scalable/antigravity.svg",
  "spotify.svg": "src/apps/scalable/spotify-client.svg",
  "discord.svg": "src/apps/scalable/discord.svg",
  "telegram.svg": "src/apps/scalable/telegram.svg",
  "whatsapp.svg": "src/apps/scalable/whatsapp.svg",
  "slack.svg": "src/apps/scalable/slack.svg",
  "notion.svg": "src/apps/scalable/notion.svg",
  "vlc.svg": "src/apps/scalable/vlc.svg",
  "obs.svg": "src/apps/scalable/obs.svg",
  "obsidian.svg": "src/apps/scalable/obsidian.svg",
  "steam.svg": "src/apps/scalable/steam.svg",
  "figma.svg": "src/apps/scalable/figma.svg",
  "youtube.svg": "src/apps/scalable/youtube.svg",
  "youtube-music.svg": "src/apps/scalable/youtube-music-desktop-app.svg",
  "zoom.svg": "src/apps/scalable/Zoom.svg",
  "postman.svg": "src/apps/scalable/postman.svg",
  "blender.svg": "src/apps/scalable/blender.svg",
  "gimp.svg": "src/apps/scalable/gimp.svg",
  "calendar.svg": "src/apps/scalable/calendar.svg",
  "mail.svg": "src/apps/scalable/internet-mail.svg",
  "music.svg": "src/apps/scalable/gnome-music.svg",
};

async function fetchOne(localName, remotePath) {
  const url = `${BASE}/${remotePath}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Yangitu-Icon-Fetcher/1.5.0" },
  });
  if (!res.ok) {
    throw new Error(`${localName}: HTTP ${res.status} (${url})`);
  }
  const svg = await res.text();
  if (!svg.includes("<svg")) {
    throw new Error(`${localName}: invalid SVG content`);
  }
  fs.writeFileSync(path.join(outDir, localName), svg, "utf8");
  return svg.length;
}

const entries = Object.entries(ICONS);
let ok = 0;
const failed = [];

for (let i = 0; i < entries.length; i += 6) {
  const batch = entries.slice(i, i + 6);
  const results = await Promise.allSettled(
    batch.map(([local, remote]) => fetchOne(local, remote))
  );
  results.forEach((r, idx) => {
    const [local] = batch[idx];
    if (r.status === "fulfilled") {
      ok++;
      console.log(`OK  ${local} (${r.value} bytes)`);
    } else {
      failed.push(r.reason?.message || local);
      console.error(`ERR ${r.reason?.message || local}`);
    }
  });
}

console.log(`\nFetched ${ok}/${entries.length} WhiteSur SVGs into ${outDir}`);
if (failed.length > 0) {
  console.error("Failed:", failed);
  process.exitCode = 1;
}
