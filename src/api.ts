import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import type {
  AboutPcInfo,
  AppWindowPreview,
  AppointmentItem,
  AudioSessionItem,
  AudioState,
  BrightnessState,
  ClipboardEntry,
  CrashLogStatus,
  GamingStatus,
  GCalSyncStatus,
  HudEvent,
  InstalledApp,
  LyricsPayload,
  MonitorMetrics,
  NotifHistoryItem,
  YangituConfig,
  QuickShareStatus,
  RemovableDriveInfo,
  ScreenshotEvent,
  SocialNotifEvent,
  SpotlightResult,
  StateTick,
  StickyNoteItem,
  TestCrashResult,
  TrayAppItem,
  UpdateInfo,
  WifiStatus,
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
  focusOrLaunchApp: (
    hwnd: number | null,
    path: string,
    args: string[] = [],
    iconX?: number
  ) => invoke<void>("focus_or_launch_app", { hwnd, path, args, iconX: iconX ?? null }),
  closeAppWindow: (hwnd: number) => invoke<void>("close_app_window", { hwnd }),
  getInstalledApps: () => invoke<InstalledApp[]>("get_installed_apps"),
  rescanInstalledApps: () => invoke<InstalledApp[]>("rescan_installed_apps"),
  pinAppToDock: (name: string, path: string, args: string[] = []) =>
    invoke<YangituConfig>("pin_app_to_dock", { name, path, args }),
  unpinAppFromDock: (path: string) =>
    invoke<YangituConfig>("unpin_app_from_dock", { path }),
  reorderDockPinnedApps: (orderedIds: string[]) =>
    invoke<YangituConfig>("reorder_dock_pinned_apps", { orderedIds }),
  resizeNotch: (
    expanded: boolean,
    hasMedia?: boolean,
    mode?: string,
    widthHint?: number
  ) =>
    invoke<void>("resize_notch", {
      expanded,
      hasMedia,
      mode: mode ?? null,
      widthHint: widthHint ?? null,
    }),
  getCurrentLyrics: () => invoke<LyricsPayload | null>("get_current_lyrics"),
  addShelfItems: (paths: string[]) =>
    invoke<YangituConfig>("add_shelf_items", { paths }),
  removeShelfItem: (id: string) =>
    invoke<YangituConfig>("remove_shelf_item", { id }),
  clearShelf: () => invoke<YangituConfig>("clear_shelf"),
  resizeDockToFit: (totalItems: number) =>
    invoke<void>("resize_dock_to_fit", { totalItems }),
  setDockHitbox: (
    shelfW: number,
    shelfH: number,
    bottomMargin: number,
    popupRect?: [number, number, number, number] | null
  ) =>
    invoke<void>("set_dock_hitbox", {
      shelfW,
      shelfH,
      bottomMargin,
      popupRect: popupRect ?? null,
    }),
  getAppWindowPreviews: (exePath: string) =>
    invoke<AppWindowPreview[]>("get_app_window_previews", { exePath }),
  focusWindowByHwnd: (hwnd: number) =>
    invoke<void>("focus_window_by_hwnd", { hwnd }),
  getMonitorMetrics: () => invoke<MonitorMetrics>("get_monitor_metrics"),
  getGamingStatus: () => invoke<GamingStatus>("get_gaming_status"),
  getAudio: () => invoke<AudioState>("get_audio"),
  setVolume: (level: number) => invoke<AudioState>("set_volume", { level }),
  setMute: (muted: boolean) => invoke<AudioState>("set_mute", { muted }),
  getDisplayBrightness: () =>
    invoke<BrightnessState>("get_display_brightness"),
  setDisplayBrightness: (level: number) =>
    invoke<BrightnessState>("set_display_brightness", { level }),
  testBatteryHud: (charging: boolean) =>
    invoke<void>("test_battery_hud", { charging }),
  testLowBatteryHud: () => invoke<void>("test_low_battery_hud"),
  setFocusMode: (active: boolean, profile: string, durationMins: number) =>
    invoke<void>("set_focus_mode", { active, profile, durationMins }),
  notifyFocusComplete: (profile: string) =>
    invoke<void>("notify_focus_complete", { profile }),
  pickQuickShareFile: () =>
    invoke<YangituConfig | null>("pick_quick_share_file"),
  quickShareSend: (path?: string | null) =>
    invoke<string>("quick_share_send", { path: path ?? null }),
  quickShareLanLink: (path: string) =>
    invoke<string>("quick_share_lan_link", { path }),
  getQuickShareStatus: () =>
    invoke<QuickShareStatus>("get_quick_share_status"),
  addAppointment: (date: string, time: string, title: string) =>
    invoke<YangituConfig>("add_appointment", { date, time, title }),
  removeAppointment: (id: string) =>
    invoke<YangituConfig>("remove_appointment", { id }),
  triggerMedia: (action: "toggle" | "next" | "prev" | "play" | "pause") =>
    invoke<boolean>("trigger_media", { action }),
  seekMedia: (positionSecs: number) =>
    invoke<boolean>("seek_media_position", { positionSecs }),
  querySpotlight: (query: string, category: string) =>
    invoke<SpotlightResult[]>("query_spotlight", { query, category }),
  getClipboardItems: () => invoke<ClipboardEntry[]>("get_clipboard_items"),
  copyText: (text: string) => invoke<void>("copy_text", { text }),
  runSystemAction: (action: string) =>
    invoke<void>("run_system_action", { action }),
  getAboutInfo: () => invoke<AboutPcInfo>("get_about_info"),
  getUpdateStatus: () => invoke<UpdateInfo>("get_update_status"),
  checkForUpdates: () => invoke<UpdateInfo>("check_for_updates"),
  openUpdateUrl: (url: string) => invoke<void>("open_update_url", { url }),
  getStateSnapshot: () => invoke<StateTick>("get_state_snapshot"),
  hideWindowByLabel: (label: string) =>
    invoke<void>("hide_window_by_label", { label }),
  openSettingsTab: (tab: string) => invoke<void>("open_settings_tab", { tab }),
  openNotchTab: (tab: string) => invoke<void>("open_notch_tab", { tab }),
  openSpotlightCategory: (category: string) =>
    invoke<void>("open_spotlight_category", { category }),
  reportFrontendCrash: (source: string, message: string, stack: string) =>
    invoke<void>("report_frontend_crash", { source, message, stack }),
  sendTestCrashReport: () =>
    invoke<TestCrashResult>("send_test_crash_report"),
  getCrashLogStatus: () => invoke<CrashLogStatus>("get_crash_log_status"),
  openCrashLogsFolder: () => invoke<void>("open_crash_logs_folder"),
  toggleSettingsMaximize: () => invoke<boolean>("toggle_settings_maximize"),
  listTrayApps: () => invoke<TrayAppItem[]>("list_tray_apps"),
  activateTrayApp: (exePath: string, hwnd: number | null) =>
    invoke<void>("activate_tray_app", { exePath, hwnd }),
  quitTrayApp: (pid: number, hwnd: number | null) =>
    invoke<void>("quit_tray_app", { pid, hwnd }),
  toggleTrayPopover: () => invoke<void>("toggle_tray_popover"),
  toggleUsbPopover: () => invoke<void>("toggle_usb_popover"),
  togglePowerPopover: () => invoke<void>("toggle_power_popover"),
  toggleVolumePopover: () => invoke<void>("toggle_volume_popover"),
  toggleWifiPopover: () => invoke<void>("toggle_wifi_popover"),
  toggleSystemPopover: () => invoke<void>("toggle_system_popover"),
  saveStickyNote: (id: string | null, text: string, color: string) =>
    invoke<StickyNoteItem[]>("save_sticky_note", { id, text, color }),
  deleteStickyNote: (id: string) =>
    invoke<StickyNoteItem[]>("delete_sticky_note", { id }),
  nudgeLyricsOffset: (deltaSecs: number, trackKey?: string | null) =>
    invoke<number>("nudge_lyrics_offset", { deltaSecs, trackKey: trackKey ?? null }),
  resetLyricsOffset: (trackKey?: string | null) =>
    invoke<void>("reset_lyrics_offset", { trackKey: trackKey ?? null }),
  listAudioSessions: () => invoke<AudioSessionItem[]>("list_audio_sessions"),
  setAppVolume: (pid: number, volume: number) =>
    invoke<void>("set_app_volume", { pid, volume }),
  setAppMute: (pid: number, muted: boolean) =>
    invoke<void>("set_app_mute", { pid, muted }),
  getWifiStatus: () => invoke<WifiStatus>("get_wifi_status"),
  scanWifi: () => invoke<void>("scan_wifi"),
  connectWifi: (ssid: string, password?: string | null, hidden?: boolean) =>
    invoke<string>("connect_wifi", {
      ssid,
      password: password ?? null,
      hidden: hidden ?? false,
    }),
  disconnectWifi: () => invoke<string>("disconnect_wifi"),
  setWifiRadio: (enabled: boolean) => invoke<void>("set_wifi_radio", { enabled }),
  openScreenshotFile: (filePath?: string | null) =>
    invoke<void>("open_screenshot_file", { filePath: filePath ?? null }),
  listUsbDrives: () => invoke<RemovableDriveInfo[]>("list_usb_drives"),
  ejectUsbDrive: (letter: string) => invoke<string>("eject_usb_drive", { letter }),
  openUsbDrive: (letter: string) => invoke<void>("open_usb_drive", { letter }),
  getNotificationHistory: () => invoke<NotifHistoryItem[]>("get_notification_history"),
  clearNotificationHistory: () => invoke<void>("clear_notification_history"),
  removeNotificationHistoryItem: (id: string) =>
    invoke<void>("remove_notification_history_item", { id }),
  quitYangitu: () => invoke<void>("quit_yangitu"),
  syncGoogleCalendar: (url?: string) =>
    invoke<GCalSyncStatus>("sync_google_calendar", { url: url ?? null }),
  getGoogleCalendarEvents: () =>
    invoke<AppointmentItem[]>("get_google_calendar_events"),
  testWhatsappNotif: () => invoke<void>("test_whatsapp_notif"),
  testCallNotif: () => invoke<void>("test_call_notif"),
  focusNotificationApp: (appKind: string) =>
    invoke<void>("focus_notification_app", { appKind }),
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

export function onDockReveal(cb: (revealed: boolean) => void): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:dock-reveal", (e) => cb(e.payload));
}

