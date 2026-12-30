import React, { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { AppIcon } from "../components/AppIcon";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import type { RunningApp } from "../types";

interface DockItem {
  key: string;
  name: string;
  path: string;
  args: string[];
  kind: "pinned" | "running" | "settings" | "trash";
  pinnedId?: string;
  isRunning: boolean;
  isFocused: boolean;
  hwnd: number | null;
  iconDataUrl: string | null;
}

interface ContextMenuState {
  x: number;
  y: number;
  item: DockItem;
}

export const DockWindow: React.FC = () => {
  const { config } = useYangituConfig();
  const ctx = useWindowContext();
  const tick = useStateTick();
  const shelfRef = useRef<HTMLDivElement>(null);

  const [mouseX, setMouseX] = useState<number | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [bouncingKey, setBouncingKey] = useState<string | null>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [hoverEdge, setHoverEdge] = useState(false);

  const runningApps = tick?.running_apps ?? [];
  const trashCount = tick?.recycle_bin.item_count ?? 0;
  const shouldHide = !!tick?.dock_should_autohide && !hoverEdge && !menu;

  const { pinnedItems, extraRunningItems, totalCount } = useMemo(() => {
    const runningByExe = new Map<string, RunningApp>();
    for (const r of runningApps) {
      runningByExe.set(r.exe_path.toLowerCase(), r);
    }

    const pinnedKeys = new Set<string>();
    const pinned: DockItem[] = config.dock.pinned_apps.map((p) => {
      const lower = p.path.toLowerCase();
      pinnedKeys.add(lower);
      const run = runningByExe.get(lower);
      return {
        key: p.id || lower,
        name: p.name,
        path: p.path,
        args: p.args || [],
        kind: "pinned",
        pinnedId: p.id,
        isRunning: !!run,
        isFocused: !!run?.is_focused,
        hwnd: run?.hwnd ?? null,
        iconDataUrl: run?.icon_data_url ?? null,
      };
    });

    const extra: DockItem[] = [];
    if (config.dock.show_running_apps) {
      for (const r of runningApps) {
        if (!pinnedKeys.has(r.exe_path.toLowerCase())) {
          extra.push({
            key: `run-${r.exe_path.toLowerCase()}`,
            name: r.app_name,
            path: r.exe_path,
            args: [],
            kind: "running",
            isRunning: true,
            isFocused: r.is_focused,
            hwnd: r.hwnd,
            iconDataUrl: r.icon_data_url,
          });
        }
      }
    }

    return {
      pinnedItems: pinned,
      extraRunningItems: extra,
      totalCount: pinned.length + extra.length + 2, // + Settings & Trash
    };
  }, [config.dock.pinned_apps, config.dock.show_running_apps, runningApps]);

  // Dynamically fit dock window and auto-shrink icons when many apps are open
  useEffect(() => {
    api.resizeDockToFit(totalCount).catch(() => {});
  }, [
    totalCount,
    config.dock.icon_size,
    config.dock.magnification,
    config.dock.bottom_margin,
    config.dock.hide_windows_taskbar,
  ]);

  useEffect(() => {
    const closeMenu = () => setMenu(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, []);

  const maxAvailW = Math.max(360, (ctx?.screen_w ?? 1536) - 24);
  const fitIcon = Math.max(28, Math.min(72, (maxAvailW - 84) / Math.max(4, totalCount) - 10));
  const baseSize = Math.min(Math.max(32, config.dock.icon_size || 48), fitIcon);
  const maxMag = Math.max(1.0, Math.min(2.0, config.dock.magnification || 1.52));
  const bottomMargin = Math.max(0, Math.min(36, config.dock.bottom_margin ?? 8));

  const getScale = (elId: string): number => {
    if (mouseX === null) return 1;
    const el = document.getElementById(elId);
    if (!el) return 1;
    const rect = el.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const dist = Math.abs(mouseX - center);
    const radius = baseSize * 2.55;
    if (dist >= radius) return 1;
    const t = Math.cos((dist / radius) * (Math.PI / 2));
    return 1 + (maxMag - 1) * t * t;
  };

  const handleClick = (item: DockItem) => {
    setMenu(null);
    setBouncingKey(item.key);
    window.setTimeout(() => setBouncingKey(null), 700);

    if (item.kind === "settings") {
      api.openSettingsTab("appearance");
      return;
    }
    if (item.kind === "trash") {
      api.runSystemAction("open_recycle_bin");
      return;
    }
    if (item.path === "spotlight:apps") {
      api.openSpotlightCategory("apps");
      return;
    }
    api.focusOrLaunchApp(item.hwnd, item.path, item.args).catch(() => {});
  };

  const handleContext = (e: React.MouseEvent, item: DockItem) => {
    e.preventDefault();
    setMenu({
      x: Math.min(Math.max(12, e.clientX - 80), window.innerWidth - 180),
      y: Math.max(8, e.clientY - 125),
      item,
    });
  };

  const renderIcon = (item: DockItem) => {
    const elId = `dock-item-${item.key.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const scale = getScale(elId);
    const size = baseSize * scale;
    const lift = (scale - 1) * 14;
    const isHovered = hoveredKey === item.key;

    return (
      <div
        id={elId}
        key={item.key}
        onMouseEnter={() => setHoveredKey(item.key)}
        onMouseLeave={() => setHoveredKey((k) => (k === item.key ? null : k))}
        onClick={() => handleClick(item)}
        onContextMenu={(e) => handleContext(e, item)}
        style={{
          position: "relative",
          width: baseSize + (scale - 1) * baseSize * 0.68,
          height: baseSize + 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-end",
          cursor: "pointer",
          transition: mouseX === null ? "width 0.22s cubic-bezier(0.22,1,0.36,1)" : "none",
        }}
      >
        {/* Floating Tooltip Bubble */}
        {isHovered && !menu && (
          <div
            className="anim-pop-in"
            style={{
              position: "absolute",
              bottom: size + lift + 18,
              whiteSpace: "nowrap",
              padding: "4px 10px",
              borderRadius: 9,
              background: "rgba(18, 22, 32, 0.88)",
              border: "1px solid rgba(255,255,255,0.22)",
              boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
              color: "#fff",
              fontSize: 11.5,
              fontWeight: 600,
              pointerEvents: "none",
              zIndex: 30,
            }}
          >
            {item.name}
            {item.kind === "trash" && trashCount > 0 ? ` (${trashCount})` : ""}
          </div>
        )}

        <div
          className={bouncingKey === item.key ? "anim-bounce" : ""}
          style={{
            transform: `translateY(${-lift}px)`,
            transition:
              mouseX === null
                ? "transform 0.22s cubic-bezier(0.22,1,0.36,1)"
                : "transform 0.06s linear",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppIcon
            name={item.name}
            path={item.path}
            kind={item.kind}
            dataUrl={item.iconDataUrl}
            size={size}
            trashCount={trashCount}
          />
        </div>

        {/* Active running indicator dot */}
        <div
          style={{
            width: item.isFocused ? 5.5 : 4,
            height: 4,
            borderRadius: 99,
            marginTop: 3,
            background: item.isRunning
              ? item.isFocused
                ? "#FFFFFF"
                : "rgba(255,255,255,0.72)"
              : "transparent",
            boxShadow: item.isRunning
              ? item.isFocused
                ? "0 0 8px rgba(255,255,255,0.95)"
                : "0 0 4px rgba(255,255,255,0.45)"
              : "none",
            transition: "all 0.2s ease",
          }}
        />
      </div>
    );
  };

  const settingsItem: DockItem = {
    key: "builtin-settings",
    name: "Settings",
    path: "builtin:settings",
    args: [],
    kind: "settings",
    isRunning: false,
    isFocused: false,
    hwnd: null,
    iconDataUrl: null,
  };

  const trashItem: DockItem = {
    key: "builtin-trash",
    name: "Trash",
    path: "builtin:trash",
    args: [],
    kind: "trash",
    isRunning: false,
    isFocused: false,
    hwnd: null,
    iconDataUrl: null,
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        paddingBottom: bottomMargin,
        position: "relative",
      }}
      onMouseEnter={() => setHoverEdge(true)}
      onMouseLeave={() => {
        setMouseX(null);
        setHoveredKey(null);
        setHoverEdge(false);
      }}
      onMouseMove={(e) => setMouseX(e.clientX)}
    >
      {/* Floating Context Menu */}
      {menu && (
        <div
          className="anim-pop-in"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            left: menu.x,
            top: menu.y,
            minWidth: 162,
            padding: 5,
            borderRadius: 12,
            background: "rgba(24, 28, 40, 0.92)",
            border: "1px solid rgba(255,255,255,0.22)",
            boxShadow: "0 14px 36px rgba(0,0,0,0.48)",
            color: "#fff",
            zIndex: 50,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <button
            className="dock-ctx-btn"
            onClick={() => handleClick(menu.item)}
          >
            {menu.item.kind === "trash" ? "Open Recycle Bin" : "Open / Focus"}
          </button>

          {menu.item.kind === "pinned" &&
            menu.item.path !== "spotlight:apps" && (
              <button
                className="dock-ctx-btn"
                onClick={() => {
                  api.unpinAppFromDock(menu.item.path).catch(() => {});
                  setMenu(null);
                }}
              >
                Remove from Dock
              </button>
            )}

          {menu.item.kind === "running" && (
            <button
              className="dock-ctx-btn"
              onClick={() => {
                api
                  .pinAppToDock(menu.item.name, menu.item.path, [])
                  .catch(() => {});
                setMenu(null);
              }}
            >
              Keep in Dock
            </button>
          )}

          {menu.item.isRunning && menu.item.hwnd && (
            <button
              className="dock-ctx-btn danger"
              onClick={() => {
                api.closeAppWindow(menu.item.hwnd!).catch(() => {});
                setMenu(null);
              }}
            >
              Quit App
            </button>
          )}

          {menu.item.kind === "trash" && (
            <button
              className="dock-ctx-btn danger"
              onClick={() => {
                api.runSystemAction("empty-trash").catch(() => {});
                setMenu(null);
              }}
            >
              Empty Trash
            </button>
          )}

          <div
            style={{
              height: 1,
              background: "rgba(255,255,255,0.14)",
              margin: "3px 4px",
            }}
          />
          <button
            className="dock-ctx-btn"
            onClick={() => {
              api.openSettingsTab("dock");
              setMenu(null);
            }}
          >
            Dock Settings…
          </button>
        </div>
      )}

      {/* Dock Glass Shelf — slides smoothly down on auto-hide */}
      <div
        ref={shelfRef}
        style={{
          transform: shouldHide ? "translateY(88px)" : "translateY(0)",
          opacity: shouldHide ? 0.15 : 1,
          transition:
            "transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease",
        }}
      >
        <GlassSurface
          ctx={ctx}
          borderRadius={24}
          offsetY={0}
          style={{
            overflow: "visible",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: 6,
              padding: "6px 12px 4px 12px",
              height: baseSize + 20,
            }}
          >
            {pinnedItems.map(renderIcon)}

            {extraRunningItems.length > 0 && (
              <>
                <div
                  style={{
                    width: 1,
                    height: baseSize * 0.68,
                    background: "var(--separator)",
                    alignSelf: "center",
                    margin: "0 4px",
                  }}
                />
                {extraRunningItems.map(renderIcon)}
              </>
            )}

            <div
              style={{
                width: 1,
                height: baseSize * 0.68,
                background: "var(--separator)",
                alignSelf: "center",
                margin: "0 4px",
              }}
            />

            {renderIcon(settingsItem)}
            {renderIcon(trashItem)}
          </div>
        </GlassSurface>
      </div>

      <style>{`
        .dock-ctx-btn {
          text-align: left;
          padding: 6px 10px;
          border-radius: 7px;
          font-size: 12px;
          font-weight: 500;
          color: rgba(255,255,255,0.92);
          transition: background 0.12s ease;
        }
        .dock-ctx-btn:hover {
          background: rgba(10, 132, 255, 0.85);
        }
        .dock-ctx-btn.danger:hover {
          background: rgba(255, 69, 58, 0.85);
        }
      `}</style>
    </div>
  );
};
