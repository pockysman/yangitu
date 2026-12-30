import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Info,
  LayoutGrid,
  Palette,
  PanelBottom,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api, onSettingsTab } from "../api";
import { AppIcon } from "../components/AppIcon";
import { GlassSurface } from "../components/GlassSurface";
import { TrafficLights } from "../components/TrafficLights";
import { useYangituConfig, useWindowContext } from "../hooks/useYangitu";
import type { AboutPcInfo, InstalledApp, ThemeId } from "../types";

type TabId = "appearance" | "dock" | "notch" | "spotlight" | "widgets" | "about";

const NAV: { id: TabId; label: string; color: string; icon: React.ReactNode }[] = [
  { id: "appearance", label: "Appearance", color: "#0A84FF", icon: <Palette size={14} /> },
  { id: "dock", label: "Dock & Taskbar", color: "#5E5CE6", icon: <PanelBottom size={14} /> },
  { id: "notch", label: "Dynamic Island", color: "#BF5AF2", icon: <Sparkles size={14} /> },
  { id: "spotlight", label: "Spotlight", color: "#FF9F0A", icon: <Search size={14} /> },
  { id: "widgets", label: "Desktop Widgets", color: "#30D158", icon: <LayoutGrid size={14} /> },
  { id: "about", label: "About This PC", color: "#64D2FF", icon: <Info size={14} /> },
];

const ACCENTS = [
  "#0A84FF",
  "#5E5CE6",
  "#BF5AF2",
  "#FF375F",
  "#FF9F0A",
  "#30D158",
  "#64D2FF",
];

const THEMES: { id: ThemeId; name: string; desc: string; preview: string }[] = [
  {
    id: "liquid-glass",
    name: "Liquid Glass",
    desc: "macOS 26 Tahoe translucent refraction",
    preview: "linear-gradient(135deg, rgba(10,132,255,0.65), rgba(123,224,255,0.38))",
  },
  {
    id: "frosted-dark",
    name: "Frosted Dark",
    desc: "Deep obsidian glass for focus",
    preview: "linear-gradient(135deg, rgba(20,24,34,0.95), rgba(45,52,72,0.85))",
  },
  {
    id: "frosted-light",
    name: "Frosted Light",
    desc: "Crisp daylight white glass",
    preview: "linear-gradient(135deg, rgba(248,250,255,0.95), rgba(208,218,236,0.9))",
  },
  {
    id: "clear-tahoe",
    name: "Clear Tahoe",
    desc: "Ultra-transparent optical lens",
    preview: "linear-gradient(135deg, rgba(255,255,255,0.28), rgba(10,132,255,0.18))",
  },
];

