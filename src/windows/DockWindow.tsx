import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, onDockReveal } from "../api";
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
  const ctx = useWindowContext();
  const tick = useStateTick();
  const dominantRgb = tick?.dominant_rgb ?? ctx?.dominant_rgb;
  const { config } = useYangituConfig(dominantRgb);
  const shelfRef = useRef<HTMLDivElement>(null);
  const shelfInnerRef = useRef<HTMLDivElement>(null);

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [bouncingKey, setBouncingKey] = useState<string | null>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [edgeRevealed, setEdgeRevealed] = useState(false);
  const [scales, setScales] = useState<Record<string, number>>({});

  // Smooth rAF spring-damped magnification refs (ZERO getBoundingClientRect feedback loop!)
  const hoverTargetXRef = useRef<number | null>(null);
  const smoothXRef = useRef<number>(0);
  const smoothIntensityRef = useRef<number>(0);
  const shelfLeftRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  const runningApps = tick?.running_apps ?? [];
  const trashCount = tick?.recycle_bin.item_count ?? 0;
  const shouldHide = !!tick?.dock_should_autohide && !edgeRevealed && !menu;

  useEffect(() => {
    const unlistenP = onDockReveal((revealed) => setEdgeRevealed(revealed));
    return () => {
      unlistenP.then((u) => u());
    };
  }, []);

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

  const maxAvailW = Math.max(250, (ctx?.screen_w ?? 1536) - 24);
  const fitIcon = Math.max(24, Math.min(56, (maxAvailW - 128) / Math.max(4, totalCount) - 8));
  const baseSize = Math.min(Math.max(28, config.dock.icon_size || 34), fitIcon);
  const turbo = !!config.turbo_mode;
  const indicatorColor = config.dock.indicator_color || "#FFFFFF";
  const maxMag = turbo ? 1.0 : Math.max(1.0, Math.min(2.0, config.dock.magnification || 1.45));
  const bottomMargin = Math.max(0, Math.min(32, config.dock.bottom_margin ?? 6));
  const padTop = baseSize <= 36 ? 8 : baseSize <= 44 ? 9 : 10;
  const padBottom = baseSize <= 36 ? 5 : 6;
  const padX = baseSize <= 36 ? 11 : baseSize <= 44 ? 13 : 15;
  const shelfHeight = baseSize + padTop + padBottom + 7;
  const shellRadius = Math.round(baseSize * 0.4 + 6);
  const shellGap = baseSize <= 36 ? 5 : 7;
  const shellPad = `${padTop}px ${padX}px ${padBottom}px ${padX}px`;

  const settingsItem: DockItem = useMemo(
    () => ({
      key: "builtin-settings",
      name: "Settings",
      path: "builtin:settings",
      args: [],
      kind: "settings",
      isRunning: false,
      isFocused: false,
      hwnd: null,
      iconDataUrl: null,
    }),
    []
  );

  const trashItem: DockItem = useMemo(
    () => ({
      key: "builtin-trash",
      name: "Trash",
      path: "builtin:trash",
      args: [],
      kind: "trash",
      isRunning: false,
      isFocused: false,
      hwnd: null,
      iconDataUrl: null,
    }),
    []
  );

  // Pure mathematical REST center X for every icon inside the shelf (never shifts during zoom!)
  const restCenters = useMemo(() => {
    const centers: { key: string; cx: number }[] = [];
    let cursor = padX;
    const sepWidth = 1 + 6; // width:1 + margin:"0 3px"
    for (let i = 0; i < pinnedItems.length; i++) {
      centers.push({ key: pinnedItems[i].key, cx: cursor + baseSize / 2 });
      cursor += baseSize + shellGap;
    }
    if (extraRunningItems.length > 0) {
      cursor += sepWidth + shellGap;
      for (let i = 0; i < extraRunningItems.length; i++) {
        centers.push({ key: extraRunningItems[i].key, cx: cursor + baseSize / 2 });
        cursor += baseSize + shellGap;
      }
    }
    cursor += sepWidth + shellGap;
    centers.push({ key: settingsItem.key, cx: cursor + baseSize / 2 });
    cursor += baseSize + shellGap;
    centers.push({ key: trashItem.key, cx: cursor + baseSize / 2 });
    return centers;
  }, [pinnedItems, extraRunningItems, settingsItem, trashItem, padX, baseSize, shellGap]);

  const restCentersRef = useRef(restCenters);
  restCentersRef.current = restCenters;
  const magConfigRef = useRef({ baseSize, maxMag, turbo });
  magConfigRef.current = { baseSize, maxMag, turbo };

  const startMagLoop = () => {
    if (rafRef.current !== null) return;
    const step = () => {
      const { baseSize: bs, maxMag: mm, turbo: tb } = magConfigRef.current;
      const targetX = hoverTargetXRef.current;
      const targetInt = !tb && mm > 1.01 && targetX !== null ? 1 : 0;

      if (targetX !== null) {
        if (smoothIntensityRef.current < 0.02) {
          smoothXRef.current = targetX;
        } else {
          smoothXRef.current += (targetX - smoothXRef.current) * 0.28;
        }
      }
      smoothIntensityRef.current += (targetInt - smoothIntensityRef.current) * 0.22;

      const inten = smoothIntensityRef.current;
      if (inten < 0.004 && targetInt === 0) {
        smoothIntensityRef.current = 0;
        rafRef.current = null;
        setScales({});
        return;
      }

      const radius = bs * 2.55;
      const sx = smoothXRef.current;
      const next: Record<string, number> = {};
      for (const item of restCentersRef.current) {
        const dist = Math.abs(sx - item.cx);
        if (dist < radius) {
          const t = Math.cos((dist / radius) * (Math.PI / 2));
          next[item.key] = 1 + (mm - 1) * inten * t * t;
        } else {
          next[item.key] = 1;
        }
      }
      setScales(next);
      rafRef.current = window.requestAnimationFrame(step);
    };
    rafRef.current = window.requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const handleClick = (item: DockItem) => {
    setMenu(null);
    if (!turbo) {
      setBouncingKey(item.key);
      window.setTimeout(() => setBouncingKey(null), 700);
    }

    if (item.kind === "settings") {
      api.openSettingsTab("appearance");
      return;
    }
    if (item.kind === "trash") {
      api.runSystemAction("open_recycle_bin");
      return;
    }
    if (item.path === "spotlight:apps") {
      if (config.dock.launchpad_action === "windows-start") {
        api.runSystemAction("open-windows-start").catch(() => {});
      } else {
        api.openSpotlightCategory("apps");
      }
      return;
    }
    const elId = `dock-item-${item.key.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const el = document.getElementById(elId);
    const iconCenterX = el
      ? (ctx?.win_x ?? 0) + el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2
      : (ctx?.screen_w ?? 1536) / 2;
    api.focusOrLaunchApp(item.hwnd, item.path, item.args, iconCenterX).catch(() => {});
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
    const scale = scales[item.key] ?? 1;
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
          width: baseSize + (scale - 1) * baseSize * 0.56,
          height: baseSize + 7,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-end",
          cursor: "pointer",
          flexShrink: 0,
        }}
      >
        {/* Floating Tooltip Bubble */}
        {isHovered && !menu && (
          <div
            className="anim-pop-in"
            style={{
              position: "absolute",
              bottom: baseSize * scale + lift + 14,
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
            {item.path === "spotlight:apps" && config.dock.launchpad_action === "windows-start"
              ? "Windows Home"
              : item.name}
            {item.kind === "trash" && trashCount > 0 ? ` (${trashCount})` : ""}
          </div>
        )}

        <div
          className={bouncingKey === item.key ? "anim-bounce" : ""}
          style={{
            transform: `translateY(${-lift}px) scale(${scale})`,
            transformOrigin: "bottom center",
            willChange: "transform",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppIcon
            name={item.name}
            path={item.path}
            kind={item.kind}
            finderIconStyle={config.dock.finder_icon_style}
            dataUrl={item.iconDataUrl}
            size={baseSize}
            trashCount={trashCount}
          />
        </div>

        {/* Active running indicator dot (customizable color) */}
        <div
          style={{
            width: item.isFocused ? 5.5 : 4,
            height: 4,
            borderRadius: 99,
            marginTop: 3,
            background: item.isRunning ? indicatorColor : "transparent",
            opacity: item.isRunning ? (item.isFocused ? 1 : 0.68) : 0,
            boxShadow: item.isRunning
              ? item.isFocused
                ? `0 0 8px ${indicatorColor}`
                : `0 0 4px ${indicatorColor}`
              : "none",
            transition: turbo ? "none" : "all 0.2s ease",
          }}
        />
      </div>
    );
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
      onMouseEnter={(e) => {
        if (shelfInnerRef.current) {
          shelfLeftRef.current = shelfInnerRef.current.getBoundingClientRect().left;
        }
        hoverTargetXRef.current = e.clientX - shelfLeftRef.current;
        startMagLoop();
      }}
      onMouseLeave={() => {
        hoverTargetXRef.current = null;
        setHoveredKey(null);
        startMagLoop();
      }}
      onMouseMove={(e) => {
        if (hoverTargetXRef.current === null && shelfInnerRef.current) {
          shelfLeftRef.current = shelfInnerRef.current.getBoundingClientRect().left;
        }
        hoverTargetXRef.current = e.clientX - shelfLeftRef.current;
        startMagLoop();
      }}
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
          transform: shouldHide ? "translateY(118%) scale(0.96)" : "translateY(0) scale(1)",
          opacity: shouldHide ? 0 : 1,
          pointerEvents: shouldHide ? "none" : "auto",
          willChange: "transform, opacity",
          transition: turbo
            ? "transform 0.04s linear, opacity 0.04s linear"
            : shouldHide
              ? "transform 0.44s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.34s ease"
              : "transform 0.42s cubic-bezier(0.22, 1.06, 0.36, 1), opacity 0.28s ease",
        }}
      >
        <GlassSurface
          ctx={ctx}
          borderRadius={shellRadius}
          offsetY={0}
          style={{
            overflow: "visible",
          }}
        >
          <div
            ref={shelfInnerRef}
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: shellGap,
              padding: shellPad,
              height: shelfHeight,
            }}
          >
            {pinnedItems.map(renderIcon)}

            {extraRunningItems.length > 0 && (
              <>
                <div
                  style={{
                    width: 1,
                    height: baseSize * 0.62,
                    background: "var(--separator)",
                    alignSelf: "center",
                    margin: "0 3px",
                  }}
                />
                {extraRunningItems.map(renderIcon)}
              </>
            )}

            <div
              style={{
                width: 1,
                height: baseSize * 0.62,
                background: "var(--separator)",
                alignSelf: "center",
                margin: "0 3px",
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
