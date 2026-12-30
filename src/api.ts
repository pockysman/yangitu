import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import type {
  AboutPcInfo,
  AudioState,
  BrightnessState,
  ClipboardEntry,
  InstalledApp,
  YangituConfig,
  SpotlightResult,
  StateTick,
  WindowContextInfo,
} from "./types";

export const api = {
  getConfig: () => invoke<YangituConfig>("get_config"),
  updateConfig: (newConfig: YangituConfig) =>
    invoke<YangituConfig>("update_config", { newConfig }),
  getWindowContext: () => invoke<WindowContextInfo>("get_window_context"),
  getWallpaper: () => invoke<string | null>("get_wallpaper"),
  getAppIcon: (path: string) => invoke<string | null>("get_app_icon", { path }),
  launchApp: (path: string, args: string[] = []) =>
    invoke<void>("launch_app", { path, args }),
  focusOrLaunchApp: (hwnd: number | null, path: string, args: string[] = []) =>
    invoke<void>("focus_or_launch_app", { hwnd, path, args }),
  closeAppWindow: (hwnd: number) => invoke<void>("close_app_window", { hwnd }),
  getInstalledApps: () => invoke<InstalledApp[]>("get_installed_apps"),
  rescanInstalledApps: () => invoke<InstalledApp[]>("rescan_installed_apps"),
  pinAppToDock: (name: string, path: string, args: string[] = []) =>
    invoke<YangituConfig>("pin_app_to_dock", { name, path, args }),
  unpinAppFromDock: (path: string) =>
    invoke<YangituConfig>("unpin_app_from_dock", { path }),
  resizeNotch: (expanded: boolean, hasMedia?: boolean) =>
    invoke<void>("resize_notch", { expanded, hasMedia }),
  addShelfItems: (paths: string[]) =>
    invoke<YangituConfig>("add_shelf_items", { paths }),
  removeShelfItem: (id: string) =>
    invoke<YangituConfig>("remove_shelf_item", { id }),
  clearShelf: () => invoke<YangituConfig>("clear_shelf"),
  resizeDockToFit: (totalItems: number) =>
    invoke<void>("resize_dock_to_fit", { totalItems }),
  getAudio: () => invoke<AudioState>("get_audio"),
  setVolume: (level: number) => invoke<AudioState>("set_volume", { level }),
  setMute: (muted: boolean) => invoke<AudioState>("set_mute", { muted }),
  getDisplayBrightness: () =>
    invoke<BrightnessState>("get_display_brightness"),
  setDisplayBrightness: (level: number) =>
    invoke<BrightnessState>("set_display_brightness", { level }),
  triggerMedia: (action: "toggle" | "next" | "prev" | "play" | "pause") =>
    invoke<boolean>("trigger_media", { action }),
  querySpotlight: (query: string, category: string) =>
    invoke<SpotlightResult[]>("query_spotlight", { query, category }),
  getClipboardItems: () => invoke<ClipboardEntry[]>("get_clipboard_items"),
  copyText: (text: string) => invoke<void>("copy_text", { text }),
  runSystemAction: (action: string) =>
    invoke<void>("run_system_action", { action }),
  getAboutInfo: () => invoke<AboutPcInfo>("get_about_info"),
  getStateSnapshot: () => invoke<StateTick>("get_state_snapshot"),
  hideWindowByLabel: (label: string) =>
    invoke<void>("hide_window_by_label", { label }),
  openSettingsTab: (tab: string) => invoke<void>("open_settings_tab", { tab }),
  openSpotlightCategory: (category: string) =>
    invoke<void>("open_spotlight_category", { category }),
};

export function onConfigUpdated(
  cb: (cfg: YangituConfig) => void
): Promise<UnlistenFn> {
  return listen<YangituConfig>("yangitu:config-updated", (e) => cb(e.payload));
}

export function onStateTick(
  cb: (tick: StateTick) => void
): Promise<UnlistenFn> {
  return listen<StateTick>("yangitu:state-tick", (e) => cb(e.payload));
}

export function onSpotlightCategory(
  cb: (cat: string) => void
): Promise<UnlistenFn> {
  return listen<string>("yangitu:spotlight-category", (e) => cb(e.payload));
}

export function onSettingsTab(cb: (tab: string) => void): Promise<UnlistenFn> {
  return listen<string>("yangitu:settings-tab", (e) => cb(e.payload));
}
