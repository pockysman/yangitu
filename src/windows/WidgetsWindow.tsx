import React, { useEffect, useState } from "react";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";

const AnalogClock: React.FC<{ now: Date; isLight: boolean }> = ({ now, isLight }) => {
  const sec = now.getSeconds();
  const min = now.getMinutes() + sec / 60;
  const hr = (now.getHours() % 12) + min / 60;
  const strokeMain = isLight ? "#151923" : "#FFFFFF";
  const strokeMuted = isLight ? "rgba(20,25,35,0.32)" : "rgba(255,255,255,0.35)";

  return (
    <svg width="86" height="86" viewBox="0 0 100 100">
      <circle
        cx="50"
        cy="50"
        r="45"
        fill={isLight ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.28)"}
        stroke={isLight ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.22)"}
        strokeWidth="1.5"
      />
      {Array.from({ length: 12 }).map((_, i) => {
        const ang = (i * 30 * Math.PI) / 180;
        const x1 = 50 + Math.sin(ang) * 35;
        const y1 = 50 - Math.cos(ang) * 35;
        const x2 = 50 + Math.sin(ang) * 40;
        const y2 = 50 - Math.cos(ang) * 40;
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={i % 3 === 0 ? strokeMain : strokeMuted}
            strokeWidth={i % 3 === 0 ? 2.4 : 1.4}
            strokeLinecap="round"
          />
        );
      })}
      {/* Hour hand */}
      <line
        x1="50"
        y1="50"
        x2={50 + Math.sin((hr * 30 * Math.PI) / 180) * 23}
        y2={50 - Math.cos((hr * 30 * Math.PI) / 180) * 23}
        stroke={strokeMain}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      {/* Minute hand */}
      <line
        x1="50"
        y1="50"
        x2={50 + Math.sin((min * 6 * Math.PI) / 180) * 32}
        y2={50 - Math.cos((min * 6 * Math.PI) / 180) * 32}
        stroke={strokeMain}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Second hand */}
      <line
        x1="50"
        y1="56"
        x2={50 + Math.sin((sec * 6 * Math.PI) / 180) * 35}
        y2={50 - Math.cos((sec * 6 * Math.PI) / 180) * 35}
        stroke="#FF9F0A"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="3.2" fill="#FF9F0A" />
    </svg>
  );
};

const MiniRing: React.FC<{
  value: number;
  label: string;
  sub: string;
  color: string;
}> = ({ value, label, sub, color }) => {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const r = 21;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
      <div style={{ position: "relative", width: 52, height: 52 }}>
        <svg width="52" height="52" viewBox="0 0 52 52" style={{ transform: "rotate(-90deg)" }}>
          <circle
            cx="26"
            cy="26"
            r={r}
            fill="none"
            stroke="rgba(128,128,128,0.24)"
            strokeWidth="4.5"
          />
          <circle
            cx="26"
            cy="26"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.5s cubic-bezier(0.22,1,0.36,1)" }}
          />
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 11.5,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {pct}%
        </div>
      </div>
      <div style={{ fontSize: 11, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{sub}</div>
    </div>
  );
};

export const WidgetsWindow: React.FC = () => {
  const { config, saveConfig } = useYangituConfig();
  const ctx = useWindowContext();
  const tick = useStateTick();
  const [now, setNow] = useState(() => new Date());
  const [noteDraft, setNoteDraft] = useState(config.widgets.quick_notes);

  useEffect(() => {
    setNoteDraft(config.widgets.quick_notes);
  }, [config.widgets.quick_notes]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const isLight = config.theme === "frosted-light";
  const telemetry = tick?.telemetry;

  // Calendar math
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = now.toLocaleString("en-US", { month: "long" });
  const dayName = now.toLocaleString("en-US", { weekday: "long" });

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        padding: 4,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        overflowY: "auto",
      }}
    >
      {/* Clock Widget */}
      {config.widgets.show_clock && (
        <GlassSurface ctx={ctx} borderRadius={22} offsetY={4}>
          <div
            style={{
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <AnalogClock now={now} isLight={isLight} />
            <div style={{ textAlign: "right", flex: 1 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: "var(--accent)",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                }}
              >
                {dayName}
              </div>
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 700,
                  letterSpacing: "-0.03em",
                  fontVariantNumeric: "tabular-nums",
                  lineHeight: 1.1,
                }}
              >
                {now.toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: config.time_format !== "24h",
                })}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--text-secondary)",
                  marginTop: 2,
                }}
              >
                {monthName} {today}, {year}
              </div>
            </div>
          </div>
        </GlassSurface>
      )}

      {/* System Monitor Widget */}
      {config.widgets.show_system && (
        <GlassSurface ctx={ctx} borderRadius={22} offsetY={130}>
          <div style={{ padding: "12px 14px" }}>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                color: "var(--text-secondary)",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              System Activity
            </div>
            <div style={{ display: "flex", justifyContent: "space-around" }}>
              <MiniRing
                value={telemetry?.cpu_percent ?? 0}
                label="CPU"
                sub="Live"
                color="#0A84FF"
              />
              <MiniRing
                value={telemetry?.mem_percent ?? 0}
                label="Memory"
                sub={`${(telemetry?.mem_used_gb ?? 0).toFixed(1)}G`}
                color="#BF5AF2"
              />
              <MiniRing
                value={telemetry?.disk_percent ?? 0}
                label="Disk C:"
                sub={`${(telemetry?.disk_used_gb ?? 0).toFixed(0)}G`}
                color="#30D158"
              />
            </div>
          </div>
        </GlassSurface>
      )}

      {/* Calendar Widget */}
      {config.widgets.show_calendar && (
        <GlassSurface ctx={ctx} borderRadius={22} offsetY={260}>
          <div style={{ padding: "12px 14px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: "#FF453A",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                {monthName}
              </span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{year}</span>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: 2,
                textAlign: "center",
                fontSize: 10,
              }}
            >
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <div
                  key={i}
                  style={{
                    color: "var(--text-muted)",
                    fontWeight: 700,
                    paddingBottom: 3,
                  }}
                >
                  {d}
                </div>
              ))}
              {Array.from({ length: firstDay }).map((_, i) => (
                <div key={`e-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const num = i + 1;
                const isToday = num === today;
                return (
                  <div
                    key={num}
                    style={{
                      height: 20,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 99,
                      fontWeight: isToday ? 800 : 500,
                      background: isToday ? "#FF453A" : "transparent",
                      color: isToday ? "#FFFFFF" : "var(--text-primary)",
                    }}
                  >
                    {num}
                  </div>
                );
              })}
            </div>
          </div>
        </GlassSurface>
      )}

      {/* Quick Notes Widget */}
      {config.widgets.show_notes && (
        <GlassSurface ctx={ctx} borderRadius={22} offsetY={440}>
          <div style={{ padding: "12px 14px" }}>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                color: "#FFD60A",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                marginBottom: 6,
              }}
            >
              Quick Notes
            </div>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={() =>
                saveConfig({
                  ...config,
                  widgets: { ...config.widgets, quick_notes: noteDraft },
                })
              }
              rows={4}
              placeholder="Write a quick note…"
              style={{
                width: "100%",
                background: "transparent",
                border: "none",
                resize: "none",
                fontSize: 11.5,
                lineHeight: 1.5,
                color: "var(--text-primary)",
              }}
            />
          </div>
        </GlassSurface>
      )}
    </div>
  );
};