export function onLyricsUpdated(
  cb: (payload: LyricsPayload) => void
): Promise<UnlistenFn> {
  return listen<LyricsPayload>("yangitu:lyrics-updated", (e) => cb(e.payload));
}

export function onHudEvent(
  cb: (payload: HudEvent) => void
): Promise<UnlistenFn> {
  return listen<HudEvent>("yangitu:hud-event", (e) => cb(e.payload));
}

export function onNotchProximity(
  cb: (near: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:notch-proximity", (e) => cb(e.payload));
}

export function onNotchForceCollapse(cb: () => void): Promise<UnlistenFn> {
  return listen("yangitu:notch-force-collapse", () => cb());
}

export function onNotchOpenTab(
  cb: (tab: string) => void
): Promise<UnlistenFn> {
  return listen<string>("yangitu:notch-open-tab", (e) => cb(e.payload));
}

export function onWindowResized(
  cb: (maximized: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:window-resized", (e) => cb(e.payload));
}

export function onTrayPopoverState(
  cb: (open: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:tray-popover-state", (e) => cb(e.payload));
}

export function onSocialNotif(
  cb: (ev: SocialNotifEvent) => void
): Promise<UnlistenFn> {
  return listen<SocialNotifEvent>("yangitu:social-notif", (e) => cb(e.payload));
}

export function onGCalUpdated(
  cb: (events: AppointmentItem[]) => void
): Promise<UnlistenFn> {
  return listen<AppointmentItem[]>("yangitu:gcal-updated", (e) => cb(e.payload));
}

export function onUsbPopoverState(
  cb: (open: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:usb-popover-state", (e) => cb(e.payload));
}

export function onNotifHistoryUpdated(
  cb: (items: NotifHistoryItem[]) => void
): Promise<UnlistenFn> {
  return listen<NotifHistoryItem[]>("yangitu:notif-history-updated", (e) => cb(e.payload));
}

export function onPowerPopoverState(
  cb: (open: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:power-popover-state", (e) => cb(e.payload));
}

export function onVolumePopoverState(
  cb: (open: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:volume-popover-state", (e) => cb(e.payload));
}

export function onWifiPopoverState(
  cb: (open: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:wifi-popover-state", (e) => cb(e.payload));
}

export function onSystemPopoverState(
  cb: (open: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:system-popover-state", (e) => cb(e.payload));
}

export function onStatusPillsVisible(
  cb: (visible: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("yangitu:status-pills-visible", (e) => cb(e.payload));
}

export function onAudioUpdated(
  cb: (audio: AudioState) => void
): Promise<UnlistenFn> {
  return listen<AudioState>("yangitu:audio-updated", (e) => cb(e.payload));
}

export function onWifiUpdated(
  cb: (wifi: { radio_on: boolean; connected: boolean; signal: number }) => void
): Promise<UnlistenFn> {
  return listen<{ radio_on: boolean; connected: boolean; signal: number }>(
    "yangitu:wifi-updated",
    (e) => cb(e.payload)
  );
}

export function onUpdateAvailable(
  cb: (info: UpdateInfo) => void
): Promise<UnlistenFn> {
  return listen<UpdateInfo>("yangitu:update-available", (e) => cb(e.payload));
}

export function onScreenshotNotif(
  cb: (ev: ScreenshotEvent) => void
): Promise<UnlistenFn> {
  return listen<ScreenshotEvent>("yangitu:screenshot-notif", (e) => cb(e.payload));
}

export function onDisplayChanged(
  cb: (metrics: MonitorMetrics) => void
): Promise<UnlistenFn> {
  return listen<MonitorMetrics>("yangitu:display-changed", (e) => cb(e.payload));
}

export function onGamingStatus(
  cb: (status: GamingStatus) => void
): Promise<UnlistenFn> {
  return listen<GamingStatus>("yangitu:gaming-status", (e) => cb(e.payload));
}

export function onSettingsCloseRequested(cb: () => void): Promise<UnlistenFn> {
  return listen<void>("yangitu:settings-close-requested", () => cb());
}
