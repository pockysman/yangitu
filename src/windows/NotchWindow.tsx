import React, { useEffect, useRef, useState } from "react";
import {
  Cpu,
  File,
  FolderOpen,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import { useYangituConfig, useStateTick } from "../hooks/useYangitu";

type NotchTab = "media" | "shelf" | "system";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(secs: number): string {
  if (!isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

const RingGauge: React.FC<{ value: number; label: string; color: string }> = ({
  value,
  label,
  color,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <div style={{ position: "relative", width: 60, height: 60 }}>
        <svg width="60" height="60" viewBox="0 0 60 60" style={{ transform: "rotate(-90deg)" }}>
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="5"
          />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="5"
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
            fontSize: 12.5,
            fontWeight: 700,
            color: "#fff",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {clamped}%
        </div>
      </div>
      <span style={{ fontSize: 10.5, color: "rgba(255,255,255,0.7)", fontWeight: 500 }}>
        {label}
      </span>
    </div>
  );
};

export const NotchWindow: React.FC = () => {
  const { config } = useYangituConfig();
  const tick = useStateTick();
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<NotchTab>("media");
  const [manualPath, setManualPath] = useState("");
  const leaveTimer = useRef<number | null>(null);

  const media = tick?.media;
  const telemetry = tick?.telemetry;
  const shelf = config.notch.drop_shelf || [];

  const expand = () => {
    if (leaveTimer.current) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
    if (!expanded) {
      setExpanded(true);
      api.resizeNotch(true).catch(() => {});
    }
  };

  const collapseSoon = () => {
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      setExpanded(false);
      api.resizeNotch(false).catch(() => {});
    }, 260);
  };

  useEffect(() => {
    return () => {
      if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    };
  }, []);

  const progress =
    media && media.duration_secs > 1
      ? Math.min(100, Math.max(0, (media.position_secs / media.duration_secs) * 100))
      : 0;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
        background: "transparent",
      }}
      onMouseEnter={expand}
      onMouseLeave={collapseSoon}
    >
      {!expanded ? (
        /* Compact Dynamic Island Pill */
        <div
          onClick={expand}
          style={{
            marginTop: 2,
            height: 28,
            minWidth: media?.has_session ? 210 : 148,
            maxWidth: 224,
            padding: "0 11px",
            borderRadius: 999,
            background: "rgba(8, 10, 14, 0.88)",
            border: "1px solid rgba(255, 255, 255, 0.18)",
            boxShadow:
              "inset 0 1px 0.5px rgba(255,255,255,0.28), 0 6px 20px rgba(0,0,0,0.42)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            cursor: "pointer",
            color: "#fff",
            transition: "transform 0.2s cubic-bezier(0.34,1.56,0.64,1)",
          }}
        >
          {media?.has_session ? (
            <>
              {media.thumbnail_data_url ? (
                <img
                  src={media.thumbnail_data_url}
                  alt=""
                  style={{ width: 18, height: 18, borderRadius: 5, objectFit: "cover" }}
                />
              ) : (
                <Music2 size={13} color="#7be0ff" />
              )}
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                  textOverflow: "ellipsis",
                  flex: 1,
                }}
              >
                {media.title || "Playing"}
              </span>
              {config.notch.show_visualizer && (
                <div className={`eq-bars ${media.is_playing ? "" : "paused"}`}>
                  <span /><span /><span /><span /><span />
                </div>
              )}
            </>
          ) : (
            <>
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 99,
                  background: "radial-gradient(circle at 35% 35%, #2b3f66, #05070a)",
                  border: "1px solid rgba(255,255,255,0.2)",
                }}
              />
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: "rgba(255,255,255,0.78)",
                  fontVariantNumeric: "tabular-nums",
                  letterSpacing: "0.01em",
                }}
              >
                CPU {Math.round(telemetry?.cpu_percent ?? 0)}%
              </span>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: "#30D158",
                  boxShadow: "0 0 8px rgba(48,209,88,0.8)",
                }}
              />
            </>
          )}
        </div>
      ) : (
        /* Expanded Liquid Glass Dynamic Island */
        <div
          className="anim-island-in"
          style={{
            marginTop: 4,
            width: 382,
            height: 168,
            borderRadius: 26,
            padding: 13,
            background: "rgba(10, 12, 18, 0.9)",
            border: "1px solid rgba(255, 255, 255, 0.22)",
            boxShadow:
              "inset 0 1px 0.5px rgba(255,255,255,0.34), inset 0 -1px 0.5px rgba(255,255,255,0.1), 0 22px 52px rgba(0,0,0,0.58)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            color: "#fff",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {/* Ambient glow from album art or Tahoe cyan */}
          <div
            style={{
              position: "absolute",
              inset: -20,
              pointerEvents: "none",
              background:
                "radial-gradient(60% 70% at 18% 30%, rgba(10,132,255,0.24), transparent 70%), radial-gradient(50% 60% at 88% 20%, rgba(123,224,255,0.16), transparent 70%)",
            }}
          />

          {/* Top tab switcher */}
          <div
            style={{
              position: "relative",
              zIndex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                display: "flex",
                gap: 4,
                padding: 2,
                borderRadius: 999,
                background: "rgba(255,255,255,0.08)",
              }}
            >
              {(
                [
                  ["media", "Media"],
                  ["shelf", `Shelf${shelf.length ? ` (${shelf.length})` : ""}`],
                  ["system", "System"],
                ] as [NotchTab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: "3px 10px",
                    borderRadius: 999,
                    background: tab === id ? "rgba(255,255,255,0.2)" : "transparent",
                    color: tab === id ? "#fff" : "rgba(255,255,255,0.6)",
                    transition: "all 0.16s ease",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                setExpanded(false);
                api.resizeNotch(false).catch(() => {});
              }}
              style={{
                width: 22,
                height: 22,
                borderRadius: 99,
                background: "rgba(255,255,255,0.1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "rgba(255,255,255,0.7)",
              }}
            >
              <X size={12} />
            </button>
          </div>

          {/* Tab Body */}
          <div style={{ position: "relative", zIndex: 1, flex: 1, minHeight: 0 }}>
            {tab === "media" && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  height: "100%",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 14,
                      background: "linear-gradient(135deg, #0A84FF, #5E5CE6)",
                      overflow: "hidden",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      boxShadow: "0 8px 20px rgba(0,0,0,0.36)",
                    }}
                  >
                    {media?.thumbnail_data_url ? (
                      <img
                        src={media.thumbnail_data_url}
                        alt=""
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <Music2 size={24} color="#fff" />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 700,
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {media?.has_session ? media.title || "Untitled Track" : "Not Playing"}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: "rgba(255,255,255,0.62)",
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        textOverflow: "ellipsis",
                        marginTop: 2,
                      }}
                    >
                      {media?.has_session
                        ? media.artist || media.source_app || "Active Media"
                        : "Play music in Spotify, Chrome, or Edge"}
                    </div>
                  </div>
                  {config.notch.show_visualizer && (
                    <div className={`eq-bars ${media?.is_playing ? "" : "paused"}`}>
                      <span /><span /><span /><span /><span />
                    </div>
                  )}
                </div>

                {/* Progress + Transport */}
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", width: 28 }}>
                    {formatTime(media?.position_secs ?? 0)}
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: 4,
                      borderRadius: 99,
                      background: "rgba(255,255,255,0.18)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${progress}%`,
                        borderRadius: 99,
                        background: "linear-gradient(90deg, #7be0ff, #0a84ff)",
                        transition: "width 0.4s linear",
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", width: 28, textAlign: "right" }}>
                    {formatTime(media?.duration_secs ?? 0)}
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <button
                      onClick={() => api.triggerMedia("prev").catch(() => {})}
                      style={{ padding: 5, borderRadius: 99, color: "#fff" }}
                      title="Previous"
                    >
                      <SkipBack size={15} fill="currentColor" />
                    </button>
                    <button
                      onClick={() => api.triggerMedia("toggle").catch(() => {})}
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 99,
                        background: "rgba(255,255,255,0.2)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#fff",
                      }}
                      title="Play / Pause"
                    >
                      {media?.is_playing ? (
                        <Pause size={14} fill="currentColor" />
                      ) : (
                        <Play size={14} fill="currentColor" style={{ marginLeft: 1 }} />
                      )}
                    </button>
                    <button
                      onClick={() => api.triggerMedia("next").catch(() => {})}
                      style={{ padding: 5, borderRadius: 99, color: "#fff" }}
                      title="Next"
                    >
                      <SkipForward size={15} fill="currentColor" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === "shelf" && (
              <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: 7 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    value={manualPath}
                    onChange={(e) => setManualPath(e.target.value)}
                    placeholder="Paste file path to pin to Shelf…"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && manualPath.trim()) {
                        api.addShelfItems([manualPath.trim()]).catch(() => {});
                        setManualPath("");
                      }
                    }}
                    style={{
                      flex: 1,
                      fontSize: 11.5,
                      padding: "5px 10px",
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.1)",
                      border: "1px solid rgba(255,255,255,0.14)",
                      color: "#fff",
                    }}
                  />
                  <button
                    onClick={() => {
                      if (manualPath.trim()) {
                        api.addShelfItems([manualPath.trim()]).catch(() => {});
                        setManualPath("");
                      }
                    }}
                    style={{
                      padding: "0 10px",
                      borderRadius: 10,
                      background: "rgba(10,132,255,0.85)",
                      fontSize: 11,
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Upload size={12} /> Add
                  </button>
                  {shelf.length > 0 && (
                    <button
                      onClick={() => api.clearShelf().catch(() => {})}
                      style={{
                        padding: "0 8px",
                        borderRadius: 10,
                        background: "rgba(255,69,58,0.22)",
                        color: "#ff857e",
                      }}
                      title="Clear Shelf"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                  {shelf.length === 0 ? (
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 11.5,
                        color: "rgba(255,255,255,0.5)",
                        border: "1px dashed rgba(255,255,255,0.18)",
                        borderRadius: 12,
                      }}
                    >
                      Drop or paste file paths here for quick access
                    </div>
                  ) : (
                    shelf.map((it) => (
                      <div
                        key={it.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "5px 8px",
                          borderRadius: 10,
                          background: "rgba(255,255,255,0.08)",
                          fontSize: 11.5,
                        }}
                      >
                        <File size={13} color="#7be0ff" />
                        <span
                          style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                        >
                          {it.name}
                        </span>
                        <span style={{ fontSize: 10, color: "rgba(255,255,255,0.45)" }}>
                          {formatBytes(it.size_bytes)}
                        </span>
                        <button
                          onClick={() => api.launchApp(it.path)}
                          title="Open"
                          style={{ color: "#7be0ff" }}
                        >
                          <FolderOpen size={13} />
                        </button>
                        <button
                          onClick={() => api.removeShelfItem(it.id)}
                          title="Remove"
                          style={{ color: "rgba(255,255,255,0.5)" }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === "system" && (
              <div
                style={{
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-around",
                  paddingTop: 6,
                }}
              >
                <RingGauge value={telemetry?.cpu_percent ?? 0} label="CPU" color="#0A84FF" />
                <RingGauge value={telemetry?.mem_percent ?? 0} label="Memory" color="#BF5AF2" />
                <RingGauge
                  value={
                    telemetry?.battery.has_battery
                      ? telemetry.battery.percent
                      : telemetry?.disk_percent ?? 0
                  }
                  label={telemetry?.battery.has_battery ? "Battery" : "Storage"}
                  color="#30D158"
                />
                <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "rgba(255,255,255,0.78)" }}>
                    <Cpu size={13} color="#0A84FF" />
                    <span>{(telemetry?.mem_used_gb ?? 0).toFixed(1)} / {(telemetry?.mem_total_gb ?? 0).toFixed(0)} GB</span>
                  </div>
                  <button
                    onClick={() => api.runSystemAction("open_task_manager")}
                    className="glass-pill-btn"
                    style={{ fontSize: 10.5, padding: "4px 10px" }}
                  >
                    Activity Monitor
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
