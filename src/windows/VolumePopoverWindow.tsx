import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import type { AudioSessionItem, AudioState } from "../types";

export const VolumeGlyph: React.FC<{
  color: string;
  volume: number;
  muted: boolean;
  size?: number;
}> = ({ color, volume, muted, size = 15 }) => {
  const showLow = !muted && volume > 0.01;
  const showHigh = !muted && volume >= 0.45;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <path
        d="M11 5.5 6.8 9.2H3.6a1.1 1.1 0 0 0-1.1 1.1v3.4a1.1 1.1 0 0 0 1.1 1.1h3.2L11 18.5a.8.8 0 0 0 1.3-.62V6.12A.8.8 0 0 0 11 5.5Z"
        fill={color}
      />
      {muted ? (
        <path
          d="M16 9.5 21 14.5M21 9.5l-5 5"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <>
          {showLow && (
            <path
              d="M15.4 9.2a4.1 4.1 0 0 1 0 5.6"
              stroke={color}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          )}
          {showHigh && (
            <path
              d="M18.3 6.5a7.8 7.8 0 0 1 0 11"
              stroke={color}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          )}
        </>
      )}
    </svg>
  );
};

export const VolumePopoverWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";
  const isLight = config.theme === "frosted-light";
  const isLiquidGlass = config.theme === "liquid-glass";

  const [closing, setClosing] = useState(false);
  const [master, setMaster] = useState<AudioState>({
    volume: tick?.telemetry.audio.volume ?? 0.5,
    muted: tick?.telemetry.audio.muted ?? false,
    supported: true,
  });
  const [sessions, setSessions] = useState<AudioSessionItem[]>([]);
  const mountedAtRef = useRef(Date.now());

  const refresh = () => {
    api.getAudio().then(setMaster).catch(() => {});
    api.listAudioSessions().then(setSessions).catch(() => {});
  };

  const smoothClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("volume-popover").catch(() => {});
    }, 140);
  };

  useEffect(() => {
    mountedAtRef.current = Date.now();
    refresh();
    const id = window.setInterval(refresh, 1600);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") smoothClose();
    };
    const onBlur = () => {
      if (Date.now() - mountedAtRef.current < 220) return;
      smoothClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const iconColor = isLight ? "#1C1C1E" : "#FFFFFF";
  const dividerColor = isLight ? "rgba(0,0,0,0.1)" : "rgba(255,255,255,0.12)";
  const rowBg = isLiquidGlass
    ? "rgba(255,255,255,0.08)"
    : isLight
      ? "rgba(255,255,255,0.55)"
      : "rgba(255,255,255,0.07)";

  const onMasterChange = (val: number) => {
    setMaster((m) => ({ ...m, volume: val, muted: val <= 0.005 ? true : false }));
    api.setVolume(val).catch(() => {});
  };

  const onMasterMute = () => {
    const next = !master.muted;
    setMaster((m) => ({ ...m, muted: next }));
    api.setMute(next).catch(() => {});
  };

  const onAppVolume = (pid: number, val: number) => {
    setSessions((prev) =>
      prev.map((s) => (s.pid === pid ? { ...s, volume: val, muted: val <= 0.005 ? s.muted : false } : s))
    );
    api.setAppVolume(pid, val).catch(() => {});
  };

  const onAppMute = (pid: number, muted: boolean) => {
    setSessions((prev) => prev.map((s) => (s.pid === pid ? { ...s, muted } : s)));
    api.setAppMute(pid, muted).catch(() => {});
  };

  return (
    <div
      className={closing ? "anim-win-close" : "anim-pop-in"}
      style={{ width: "100%", height: "100%", padding: 0 }}
    >
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={18}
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
            padding: 13,
            gap: 10,
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <VolumeGlyph color={iconColor} volume={master.volume} muted={master.muted} size={15} />
              <span className="sf-display" style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: "-0.015em" }}>
                {lang === "id" ? "Mixer Volume" : "Volume Mixer"}
              </span>
            </div>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                color: master.muted ? "#FF453A" : "var(--text-secondary)",
              }}
            >
              {master.muted ? (lang === "id" ? "Bisu" : "Muted") : `${Math.round(master.volume * 100)}%`}
            </span>
          </div>

          {/* Master Output Slider */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: "9px 10px",
              borderRadius: 12,
              background: rowBg,
              border: "1px solid var(--card-border)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-secondary)" }}>
                {lang === "id" ? "Suara Utama" : "Master Output"}
              </span>
              <button
                onClick={onMasterMute}
                style={{
                  border: "none",
                  background: "transparent",
                  color: master.muted ? "#FF453A" : iconColor,
                  cursor: "pointer",
                  padding: 2,
                  display: "flex",
                  alignItems: "center",
                }}
                title={master.muted ? "Unmute" : "Mute"}
              >
                <VolumeGlyph
                  color={master.muted ? "#FF453A" : iconColor}
                  volume={master.volume}
                  muted={master.muted}
                  size={14}
                />
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((master.muted ? 0 : master.volume) * 100)}
              onChange={(e) => onMasterChange(Number(e.target.value) / 100)}
              className="yangitu-mixer-slider"
              style={{ width: "100%" }}
            />
          </div>

          <div style={{ height: 1, background: dividerColor }} />

          <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", paddingLeft: 2 }}>
            {lang === "id" ? "Aplikasi" : "Applications"}
          </div>

          {/* Per-App Sessions */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 7,
              paddingRight: 2,
            }}
          >
            {sessions.length === 0 ? (
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-tertiary)",
                  textAlign: "center",
                  padding: "24px 10px",
                }}
              >
                {lang === "id"
                  ? "Tidak ada aplikasi lain yang memutar audio."
                  : "No other apps are playing audio."}
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.pid}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 5,
                    padding: "8px 10px",
                    borderRadius: 11,
                    background: rowBg,
                    border: "1px solid var(--card-border)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                      <span
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 6,
                          background: s.is_system ? "rgba(142,142,147,0.28)" : "rgba(10,132,255,0.24)",
                          color: s.is_system ? "var(--text-secondary)" : "#5AC8FA",
                          fontSize: 10.5,
                          fontWeight: 700,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {s.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {s.name}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <span style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: "var(--text-secondary)" }}>
                        {s.muted ? "0%" : `${Math.round(s.volume * 100)}%`}
                      </span>
                      <button
                        onClick={() => onAppMute(s.pid, !s.muted)}
                        style={{
                          border: "none",
                          background: "transparent",
                          cursor: "pointer",
                          padding: 2,
                          display: "flex",
                          alignItems: "center",
                        }}
                        title={s.muted ? "Unmute" : "Mute"}
                      >
                        <VolumeGlyph
                          color={s.muted ? "#FF453A" : iconColor}
                          volume={s.volume}
                          muted={s.muted}
                          size={13}
                        />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((s.muted ? 0 : s.volume) * 100)}
                    onChange={(e) => onAppVolume(s.pid, Number(e.target.value) / 100)}
                    className="yangitu-mixer-slider"
                    style={{ width: "100%" }}
                  />
                </div>
              ))
            )}
          </div>
        </div>
      </GlassSurface>

      <style>{`
        .yangitu-mixer-slider {
          -webkit-appearance: none;
          appearance: none;
          height: 5px;
          border-radius: 999px;
          background: ${isLight ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.22)"};
          outline: none;
          cursor: pointer;
        }
        .yangitu-mixer-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #FFFFFF;
          box-shadow: 0 1px 4px rgba(0,0,0,0.35);
          cursor: pointer;
        }
      `}</style>
    </div>
  );
};
