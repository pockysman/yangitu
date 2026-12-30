// Pure Node generator for macOS 26 Tahoe Liquid Glass Yangitu icons (PNG + ICO).
// Zero external dependencies.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const outDir = path.resolve("src-tauri/icons");
fs.mkdirSync(outDir, { recursive: true });

// CRC32 helper for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// macOS squircle signed distance approximation (superellipse p = 4.6)
function squircleSDF(px, py, halfSize) {
  const x = Math.abs(px) / halfSize;
  const y = Math.abs(py) / halfSize;
  const p = 4.6;
  const d = Math.pow(Math.pow(x, p) + Math.pow(y, p), 1 / p);
  return (d - 1) * halfSize;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const half = size * 0.44;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x - cx;
      const py = y - cy;
      const nx = px / half; // -1..1
      const ny = py / half;

      const dist = squircleSDF(px, py, half);
      const aa = 1.0 - smoothstep(-0.9, 0.9, dist);
      if (aa <= 0.001) {
        continue;
      }

      // Tahoe aurora glass base gradient
      const tDiag = clamp((nx + ny) * 0.5 + 0.5);
      const tRad = clamp(Math.hypot(nx + 0.25, ny + 0.35));

      let r = 14 + 44 * (1 - tDiag) + 120 * Math.pow(1 - tRad, 2.2) * 0.45;
      let g = 108 + 115 * (1 - tDiag) + 60 * Math.pow(1 - tRad, 2.0) * 0.5;
      let b = 235 + 20 * (1 - tDiag);

      // Warm magenta-violet liquid caustic bottom-right
      const c2 = Math.exp(-Math.pow(nx - 0.45, 2) * 2.2 - Math.pow(ny - 0.48, 2) * 2.0);
      r += c2 * 135;
      g += c2 * 15;
      b += c2 * 85;

      // Cyan liquid caustic top-right
      const c3 = Math.exp(-Math.pow(nx - 0.38, 2) * 2.8 - Math.pow(ny + 0.42, 2) * 2.5);
      r += c3 * 20;
      g += c3 * 125;
      b += c3 * 110;

      // Inner luminous Tahoe orb / liquid glass lens (4-point soft sparkle ring)
      const rad = Math.hypot(nx, ny);
      const ring = Math.exp(-Math.pow((rad - 0.43) / 0.11, 2));
      r += ring * 78;
      g += ring * 88;
      b += ring * 98;

      // Specular glass crescent at top-left
      const topGloss = smoothstep(0.0, -0.85, ny) * smoothstep(0.9, 0.2, Math.abs(nx));
      const spec = topGloss * 0.34;
      r = r * (1 - spec) + 255 * spec;
      g = g * (1 - spec) + 255 * spec;
      b = b * (1 - spec) + 255 * spec;

      // Inner 4-pointed star / Yangitu spark
      const sx = Math.abs(nx);
      const sy = Math.abs(ny);
      const star =
        smoothstep(0.32, 0.0, Math.pow(sx, 0.55) + Math.pow(sy, 0.55)) * 0.95;
      r = r * (1 - star) + 255 * star;
      g = g * (1 - star) + 255 * star;
      b = b * (1 - star) + 255 * star;

      // Glass rim bevel highlight
      const rim = Math.exp(-Math.pow((dist + 1.2) / (size * 0.025 + 0.8), 2));
      const rimDir = clamp((-ny * 0.65 - nx * 0.35) * 0.5 + 0.55);
      const rimAmt = rim * (0.28 + 0.48 * rimDir);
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

function encodeICO(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;
  for (let i = 0; i < count; i++) {
    const { size, png } = pngEntries[i];
    const base = i * 16;
    dir[base] = size >= 256 ? 0 : size;
    dir[base + 1] = size >= 256 ? 0 : size;
    dir[base + 2] = 0;
    dir[base + 3] = 0;
    dir.writeUInt16LE(1, base + 4); // planes
    dir.writeUInt16LE(32, base + 6); // bpp
    dir.writeUInt32LE(png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += png.length;
  }
  return Buffer.concat([header, dir, ...pngEntries.map((e) => e.png)]);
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

console.log("Generated Yangitu icons in", outDir);
