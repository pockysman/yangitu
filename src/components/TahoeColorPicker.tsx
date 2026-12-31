import React, { useEffect, useRef, useState } from "react";
import { Pipette } from "lucide-react";

interface TahoeColorPickerProps {
  value: string; // "#RRGGBB" or "auto"
  themeColor?: string;
  allowAuto?: boolean;
  label?: string;
  lang?: string;
  onChange: (hex: string) => void;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [10, 132, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0").toUpperCase();
  return `#${c(r)}${c(g)}${c(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

interface EyeDropperCtor {
  new (): { open: () => Promise<{ sRGBHex: string }> };
}

export const TahoeColorPicker: React.FC<TahoeColorPickerProps> = ({
  value,
  themeColor = "#0A84FF",
  allowAuto = false,
  lang = "en",
  onChange,
}) => {
  const isAuto = value === "auto" || !/^#[0-9a-fA-F]{6}$/.test(value);
  const resolvedHex = isAuto ? (themeColor || "#0A84FF") : value.toUpperCase();
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [hue, setHue] = useState(() => rgbToHsv(...hexToRgb(resolvedHex))[0]);
  const [sat, setSat] = useState(() => {
    const [, s] = rgbToHsv(...hexToRgb(resolvedHex));
    return clamp(s, 0.05, 1);
  });
  const wrapRef = useRef<HTMLDivElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const [h, s] = rgbToHsv(...hexToRgb(resolvedHex));
    setHue(h);
    setSat(clamp(s, 0.05, 1));
  }, [resolvedHex]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const startDrag = (
    e: React.MouseEvent,
    el: HTMLDivElement | null,
    onRatio: (ratio: number) => void
  ) => {
    e.preventDefault();
    if (!el) return;
    const update = (clientX: number) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0) return;
      onRatio(clamp((clientX - r.left) / r.width, 0, 1));
    };
    update(e.clientX);
    const onMove = (ev: MouseEvent) => update(ev.clientX);
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleEyeDropper = async () => {
    const ED = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
    if (ED) {
      try {
        const res = await new ED().open();
        if (res?.sRGBHex) {
          onChange(res.sRGBHex.toUpperCase());
          return;
        }
      } catch {
        return;
      }
    }
    nativeRef.current?.click();
  };

  const hueHex = hsvToHex(hue, 1, 1);
  const pastelHex = hsvToHex(hue, 0.08, 1);
  const currentHex = hsvToHex(hue, sat, 1);

  return (
    <div ref={wrapRef} style={{ position: "relative", display: "inline-block" }}>
      <button
        type="button"
        onClick={() => {
          if (!open && wrapRef.current) {
            const rect = wrapRef.current.getBoundingClientRect();
            setOpenUp(window.innerHeight - rect.bottom < 165);
          }
          setOpen((o) => !o);
        }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          padding: "5px 10px",
          borderRadius: 999,
          background: "var(--seg-bg)",
          border: "1px solid var(--card-border)",
          color: "var(--text-primary)",
          fontSize: 11.5,
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: 99,
            background: isAuto
              ? `conic-gradient(${themeColor}, #67E8F9, #FF375F, #FFD60A, ${themeColor})`
              : resolvedHex,
            border: "1.5px solid rgba(255,255,255,0.7)",
            flexShrink: 0,
          }}
        />
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {isAuto && allowAuto ? (lang === "id" ? "Otomatis" : "Automatic") : resolvedHex}
        </span>
      </button>

      {open && (
        <div
          className="anim-pop-in"
          style={{
            position: "absolute",
            right: 0,
            ...(openUp
              ? { bottom: "calc(100% + 8px)" }
              : { top: "calc(100% + 8px)" }),
            width: 244,
            padding: 12,
            borderRadius: 18,
            background: "rgba(246, 248, 252, 0.94)",
            border: "1px solid rgba(255, 255, 255, 0.85)",
            boxShadow:
              "0 18px 42px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.95)",
            backdropFilter: "blur(28px) saturate(165%)",
            WebkitBackdropFilter: "blur(28px) saturate(165%)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            zIndex: 80,
          }}
        >
          {/* Spectrum Hue Pill Slider */}
          <div
            ref={hueRef}
            onMouseDown={(e) =>
              startDrag(e, hueRef.current, (ratio) => {
                const nextH = ratio * 359;
                setHue(nextH);
                onChange(hsvToHex(nextH, sat, 1));
              })
            }
            style={{
              position: "relative",
              height: 22,
              borderRadius: 999,
              background:
                "linear-gradient(90deg, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)",
              border: "1px solid rgba(0, 0, 0, 0.1)",
              cursor: "pointer",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: `${(hue / 359) * 100}%`,
                transform: "translate(-50%, -50%)",
                width: 22,
                height: 22,
                borderRadius: 99,
                background: hueHex,
                border: "3px solid rgba(255, 255, 255, 0.92)",
                boxShadow: "0 1px 4px rgba(0,0,0,0.32), inset 0 0 0 1px rgba(0,0,0,0.12)",
                pointerEvents: "none",
              }}
            />
          </div>

          {/* Tint / Saturation Pill Slider */}
          <div
            ref={tintRef}
            onMouseDown={(e) =>
              startDrag(e, tintRef.current, (ratio) => {
                const nextS = clamp(ratio, 0.05, 1);
                setSat(nextS);
                onChange(hsvToHex(hue, nextS, 1));
              })
            }
            style={{
              position: "relative",
              height: 22,
              borderRadius: 999,
              background: `linear-gradient(90deg, ${pastelHex} 0%, ${hueHex} 100%)`,
              border: "1px solid rgba(0, 0, 0, 0.08)",
              cursor: "pointer",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: `${sat * 100}%`,
                transform: "translate(-50%, -50%)",
                width: 22,
                height: 22,
                borderRadius: 99,
                background: currentHex,
                border: "3px solid rgba(255, 255, 255, 0.92)",
                boxShadow: "0 1px 4px rgba(0,0,0,0.32), inset 0 0 0 1px rgba(0,0,0,0.12)",
                pointerEvents: "none",
              }}
            />
          </div>

          {/* Bottom 2 Tahoe Pill Buttons */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
            <button
              type="button"
              onClick={handleEyeDropper}
              style={{
                height: 28,
                borderRadius: 999,
                background: "rgba(0, 0, 0, 0.08)",
                border: "1px solid rgba(0, 0, 0, 0.06)",
                color: "#1C1C1E",
                fontSize: 11,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                cursor: "pointer",
              }}
            >
              <Pipette size={11.5} />
              <span>{lang === "id" ? "Picker" : "Color Picker"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(allowAuto ? "auto" : themeColor.toUpperCase());
              }}
              style={{
                height: 28,
                borderRadius: 999,
                background: "rgba(0, 0, 0, 0.08)",
                border: "1px solid rgba(0, 0, 0, 0.06)",
                color: "#1C1C1E",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {allowAuto
                ? lang === "id"
                  ? "Otomatis"
                  : "Automatic"
                : lang === "id"
                  ? "Warna Tema"
                  : "Use Theme Color"}
            </button>
          </div>

          <input
            ref={nativeRef}
            type="color"
            value={resolvedHex}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }}
          />
        </div>
      )}
    </div>
  );
};
