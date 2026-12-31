import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { api, onDockReveal } from "../api";
import { AppIcon } from "../components/AppIcon";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";
import type { AppWindowPreview, InstalledApp, RunningApp } from "../types";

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
  const [previewItem, setPreviewItem] = useState<DockItem | null>(null);
  const [previewWindows, setPreviewWindows] = useState<AppWindowPreview[]>([]);
  const [previewAnchorX, setPreviewAnchorX] = useState<number>(0);
  const [hoveredPreviewHwnd, setHoveredPreviewHwnd] = useState<number | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [addQuery, setAddQuery] = useState("");
  const [dragDock, setDragDock] = useState<{
    id: string;
    path: string;
    name: string;
    iconDataUrl: string | null;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    dragging: boolean;
  } | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const previewLeaveTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const menuBoxRef = useRef<HTMLDivElement>(null);
  const addPickerBoxRef = useRef<HTMLDivElement>(null);
  const donePillRef = useRef<HTMLButtonElement>(null);
  const pinnedRowRef = useRef<HTMLDivElement>(null);
  const overPreviewRef = useRef(false);
  const editModeRef = useRef(editMode);
  editModeRef.current = editMode;
  const dragDockRef = useRef(dragDock);
  dragDockRef.current = dragDock;
  const dropIndexRef = useRef(dropIndex);
  dropIndexRef.current = dropIndex;

  // Smooth rAF spring-damped magnification refs (ZERO getBoundingClientRect feedback loop!)
  const hoverTargetXRef = useRef<number | null>(null);
  const smoothXRef = useRef<number>(0);
  const smoothIntensityRef = useRef<number>(0);
  const shelfLeftRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  const runningApps = tick?.running_apps ?? [];
  const trashCount = tick?.recycle_bin.item_count ?? 0;
  const shouldHide =
    !!tick?.dock_should_autohide && !edgeRevealed && !menu && !editMode && !showAddPicker;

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
      totalCount: pinned.length + extra.length + 2 + (editMode ? 1 : 0), // + Settings, Trash & optional + slot
    };
  }, [config.dock.pinned_apps, config.dock.show_running_apps, runningApps, editMode]);

  const pinnedItemsRef = useRef(pinnedItems);
  pinnedItemsRef.current = pinnedItems;

  const filteredAddApps = useMemo(() => {
    const pinnedPaths = new Set(config.dock.pinned_apps.map((p) => p.path.toLowerCase()));
    const q = addQuery.trim().toLowerCase();
    return installedApps.filter((a) => {
      if (pinnedPaths.has(a.path.toLowerCase())) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || a.path.toLowerCase().includes(q);
    });
  }, [installedApps, config.dock.pinned_apps, addQuery]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowAddPicker(false);
        setEditMode(false);
        setMenu(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (editMode) {
      setScales({});
      hoverTargetXRef.current = null;
      dismissPreview();
    } else {
      setShowAddPicker(false);
      setAddQuery("");
    }
  }, [editMode]);

  useEffect(() => {
    if (!showAddPicker) return;
    api
      .getInstalledApps()
      .then((list) => setInstalledApps(list))
      .catch(() => {});
  }, [showAddPicker]);

  // Dynamically fit dock window and auto-shrink icons when many apps are open
  useEffect(() => {
    api.resizeDockToFit(totalCount).catch(() => {});
  }, [
    totalCount,
    config.auto_scale_monitor,
    config.dock.icon_size,
    config.dock.magnification,
    config.dock.bottom_margin,
    config.dock.hide_windows_taskbar,
    config.dock.show_window_preview,
    tick?.monitor?.auto_ui_scale,
  ]);

  useEffect(() => {
    const closeMenu = () => setMenu(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, []);

  const uiScale = config.auto_scale_monitor
    ? Math.max(0.9, Math.min(1.32, tick?.monitor?.auto_ui_scale ?? 1.0))
    : 1.0;
  const maxAvailW = Math.max(250, (ctx?.screen_w ?? 1536) - 24);
  const fitIcon = Math.max(24, Math.min(68, (maxAvailW - 128) / Math.max(4, totalCount) - 8));
  const baseSize = Math.min(Math.max(28, (config.dock.icon_size || 34) * uiScale), fitIcon);
  const showAppLabels = config.dock.show_app_labels ?? true;
  const showWindowPreview = config.dock.show_window_preview ?? true;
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
  const magConfigRef = useRef({ baseSize, maxMag, turbo, editMode });
  magConfigRef.current = { baseSize, maxMag, turbo, editMode };

  const startMagLoop = () => {
    if (rafRef.current !== null) return;
    const step = () => {
      const { baseSize: bs, maxMag: mm, turbo: tb, editMode: em } = magConfigRef.current;
      const targetX = em || dragDockRef.current?.dragging ? null : hoverTargetXRef.current;
      const targetInt = !tb && !em && mm > 1.01 && targetX !== null ? 1 : 0;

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

  const clearPreviewTimers = () => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (previewLeaveTimerRef.current !== null) {
      window.clearTimeout(previewLeaveTimerRef.current);
      previewLeaveTimerRef.current = null;
    }
  };

  const dismissPreview = () => {
    clearPreviewTimers();
    overPreviewRef.current = false;
    setPreviewItem(null);
    setPreviewWindows([]);
    setHoveredPreviewHwnd(null);
  };

  const schedulePreviewHide = () => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (previewLeaveTimerRef.current !== null) {
      window.clearTimeout(previewLeaveTimerRef.current);
    }
    previewLeaveTimerRef.current = window.setTimeout(() => {
      if (!overPreviewRef.current) {
        dismissPreview();
      }
    }, 220);
  };

  const schedulePreviewFetch = (item: DockItem, el: HTMLElement | null) => {
    if (!showWindowPreview || !item.isRunning || menu || item.kind === "settings" || item.kind === "trash") {
      return;
    }
    if (previewLeaveTimerRef.current !== null) {
      window.clearTimeout(previewLeaveTimerRef.current);
      previewLeaveTimerRef.current = null;
    }
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
    }
    const anchor = el
      ? el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2
      : window.innerWidth / 2;
    previewTimerRef.current = window.setTimeout(() => {
      previewTimerRef.current = null;
      api
        .getAppWindowPreviews(item.path)
        .then((list) => {
          if (list.length > 0) {
            setPreviewAnchorX(anchor);
            setPreviewItem(item);
            setPreviewWindows(list);
          } else {
            dismissPreview();
          }
        })
        .catch(() => dismissPreview());
    }, 160);
  };

  useEffect(() => {
    return () => {
      clearPreviewTimers();
      clearLongPress();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Global pointer drag-to-reorder pinned Dock icons (works inside or by dragging directly!)
  useEffect(() => {
    if (!dragDock) return;

    const calcDropIndex = (clientX: number, draggedId: string): number => {
      const root = pinnedRowRef.current;
      if (!root) return 0;
      const els = Array.from(
        root.querySelectorAll<HTMLElement>("[data-dock-pinned-id]")
      ).filter((el) => el.dataset.dockPinnedId !== draggedId);
      let idx = 0;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (clientX > r.left + r.width / 2) idx += 1;
      }
      return idx;
    };

    const onMove = (ev: PointerEvent) => {
      const cur = dragDockRef.current;
      if (!cur) return;
      const dist = Math.hypot(ev.clientX - cur.startX, ev.clientY - cur.startY);
      const threshold = editModeRef.current ? 5 : 8;
      const nextDragging = cur.dragging || dist >= threshold;
      if (nextDragging) {
        clearLongPress();
        suppressClickRef.current = true;
        dismissPreview();
        setMenu(null);
        setScales({});
        setDropIndex(calcDropIndex(ev.clientX, cur.id));
      }
      setDragDock({ ...cur, curX: ev.clientX, curY: ev.clientY, dragging: nextDragging });
    };

    const onUp = () => {
      clearLongPress();
      const cur = dragDockRef.current;
      const idx = dropIndexRef.current;
      if (cur?.dragging && idx !== null) {
        const currentIds = pinnedItemsRef.current.map((p) => p.pinnedId || p.path);
        const filtered = currentIds.filter((x) => x !== cur.id);
        const insertAt = Math.max(0, Math.min(idx, filtered.length));
        filtered.splice(insertAt, 0, cur.id);
        api.reorderDockPinnedApps(filtered).catch(() => {});
      }
      setDragDock(null);
      setDropIndex(null);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragDock?.id]);

  // Report exact tight Dock shelf + popup hitbox to Rust so area above the Dock is 100% click-through!
  useEffect(() => {
    const report = () => {
      const shelfRect = shelfRef.current?.getBoundingClientRect();
      const sw = shelfRect && shelfRect.width > 0 ? shelfRect.width : Math.max(240, totalCount * (baseSize + shellGap) + 32);
      const sh = shelfRect && shelfRect.height > 0 ? shelfRect.height : shelfHeight;
      let popupRect: [number, number, number, number] | null = null;
      const activeBox: HTMLElement | null = showAddPicker
        ? addPickerBoxRef.current
        : menu
          ? menuBoxRef.current
          : previewItem && previewWindows.length > 0
            ? previewBoxRef.current
            : editMode
              ? donePillRef.current
              : null;
      if (activeBox) {
        const r = activeBox.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          popupRect = [r.left, r.top, r.width, r.height];
        }
      }
      api.setDockHitbox(sw, sh, bottomMargin, popupRect).catch(() => {});
    };
    const id = window.requestAnimationFrame(report);
    return () => window.cancelAnimationFrame(id);
  }, [totalCount, baseSize, shellGap, shelfHeight, bottomMargin, menu, previewItem, previewWindows.length, shouldHide, editMode, showAddPicker, filteredAddApps.length]);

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

  const renderIcon = (item: DockItem, jiggleSeed = 0) => {
    const elId = `dock-item-${item.key.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const scale = editMode || dragDock?.dragging ? 1 : (scales[item.key] ?? 1);
    const lift = (scale - 1) * 14;
    const isHovered = hoveredKey === item.key;
    const isPreviewingThis =
      showWindowPreview && previewItem?.key === item.key && previewWindows.length > 0;
    const pinnedDragId = item.kind === "pinned" ? item.pinnedId || item.path : undefined;
    const isBeingDragged = !!dragDock?.dragging && dragDock.id === pinnedDragId;
    const canRemoveBadge = editMode && item.kind === "pinned" && item.path !== "spotlight:apps";
    const shouldJiggle = editMode && !turbo && !isBeingDragged && item.kind === "pinned";

    return (
      <div
        id={elId}
        key={item.key}
        data-dock-pinned-id={pinnedDragId}
        onMouseEnter={(e) => {
          setHoveredKey(item.key);
          if (!editMode && !dragDock?.dragging) {
            schedulePreviewFetch(item, e.currentTarget);
          }
        }}
        onMouseLeave={() => {
          setHoveredKey((k) => (k === item.key ? null : k));
          schedulePreviewHide();
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          clearLongPress();
          suppressClickRef.current = false;
          longPressTimerRef.current = window.setTimeout(() => {
            suppressClickRef.current = true;
            setEditMode(true);
            setMenu(null);
            dismissPreview();
          }, 450);
          if (item.kind === "pinned" && pinnedDragId) {
            setDragDock({
              id: pinnedDragId,
              path: item.path,
              name: item.name,
              iconDataUrl: item.iconDataUrl,
              startX: e.clientX,
              startY: e.clientY,
              curX: e.clientX,
              curY: e.clientY,
              dragging: false,
            });
          }
        }}
        onPointerUp={() => {
          clearLongPress();
        }}
        onPointerCancel={() => {
          clearLongPress();
        }}
        onClick={() => {
          if (suppressClickRef.current || dragDock?.dragging) return;
          if (editMode) return;
          dismissPreview();
          handleClick(item);
        }}
        onContextMenu={(e) => {
          clearLongPress();
          dismissPreview();
          handleContext(e, item);
        }}
        className={shouldJiggle ? "dock-jiggle" : ""}
        style={{
          position: "relative",
          width: baseSize + (scale - 1) * baseSize * 0.56,
          height: baseSize + 7,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-end",
          cursor: isBeingDragged ? "grabbing" : editMode && item.kind === "pinned" ? "grab" : "pointer",
          flexShrink: 0,
          opacity: isBeingDragged ? 0.28 : 1,
          userSelect: "none",
          animationDelay: shouldJiggle ? `${(jiggleSeed % 4) * -0.07}s` : undefined,
        }}
      >
        {/* Top-right × badge in Edit Mode to remove icon from Dock */}
        {canRemoveBadge && (
          <button
            type="button"
            title={tr(config.language, "dock.editDock")}
            onPointerDown={(e) => {
              e.stopPropagation();
              clearLongPress();
            }}
            onClick={(e) => {
              e.stopPropagation();
              api.unpinAppFromDock(item.path).catch(() => {});
            }}
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              width: 16,
              height: 16,
              borderRadius: 99,
              background: "rgba(235, 70, 62, 0.96)",
              border: "1.5px solid rgba(255,255,255,0.88)",
              boxShadow: "0 2px 6px rgba(0,0,0,0.38)",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 25,
              cursor: "pointer",
              padding: 0,
            }}
          >
            <X size={10} strokeWidth={3} />
          </button>
        )}

        {/* Floating Tooltip Bubble (controlled by Show App Name setting & hidden when Live Preview or Edit Mode is open) */}
        {showAppLabels && isHovered && !menu && !editMode && !isPreviewingThis && (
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
            iconStyle={config.icon_style}
            iconStyleTone={config.icon_style_tone}
            iconTintColor={
              !config.icon_tint_color || config.icon_tint_color === "auto"
                ? (tick?.dominant_hex ?? ctx?.dominant_hex ?? config.accent_color ?? "#0A84FF")
                : config.icon_tint_color
            }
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
        schedulePreviewHide();
      }}
      onMouseMove={(e) => {
        if (hoverTargetXRef.current === null && shelfInnerRef.current) {
          shelfLeftRef.current = shelfInnerRef.current.getBoundingClientRect().left;
        }
        hoverTargetXRef.current = e.clientX - shelfLeftRef.current;
        startMagLoop();
      }}
    >
      {/* Live Window Preview Strip for Running Apps */}
      {!menu && showWindowPreview && previewItem && previewWindows.length > 0 && (() => {
        const cardW = 168;
        const gap = 8;
        const totalStripW = previewWindows.length * cardW + (previewWindows.length - 1) * gap + 16;
        const clampedLeft = Math.max(
          8,
          Math.min(window.innerWidth - totalStripW - 8, previewAnchorX - totalStripW / 2)
        );
        const estStripH = 148;
        const maxBottom = Math.max(bottomMargin + shelfHeight + 6, window.innerHeight - estStripH - 8);
        const stripBottom = Math.min(
          maxBottom,
          bottomMargin + shelfHeight + Math.round(baseSize * (maxMag - 1)) + 14
        );
        return (
          <div
            ref={previewBoxRef}
            className="anim-pop-in"
            onMouseEnter={() => {
              overPreviewRef.current = true;
              if (previewLeaveTimerRef.current !== null) {
                window.clearTimeout(previewLeaveTimerRef.current);
                previewLeaveTimerRef.current = null;
              }
            }}
            onMouseLeave={() => {
              overPreviewRef.current = false;
              schedulePreviewHide();
            }}
            style={{
              position: "fixed",
              left: clampedLeft,
              bottom: stripBottom,
              padding: 8,
              borderRadius: 14,
              background: "rgba(18, 22, 32, 0.88)",
              backdropFilter: "blur(24px) saturate(160%)",
              border: "1px solid rgba(255,255,255,0.22)",
              boxShadow: "0 16px 40px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.22)",
              display: "flex",
              alignItems: "stretch",
              gap,
              maxWidth: window.innerWidth - 16,
              overflowX: "auto",
              zIndex: 45,
            }}
          >
            {previewWindows.map((win) => {
              const isCardHot = hoveredPreviewHwnd === win.hwnd;
              return (
                <div
                  key={win.hwnd}
                  onMouseEnter={() => setHoveredPreviewHwnd(win.hwnd)}
                  onMouseLeave={() => setHoveredPreviewHwnd((h) => (h === win.hwnd ? null : h))}
                  onClick={(e) => {
                    e.stopPropagation();
                    api.focusWindowByHwnd(win.hwnd).catch(() => {});
                    dismissPreview();
                  }}
                  style={{
                    width: cardW,
                    flexShrink: 0,
                    borderRadius: 10,
                    background: isCardHot ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.06)",
                    border: win.is_focused
                      ? "1px solid rgba(255,255,255,0.38)"
                      : "1px solid rgba(255,255,255,0.12)",
                    padding: 6,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    transition: "background 0.14s ease, border-color 0.14s ease",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                    <AppIcon
                      name={previewItem.name}
                      path={previewItem.path}
                      kind={previewItem.kind}
                      finderIconStyle={config.dock.finder_icon_style}
                      dataUrl={previewItem.iconDataUrl}
                      size={14}
                    />
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#FFFFFF",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {win.title}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        api.closeAppWindow(win.hwnd).catch(() => {});
                        setPreviewWindows((prev) => {
                          const next = prev.filter((x) => x.hwnd !== win.hwnd);
                          if (next.length === 0) dismissPreview();
                          return next;
                        });
                      }}
                      title="Close window"
                      style={{
                        width: 17,
                        height: 17,
                        borderRadius: 99,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: isCardHot ? "rgba(255,69,58,0.88)" : "rgba(255,255,255,0.14)",
                        color: "#FFFFFF",
                        opacity: isCardHot ? 1 : 0.72,
                        flexShrink: 0,
                      }}
                    >
                      <X size={10} strokeWidth={2.5} />
                    </button>
                  </div>
                  <div
                    style={{
                      width: "100%",
                      aspectRatio: "16 / 10",
                      borderRadius: 7,
                      overflow: "hidden",
                      background: "rgba(0,0,0,0.42)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {win.thumbnail_data_url ? (
                      <img
                        src={win.thumbnail_data_url}
                        alt={win.title}
                        draggable={false}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, opacity: 0.75 }}>
                        <AppIcon
                          name={previewItem.name}
                          path={previewItem.path}
                          kind={previewItem.kind}
                          finderIconStyle={config.dock.finder_icon_style}
                          dataUrl={previewItem.iconDataUrl}
                          size={24}
                        />
                        <span style={{ fontSize: 10, color: "rgba(255,255,255,0.7)" }}>
                          {win.is_minimized ? tr(config.language, "dock.minimized") : previewItem.name}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Floating Context Menu */}
      {menu && (
        <div
          ref={menuBoxRef}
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
              setEditMode((v) => !v);
              setMenu(null);
            }}
          >
            {editMode
              ? tr(config.language, "dock.doneEditing")
              : tr(config.language, "dock.editDock")}
          </button>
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

      {/* Floating Done Pill in Edit Mode */}
      {editMode && !showAddPicker && !menu && (
        <button
          ref={donePillRef}
          type="button"
          className="anim-pop-in"
          onClick={(e) => {
            e.stopPropagation();
            setEditMode(false);
          }}
          style={{
            position: "fixed",
            left: "50%",
            bottom: bottomMargin + shelfHeight + 12,
            transform: "translateX(-50%)",
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "5px 14px",
            borderRadius: 999,
            background: "rgba(22, 26, 36, 0.9)",
            border: "1px solid rgba(255,255,255,0.28)",
            boxShadow: "0 10px 26px rgba(0,0,0,0.42)",
            backdropFilter: "blur(20px)",
            color: "#FFFFFF",
            fontSize: 11.8,
            fontWeight: 650,
            cursor: "pointer",
            zIndex: 55,
          }}
        >
          <Check size={12.5} strokeWidth={2.8} />
          {tr(config.language, "dock.doneEditing")}
        </button>
      )}

      {/* Floating Add App Picker Popover (opened from empty + slot in Edit Mode) */}
      {showAddPicker && (
        <div
          ref={addPickerBoxRef}
          className="anim-pop-in"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            left: "50%",
            bottom: bottomMargin + shelfHeight + 12,
            transform: "translateX(-50%)",
            width: Math.min(280, Math.max(220, window.innerWidth - 20)),
            maxHeight: 204,
            padding: 10,
            borderRadius: 15,
            background: "rgba(20, 24, 34, 0.92)",
            border: "1px solid rgba(255,255,255,0.24)",
            boxShadow: "0 18px 42px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,255,255,0.2)",
            backdropFilter: "blur(24px) saturate(160%)",
            display: "flex",
            flexDirection: "column",
            gap: 7,
            zIndex: 60,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <span style={{ fontSize: 11.8, fontWeight: 700, color: "#FFFFFF" }}>
              {tr(config.language, "dock.addAppTitle")}
            </span>
            <button
              type="button"
              onClick={() => setShowAddPicker(false)}
              style={{
                width: 20,
                height: 20,
                borderRadius: 99,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(255,255,255,0.14)",
                color: "#FFFFFF",
                cursor: "pointer",
              }}
            >
              <X size={11} strokeWidth={2.5} />
            </button>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 9px",
              borderRadius: 9,
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.14)",
            }}
          >
            <Search size={12} color="rgba(255,255,255,0.6)" />
            <input
              autoFocus
              value={addQuery}
              onChange={(e) => setAddQuery(e.target.value)}
              placeholder={tr(config.language, "dock.searchApps")}
              style={{
                flex: 1,
                minWidth: 0,
                background: "transparent",
                border: "none",
                outline: "none",
                color: "#FFFFFF",
                fontSize: 11.5,
              }}
            />
          </div>
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 3,
              paddingRight: 2,
            }}
          >
            {filteredAddApps.length === 0 ? (
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.58)", textAlign: "center", padding: "16px 6px" }}>
                {tr(config.language, "dock.allPinned")}
              </div>
            ) : (
              filteredAddApps.slice(0, 40).map((a) => (
                <button
                  key={a.path}
                  type="button"
                  onClick={() => {
                    api.pinAppToDock(a.name, a.path, []).catch(() => {});
                  }}
                  className="dock-ctx-btn"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "5px 7px",
                    width: "100%",
                  }}
                >
                  <AppIcon name={a.name} path={a.path} size={18} />
                  <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {a.name}
                  </span>
                  <Plus size={12} strokeWidth={2.5} />
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Floating Drag Ghost Icon when Reordering */}
      {dragDock?.dragging && (
        <div
          style={{
            position: "fixed",
            left: dragDock.curX,
            top: dragDock.curY,
            transform: "translate(-50%, -50%) scale(1.08)",
            pointerEvents: "none",
            zIndex: 90,
            filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.45))",
          }}
        >
          <AppIcon
            name={dragDock.name}
            path={dragDock.path}
            kind="pinned"
            finderIconStyle={config.dock.finder_icon_style}
            iconStyle={config.icon_style}
            iconStyleTone={config.icon_style_tone}
            iconTintColor={
              !config.icon_tint_color || config.icon_tint_color === "auto"
                ? (tick?.dominant_hex ?? ctx?.dominant_hex ?? config.accent_color ?? "#0A84FF")
                : config.icon_tint_color
            }
            dataUrl={dragDock.iconDataUrl}
            size={baseSize}
          />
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
            <div
              ref={pinnedRowRef}
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: shellGap,
              }}
            >
              {(() => {
                const draggedId = dragDock?.dragging ? dragDock.id : null;
                const filteredForDrop = draggedId
                  ? pinnedItems.filter((p) => (p.pinnedId || p.path) !== draggedId)
                  : pinnedItems;
                const nodes: React.ReactNode[] = [];
                const dropBar = (k: string) => (
                  <div
                    key={k}
                    style={{
                      width: 3,
                      height: baseSize * 0.78,
                      borderRadius: 99,
                      background: "var(--accent)",
                      boxShadow: "0 0 8px var(--accent)",
                      alignSelf: "center",
                      flexShrink: 0,
                    }}
                  />
                );
                pinnedItems.forEach((item, idx) => {
                  const id = item.pinnedId || item.path;
                  const slotIdx = id === draggedId ? -1 : filteredForDrop.findIndex((p) => (p.pinnedId || p.path) === id);
                  if (draggedId && dropIndex !== null && slotIdx === dropIndex) {
                    nodes.push(dropBar(`dock-drop-${slotIdx}`));
                  }
                  nodes.push(renderIcon(item, idx));
                });
                if (draggedId && dropIndex !== null && dropIndex === filteredForDrop.length) {
                  nodes.push(dropBar("dock-drop-end"));
                }
                return nodes;
              })()}

              {/* Empty + Slot ("Kotak Kosong") to Add Apps in Edit Mode */}
              {editMode && (
                <button
                  type="button"
                  title={tr(config.language, "dock.addAppSlot")}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    clearLongPress();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAddPicker((s) => !s);
                    setMenu(null);
                  }}
                  style={{
                    width: baseSize,
                    height: baseSize,
                    marginBottom: 7,
                    borderRadius: Math.round(baseSize * 0.24),
                    border: "1.5px dashed rgba(255,255,255,0.44)",
                    background: showAddPicker ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)",
                    color: "rgba(255,255,255,0.88)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    flexShrink: 0,
                    transition: "background 0.14s ease, border-color 0.14s ease",
                  }}
                >
                  <Plus size={Math.max(14, Math.round(baseSize * 0.44))} strokeWidth={2.3} />
                </button>
              )}
            </div>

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
                {extraRunningItems.map((it, idx) => renderIcon(it, idx + pinnedItems.length))}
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

            {renderIcon(settingsItem, 0)}
            {renderIcon(trashItem, 1)}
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
        @keyframes dock-jiggle {
          0% { transform: rotate(-2.1deg); }
          50% { transform: rotate(2.1deg); }
          100% { transform: rotate(-2.1deg); }
        }
        .dock-jiggle {
          animation: dock-jiggle 0.28s ease-in-out infinite;
          transform-origin: center center;
        }
      `}</style>
    </div>
  );
};