const ToggleRow: React.FC<{
  title: string;
  desc?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ title, desc, checked, onChange }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      padding: "11px 14px",
    }}
  >
    <div>
      <div style={{ fontSize: 13, fontWeight: 600 }}>{title}</div>
      {desc && (
        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 1 }}>
          {desc}
        </div>
      )}
    </div>
    <button
      className={`mac-toggle ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <div className="mac-toggle-knob" />
    </button>
  </div>
);

export const SettingsWindow: React.FC = () => {
  const { config, saveConfig } = useYangituConfig();
  const ctx = useWindowContext();
  const [tab, setTab] = useState<TabId>("appearance");
  const [about, setAbout] = useState<AboutPcInfo | null>(null);
  const [installed, setInstalled] = useState<InstalledApp[]>([]);
  const [appFilter, setAppFilter] = useState("");
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    api.getAboutInfo().then(setAbout).catch(() => {});
    api.getInstalledApps().then(setInstalled).catch(() => {});
    const unlistenP = onSettingsTab((t) => {
      if (NAV.some((n) => n.id === t)) setTab(t as TabId);
    });
    return () => {
      unlistenP.then((u) => u());
    };
  }, []);

  const cardStyle: React.CSSProperties = {
    borderRadius: 16,
    background: "var(--tile-bg)",
    border: "1px solid rgba(255,255,255,0.12)",
    overflow: "hidden",
  };

  const divider = (
    <div style={{ height: 1, background: "var(--separator)", margin: "0 14px" }} />
  );

  const filteredApps = installed.filter((a) =>
    a.name.toLowerCase().includes(appFilter.toLowerCase())
  );

  return (
    <div style={{ width: "100%", height: "100%", padding: 4 }}>
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={22}
        style={{ width: "100%", height: "100%" }}
      >
        <div style={{ display: "flex", width: "100%", height: "100%" }}>
          {/* Sidebar */}
          <div
            style={{
              width: 224,
              borderRight: "1px solid var(--separator)",
              display: "flex",
              flexDirection: "column",
              padding: "14px 10px",
              background: "rgba(0,0,0,0.1)",
            }}
          >
            {/* Draggable titlebar region */}
            <div
              data-tauri-drag-region
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "2px 6px 16px 6px",
                cursor: "grab",
              }}
            >
              <TrafficLights
                onClose={() => getCurrentWindow().hide()}
                onMinimize={() => getCurrentWindow().hide()}
                onMaximize={() => {}}
              />
              <span
                data-tauri-drag-region
                style={{ fontSize: 12.5, fontWeight: 700, opacity: 0.9 }}
              >
                Yangitu
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              {NAV.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "7px 10px",
                      borderRadius: 10,
                      background: active ? "var(--accent)" : "transparent",
                      color: active ? "#fff" : "var(--text-primary)",
                      fontSize: 12.5,
                      fontWeight: active ? 600 : 500,
                      textAlign: "left",
                      transition: "background 0.14s ease",
                    }}
                  >
                    <div
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 7,
                        background: active ? "rgba(255,255,255,0.22)" : item.color,
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {item.icon}
                    </div>
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div style={{ flex: 1 }} />

            <button
              onClick={() => api.runSystemAction("restore-taskbar")}
              className="glass-pill-btn"
              style={{ justifyContent: "center", fontSize: 11, marginBottom: 6 }}
            >
              <ShieldCheck size={13} color="#30D158" /> Restore Taskbar
            </button>
            <button
              onClick={() => getCurrentWindow().hide()}
              className="glass-pill-btn"
              style={{ justifyContent: "center", fontSize: 11 }}
            >
              Minimize to Tray
            </button>
            <div
              style={{
                fontSize: 9.5,
                color: "var(--text-muted)",
                textAlign: "center",
                marginTop: 5,
              }}
            >
              Right-click tray icon to quit
            </div>
          </div>

          {/* Main Content Pane */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
            <div
              data-tauri-drag-region
              style={{
                height: 48,
                padding: "0 22px",
                display: "flex",
                alignItems: "center",
                borderBottom: "1px solid var(--separator)",
                fontSize: 16,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                cursor: "grab",
              }}
            >
              {NAV.find((n) => n.id === tab)?.label}
            </div>

            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: 20,
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              {tab === "appearance" && (
                <>
                  {/* Prominent quick control for Windows Taskbar */}
                  <div
                    style={{
                      ...cardStyle,
                      border: "1px solid rgba(10,132,255,0.35)",
                      background: "rgba(10,132,255,0.1)",
                    }}
                  >
                    <ToggleRow
                      title="Hide Original Windows Taskbar"
                      desc="Sembunyikan Taskbar Windows secara langsung (otomatis pulih saat Quit / Uninstall)"
                      checked={config.dock.hide_windows_taskbar}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          dock: { ...config.dock, hide_windows_taskbar: v },
                        })
                      }
                    />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    {THEMES.map((t) => {
                      const active = config.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => saveConfig({ ...config, theme: t.id })}
                          style={{
                            ...cardStyle,
                            padding: 12,
                            textAlign: "left",
                            border: active
                              ? "2px solid var(--accent)"
                              : "1px solid rgba(255,255,255,0.14)",
                          }}
                        >
                          <div
                            style={{
                              height: 44,
                              borderRadius: 10,
                              background: t.preview,
                              marginBottom: 8,
                              border: "1px solid rgba(255,255,255,0.28)",
                            }}
                          />
                          <div style={{ fontSize: 13, fontWeight: 700 }}>{t.name}</div>
                          <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                            {t.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div style={cardStyle}>
                    <div
                      style={{
                        padding: "12px 14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 600 }}>Accent Color</span>
                      <div style={{ display: "flex", gap: 8 }}>
                        {ACCENTS.map((hex) => (
                          <button
                            key={hex}
                            onClick={() => saveConfig({ ...config, accent_color: hex })}
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 99,
                              background: hex,
                              border:
                                config.accent_color === hex
                                  ? "2.5px solid #fff"
                                  : "1px solid rgba(255,255,255,0.3)",
                              boxShadow:
                                config.accent_color === hex
                                  ? `0 0 10px ${hex}`
                                  : "none",
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    {divider}
                    <div style={{ padding: "12px 14px" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 13,
                          fontWeight: 600,
                          marginBottom: 8,
                        }}
                      >
                        <span>Glass Blur Intensity</span>
                        <span style={{ color: "var(--text-secondary)" }}>
                          {config.blur_intensity}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={48}
                        value={config.blur_intensity}
                        onChange={(e) =>
                          saveConfig({
                            ...config,
                            blur_intensity: Number(e.target.value),
                          })
                        }
                        style={{ width: "100%", accentColor: "var(--accent)" }}
                      />
                    </div>
                    {divider}
                    <ToggleRow
                      title="Show Top Menu Bar (Optional)"
                      desc="OFF by default for Clean Mode (no top-left / top-right clutter)"
                      checked={config.menubar_enabled}
                      onChange={(v) => saveConfig({ ...config, menubar_enabled: v })}
                    />
                    {divider}
                    <ToggleRow
                      title="Transparent Menu Bar (macOS 26 Tahoe)"
                      desc="Lets wallpaper shine edge-to-edge across the top bar"
                      checked={config.menubar_transparent}
                      onChange={(v) =>
                        saveConfig({ ...config, menubar_transparent: v })
                      }
                    />
                  </div>
                </>
              )}

              {tab === "dock" && (
                <>
                  <div style={cardStyle}>
                    <ToggleRow
                      title="Enable Liquid Glass Dock"
                      checked={config.dock.enabled}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          dock: { ...config.dock, enabled: v },
                        })
                      }
                    />
                    {divider}
                    <div style={{ padding: "12px 14px" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 13,
                          fontWeight: 600,
                          marginBottom: 6,
                        }}
                      >
                        <span>Icon Size</span>
                        <span style={{ color: "var(--text-secondary)" }}>
                          {config.dock.icon_size}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={32}
                        max={72}
                        value={config.dock.icon_size}
                        onChange={(e) =>
                          saveConfig({
                            ...config,
                            dock: { ...config.dock, icon_size: Number(e.target.value) },
                          })
                        }
                        style={{ width: "100%", accentColor: "var(--accent)" }}
                      />
                    </div>
                    {divider}
                    <div style={{ padding: "12px 14px" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 13,
                          fontWeight: 600,
                          marginBottom: 6,
                        }}
                      >
                        <span>Hover Magnification</span>
                        <span style={{ color: "var(--text-secondary)" }}>
                          {config.dock.magnification.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.0}
                        max={2.0}
                        step={0.05}
                        value={config.dock.magnification}
                        onChange={(e) =>
                          saveConfig({
                            ...config,
                            dock: {
                              ...config.dock,
                              magnification: Number(e.target.value),
                            },
                          })
                        }
                        style={{ width: "100%", accentColor: "var(--accent)" }}
                      />
                    </div>
                    {divider}
                    <div style={{ padding: "12px 14px" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 13,
                          fontWeight: 600,
                          marginBottom: 6,
                        }}
                      >
                        <span>Bottom Margin</span>
                        <span style={{ color: "var(--text-secondary)" }}>
                          {config.dock.bottom_margin ?? 8}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={28}
                        value={config.dock.bottom_margin ?? 8}
                        onChange={(e) =>
                          saveConfig({
                            ...config,
                            dock: {
                              ...config.dock,
                              bottom_margin: Number(e.target.value),
                            },
                          })
                        }
                        style={{ width: "100%", accentColor: "var(--accent)" }}
                      />
                    </div>
                    {divider}
                    <ToggleRow
                      title="Auto-Hide on Maximized Windows"
                      checked={config.dock.auto_hide}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          dock: { ...config.dock, auto_hide: v },
                        })
                      }
                    />
                    {divider}
                    <ToggleRow
                      title="Hide Original Windows Taskbar"
                      desc="Sembunyikan Taskbar Windows asli secara langsung & aman (auto-restore saat Quit / crash)"
                      checked={config.dock.hide_windows_taskbar}
                      onChange={(v) =>
                        saveConfig({
                          ...config,
                          dock: { ...config.dock, hide_windows_taskbar: v },
                        })
                      }
                    />
                  </div>

                  {/* Pinned Apps Manager */}
                  <div style={cardStyle}>
                    <div
                      style={{
                        padding: "11px 14px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 700 }}>
                        Pinned Apps ({config.dock.pinned_apps.length})
                      </span>
                      <button
                        onClick={() => setShowPicker((p) => !p)}
                        className="glass-pill-btn active"
                        style={{ fontSize: 11, padding: "4px 10px" }}
                      >
                        <Plus size={13} /> Add App
                      </button>
                    </div>
                    {showPicker && (
                      <div style={{ padding: "0 14px 12px" }}>
                        <input
                          value={appFilter}
                          onChange={(e) => setAppFilter(e.target.value)}
                          placeholder="Search Start Menu apps…"
                          style={{
                            width: "100%",
                            padding: "7px 10px",
                            borderRadius: 9,
                            background: "rgba(0,0,0,0.22)",
                            border: "1px solid rgba(255,255,255,0.16)",
                            fontSize: 12,
                            marginBottom: 6,
                          }}
                        />
                        <div
                          style={{
                            maxHeight: 150,
                            overflowY: "auto",
                            display: "flex",
                            flexDirection: "column",
                            gap: 3,
                          }}
                        >
                          {filteredApps.slice(0, 30).map((a) => (
                            <button
                              key={a.path}
                              onClick={() => {
                                api.pinAppToDock(a.name, a.path, []);
                                setShowPicker(false);
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "5px 8px",
                                borderRadius: 8,
                                fontSize: 12,
                                textAlign: "left",
                                background: "rgba(255,255,255,0.06)",
                              }}
                            >
                              <AppIcon name={a.name} path={a.path} size={20} />
                              <span style={{ flex: 1 }}>{a.name}</span>
                              <Plus size={12} />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {divider}
                    {config.dock.pinned_apps.map((app) => (
                      <div
                        key={app.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "8px 14px",
                          borderBottom: "1px solid rgba(255,255,255,0.06)",
                        }}
                      >
                        <AppIcon name={app.name} path={app.path} size={24} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{app.name}</div>
                          <div
                            style={{
                              fontSize: 10,
                              color: "var(--text-muted)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {app.path}
                          </div>
                        </div>
                        {app.path !== "spotlight:apps" && (
                          <button
                            onClick={() => api.unpinAppFromDock(app.path)}
                            style={{ color: "#FF6961", padding: 4 }}
                            title="Remove"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === "notch" && (
                <div style={cardStyle}>
                  <div
                    style={{
                      padding: "11px 14px",
                      background: "#000000",
                      color: "rgba(255,255,255,0.88)",
                      fontSize: 11.5,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>Style: <strong>OLED Matte Black (#000000)</strong></span>
                    <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)" }}>
                      Unified across all themes
                    </span>
                  </div>
                  {divider}
                  <ToggleRow
                    title="Enable Dynamic Island"
                    desc="OLED matte-black notch with Media, Drop Shelf & System rings"
                    checked={config.notch.enabled}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        notch: { ...config.notch, enabled: v },
                      })
                    }
                  />
                  {divider}
                  <div style={{ padding: "12px 14px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 13,
                        fontWeight: 600,
                        marginBottom: 6,
                      }}
                    >
                      <span>Dynamic Island Size Scale</span>
                      <span style={{ color: "var(--text-secondary)" }}>
                        {(config.notch.scale ?? 1.0).toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={1.35}
                      step={0.05}
                      value={config.notch.scale ?? 1.0}
                      onChange={(e) =>
                        saveConfig({
                          ...config,
                          notch: {
                            ...config.notch,
                            scale: Number(e.target.value),
                          },
                        })
                      }
                      style={{ width: "100%", accentColor: "var(--accent)" }}
                    />
                  </div>
                  {divider}
                  <ToggleRow
                    title="Live Audio Equalizer"
                    desc="Shows animated 5-bar waveform while music plays"
                    checked={config.notch.show_visualizer}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        notch: { ...config.notch, show_visualizer: v },
                      })
                    }
                  />
                </div>
              )}

              {tab === "spotlight" && (
                <div style={cardStyle}>
                  <div
                    style={{
                      padding: "12px 14px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Global Shortcut</div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                        Opens Spotlight Search from any app
                      </div>
                    </div>
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.14)",
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {config.spotlight.hotkey}
                    </span>
                  </div>
                  {divider}
                  <ToggleRow
                    title="Clipboard History"
                    desc="Stores up to 30 recent copied text entries locally"
                    checked={config.spotlight.clipboard_history_enabled}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        spotlight: {
                          ...config.spotlight,
                          clipboard_history_enabled: v,
                        },
                      })
                    }
                  />
                  {divider}
                  <div
                    style={{
                      padding: "12px 14px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      Indexed {installed.length} Start Menu apps
                    </span>
                    <button
                      onClick={() =>
                        api.rescanInstalledApps().then(setInstalled).catch(() => {})
                      }
                      className="glass-pill-btn"
                    >
                      <RefreshCw size={12} /> Re-index Apps
                    </button>
                  </div>
                </div>
              )}

              {tab === "widgets" && (
                <div style={cardStyle}>
                  <ToggleRow
                    title="Enable Desktop Widgets"
                    desc="Pinned behind regular windows at desktop level"
                    checked={config.widgets.enabled}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        widgets: { ...config.widgets, enabled: v },
                      })
                    }
                  />
                  {divider}
                  <ToggleRow
                    title="Clock Widget"
                    checked={config.widgets.show_clock}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        widgets: { ...config.widgets, show_clock: v },
                      })
                    }
                  />
                  {divider}
                  <ToggleRow
                    title="System Activity Widget"
                    checked={config.widgets.show_system}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        widgets: { ...config.widgets, show_system: v },
                      })
                    }
                  />
                  {divider}
                  <ToggleRow
                    title="Calendar Widget"
                    checked={config.widgets.show_calendar}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        widgets: { ...config.widgets, show_calendar: v },
                      })
                    }
                  />
                  {divider}
                  <ToggleRow
                    title="Quick Notes Widget"
                    checked={config.widgets.show_notes}
                    onChange={(v) =>
                      saveConfig({
                        ...config,
                        widgets: { ...config.widgets, show_notes: v },
                      })
                    }
                  />
                </div>
              )}

              {tab === "about" && (
                <div
                  style={{
                    ...cardStyle,
                    padding: 26,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    textAlign: "center",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      width: 72,
                      height: 72,
                      borderRadius: 20,
                      background:
                        "linear-gradient(135deg, #0A84FF, #38BDF8 55%, #BF5AF2)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: "0 14px 32px rgba(10,132,255,0.4)",
                      border: "1px solid rgba(255,255,255,0.45)",
                    }}
                  >
                    <svg width="34" height="34" viewBox="0 0 24 24" fill="#fff">
                      <path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2L12 2Z" />
                    </svg>
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>
                    Yangitu
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    macOS 26 Tahoe “Liquid Glass” Edition • v{about?.yangitu_version ?? "1.0.0"}
                  </div>

                  <div
                    style={{
                      width: "100%",
                      marginTop: 14,
                      display: "flex",
                      flexDirection: "column",
                      gap: 7,
                      fontSize: 12.5,
                    }}
                  >
                    {[
                      ["Device", about?.hostname ?? "—"],
                      ["Processor", `${about?.cpu_brand ?? "—"} (${about?.cpu_cores ?? 0} cores)`],
                      ["Memory", `${(about?.total_ram_gb ?? 0).toFixed(1)} GB`],
                      ["Windows", about?.os_version ?? "Windows 11"],
                      ["Engine", "Rust + Tauri 2 + Win32 / WinRT"],
                    ].map(([k, v]) => (
                      <div
                        key={k}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          padding: "6px 12px",
                          borderRadius: 9,
                          background: "rgba(255,255,255,0.06)",
                        }}
                      >
                        <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>
                          {k}
                        </span>
                        <span style={{ fontWeight: 600 }}>{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </GlassSurface>
    </div>
  );
};
