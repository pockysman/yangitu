// Pure Node generator for Apple-style macOS 26 Tahoe Liquid Glass Yangitu app icon (PNG + ICO).
// Zero external dependencies.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const outDir = path.resolve("src-tauri/icons");
fs.mkdirSync(outDir, { recursive: true });

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
function squircleSDF(px, py, half) {
  const x = Math.abs(px) / half;
  const y = Math.abs(py) / half;
  const p = 4.9;
  return (Math.pow(Math.pow(x, p) + Math.pow(y, p), 1 / p) - 1) * half;
}

// Apple-style metallic-beveled Tahoe Liquid Glass squircle icon
function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outer = size * 0.445;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x - cx;
      const py = y - cy;
      const nx = px / outer;
      const ny = py / outer;
      const d = squircleSDF(px, py, outer);
      const aa = 1 - smoothstep(-0.85, 0.85, d);
      if (aa <= 0.001) continue;

      // Subtle Apple anodized blue-silver liquid base
      const vGrad = clamp((ny + 1) * 0.5);
      let r = 20 + 18 * (1 - vGrad);
      let g = 112 + 86 * (1 - vGrad);
      let b = 238 + 14 * (1 - vGrad);

      // Deep Tahoe ocean bottom half
      const deep = smoothstep(0.1, 0.95, ny);
      r = r * (1 - deep * 0.55) + 10 * (deep * 0.55);
      g = g * (1 - deep * 0.5) + 52 * (deep * 0.5);
      b = b * (1 - deep * 0.35) + 148 * (deep * 0.35);

      // Layered Apple Tahoe cyan/aqua top aurora
      const aqua = Math.exp(-Math.pow(nx + 0.15, 2) * 1.9 - Math.pow(ny + 0.52, 2) * 2.2);
      r += aqua * 48;
      g += aqua * 110;
      b += aqua * 68;

      // Subtle inner frosted pill (evoking Dock + Island)
      const islandD = Math.hypot((nx * 1.0) / 0.36, (ny + 0.42) / 0.095) - 1;
      const islandA = 1 - smoothstep(-0.18, 0.18, islandD);
      r = r * (1 - islandA * 0.94) + 10 * (islandA * 0.94);
      g = g * (1 - islandA * 0.94) + 10 * (islandA * 0.94);
      b = b * (1 - islandA * 0.94) + 12 * (islandA * 0.94);

      // Translucent bottom glass dock shelf inside icon
      const dx = Math.abs(nx) - 0.54;
      const dy = Math.abs(ny - 0.42) - 0.12;
      const dockD = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 0.1;
      const dockA = (1 - smoothstep(-0.08, 0.08, dockD)) * 0.72;
      r = r * (1 - dockA) + 245 * dockA;
      g = g * (1 - dockA) + 250 * dockA;
      b = b * (1 - dockA) + 255 * dockA;

      // Crisp specular top edge arc & silver rim bevel
      const rim = Math.exp(-Math.pow((d + size * 0.018) / (size * 0.02 + 0.6), 2));
      const rimLight = clamp((-ny * 0.8 + 0.45));
      const rimAmt = rim * (0.26 + 0.58 * rimLight);
      r = r * (1 - rimAmt) + 255 * rimAmt;
      g = g * (1 - rimAmt) + 255 * rimAmt;
      b = b * (1 - rimAmt) + 255 * rimAmt;

      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(clamp(r / 255) * 255);
      buf[idx + 1] = Math.round(clamp(g / 255) * 255);
      buf[idx + 2] = Math.round(clamp(b / 255) * 255);
      buf[idx + 3] = Math.round(aa * 255);
    }
  }
  return encodePNG(size, size, buf);
}

function encodeICO(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + 16 * entries.length;
  entries.forEach(({ size, png }, i) => {
    const b = i * 16;
    dir[b] = size >= 256 ? 0 : size;
    dir[b + 1] = size >= 256 ? 0 : size;
    dir.writeUInt16LE(1, b + 4);
    dir.writeUInt16LE(32, b + 6);
    dir.writeUInt32LE(png.length, b + 8);
    dir.writeUInt32LE(offset, b + 12);
    offset += png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

const p16 = renderIcon(16);
const p32 = renderIcon(32);
const p48 = renderIcon(48);
const p64 = renderIcon(64);
const p128 = renderIcon(128);
const p256 = renderIcon(256);

fs.writeFileSync(path.join(outDir, "32x32.png"), p32);
fs.writeFileSync(path.join(outDir, "128x128.png"), p128);
fs.writeFileSync(path.join(outDir, "128x128@2x.png"), p256);
fs.writeFileSync(path.join(outDir, "icon.png"), p256);
fs.writeFileSync(
  path.join(outDir, "icon.ico"),
  encodeICO([
    { size: 16, png: p16 },
    { size: 32, png: p32 },
    { size: 48, png: p48 },
    { size: 64, png: p64 },
    { size: 128, png: p128 },
    { size: 256, png: p256 },
  ])
);
console.log("Generated Apple-style Yangitu icons in", outDir);
