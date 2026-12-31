import React, { useEffect } from "react";
import { Activity, Cpu, HardDrive, MemoryStick, ExternalLink } from "lucide-react";
import { api } from "../api";
import { GlassSurface } from "../components/GlassSurface";
import { useStateTick, useWindowContext, useYangituConfig } from "../hooks/useYangitu";

/** Crisp Apple-style monitor-with-activity-wave glyph (matches user reference icon) */
export const SystemMonitorGlyph: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 15,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ display: "block", flexShrink: 0 }}
  >
    {/* Monitor frame */}
    <rect
      x="2.5"
      y="3.8"
      width="19"
      height="13.2"
      rx="2.6"
      stroke={color}
      strokeWidth="1.9"
    />
    {/* Activity wave inside screen */}
    <path
      d="M5.5 11.2H8.4L10.3 7.6L13.1 13.7L15.1 9.8H18.5"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Stand neck */}
    <path d="M12 17V20" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
    {/* Stand base */}
    <path d="M8.3 20H15.7" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

function barColor(pct: number): string {
  if (pct >= 85) return "#FF453A";
  if (pct >= 65) return "#FF9F0A";
  return "#30D158";
}

interface MetricRowProps {
  icon: React.ReactNode;
  label: string;
  percent: number;
  detail: string;
  accent?: string;
  isLight: boolean;
}

const MetricRow: React.FC<MetricRowProps> = ({
  icon,
  label,
  percent,
  detail,
  accent,
  isLight,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const fill = accent ?? barColor(clamped);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 11.5,
            fontWeight: 600,
            color: isLight ? "rgba(18,22,32,0.92)" : "rgba(255,255,255,0.94)",
          }}
        >
          <span style={{ display: "flex", opacity: 0.78 }}>{icon}</span>
          <span>{label}</span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 6,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span
            style={{
              fontSize: 10.5,
              color: isLight ? "rgba(18,22,32,0.58)" : "rgba(255,255,255,0.62)",
              maxWidth: 110,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {detail}
          </span>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              color: isLight ? "rgba(18,22,32,0.95)" : "#FFFFFF",
              minWidth: 32,
              textAlign: "right",
            }}
          >
            {Math.round(clamped)}%
          </span>
        </div>
      </div>
      <div
        style={{
          height: 6,
          borderRadius: 999,
          background: isLight ? "rgba(0,0,0,0.1)" : "rgba(255,255,255,0.14)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: "100%",
            borderRadius: 999,
            background: fill,
            transition: "width 0.35s ease, background 0.25s ease",
          }}
        />
      </div>
    </div>
  );
};

export const SystemMonitorPopoverWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";
  const isLight = config.theme === "frosted-light";

  useEffect(() => {
    const onBlur = () => api.hideWindowByLabel("system-popover").catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") api.hideWindowByLabel("system-popover").catch(() => {});
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const t = tick?.telemetry;
  const cpuPct = t?.cpu_percent ?? 0;
  const memPct = t?.mem_percent ?? 0;
  const memUsed = (t?.mem_used_gb ?? 0).toFixed(1);
  const memTotal = (t?.mem_total_gb ?? 0).toFixed(0);
  const gpuPct = t?.gpu_percent ?? 0;
  const gpuName = (t?.gpu_name || "GPU").replace(/\s+/g, " ").trim();
  const diskPct = t?.disk_percent ?? 0;
  const diskUsed = (t?.disk_used_gb ?? 0).toFixed(0);
  const diskTotal = (t?.disk_total_gb ?? 0).toFixed(0);

  return (
    <div style={{ width: "100%", height: "100%", padding: 2, background: "transparent" }}>
      <GlassSurface
        ctx={ctx}
        borderRadius={18}
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            height: "100%",
            padding: "13px 14px 12px 14px",
            gap: 11,
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <SystemMonitorGlyph color={isLight ? "#1C1C1E" : "#FFFFFF"} size={15} />
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: isLight ? "rgba(18,22,32,0.95)" : "#FFFFFF",
                }}
              >
                {lang === "id" ? "Monitor Sistem" : "System Monitor"}
              </span>
            </div>
            <span
              style={{
                fontSize: 10,
                fontWeight: 600,
                padding: "2px 7px",
                borderRadius: 999,
                background: isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.12)",
                color: isLight ? "rgba(18,22,32,0.7)" : "rgba(255,255,255,0.78)",
              }}
            >
              LIVE
            </span>
          </div>

          {/* Metrics */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
            <MetricRow
              icon={<Cpu size={13} />}
              label="CPU"
              percent={cpuPct}
              detail={lang === "id" ? "Prosesor" : "Processor"}
              accent={cpuPct >= 85 ? "#FF453A" : cpuPct >= 65 ? "#FF9F0A" : "#0A84FF"}
              isLight={isLight}
            />
            <MetricRow
              icon={<MemoryStick size={13} />}
              label="RAM"
              percent={memPct}
              detail={`${memUsed} / ${memTotal} GB`}
              accent={memPct >= 85 ? "#FF453A" : memPct >= 70 ? "#FF9F0A" : "#30D158"}
              isLight={isLight}
            />
            <MetricRow
              icon={<Activity size={13} />}
              label="GPU"
              percent={gpuPct}
              detail={gpuName}
              accent={gpuPct >= 85 ? "#FF453A" : gpuPct >= 65 ? "#FF9F0A" : "#BF5AF2"}
              isLight={isLight}
            />
            <MetricRow
              icon={<HardDrive size={13} />}
              label={lang === "id" ? "Disk" : "Disk"}
              percent={diskPct}
              detail={`${diskUsed} / ${diskTotal} GB`}
              accent={diskPct >= 90 ? "#FF453A" : diskPct >= 75 ? "#FF9F0A" : "#FF9F0A"}
              isLight={isLight}
            />
          </div>

          {/* Footer button */}
          <button
            onClick={() => {
              api.runSystemAction("open_task_manager").catch(() => {});
              api.hideWindowByLabel("system-popover").catch(() => {});
            }}
            style={{
              height: 30,
              borderRadius: 10,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              fontSize: 11.5,
              fontWeight: 600,
              color: isLight ? "rgba(18,22,32,0.92)" : "#FFFFFF",
              background: isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.12)",
              border: isLight
                ? "1px solid rgba(0,0,0,0.08)"
                : "1px solid rgba(255,255,255,0.14)",
              cursor: "pointer",
              transition: "background 0.14s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = isLight
                ? "rgba(0,0,0,0.13)"
                : "rgba(255,255,255,0.18)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = isLight
                ? "rgba(0,0,0,0.08)"
                : "rgba(255,255,255,0.12)";
            }}
          >
            <ExternalLink size={12} />
            <span>{lang === "id" ? "Buka Task Manager" : "Open Task Manager"}</span>
          </button>
        </div>
      </GlassSurface>
    </div>
  );
};
