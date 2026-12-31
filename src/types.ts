export type ThemeId =
  | "liquid-glass"
  | "frosted-dark"
  | "frosted-light";

export interface PinnedApp {
  id: string;
  name: string;
  path: string;
  args: string[];
  kind: "builtin" | "app" | string;
}

export interface ShelfItem {
  id: string;
  name: string;
  path: string;
  size_bytes: number;
}

export interface AppointmentItem {
  id: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM"
  title: string;
  source?: "local" | "google" | string;
}

export interface StickyNoteItem {
  id: string;
  text: string;
  color: "yellow" | "green" | "blue" | "pink" | "purple" | string;
  updated_at: number;
}

export interface SocialNotifEvent {
  id: string;
  kind: "whatsapp" | "message" | "call";
  app: "whatsapp" | "discord" | "telegram" | "line" | "phone" | string;
  sender: string;
  body: string;
  subtitle: string;
  avatar_data_url: string | null;
  timestamp_ms: number;
}

export interface GCalSyncStatus {
  ok: boolean;
  count: number;
  message: string;
  events: AppointmentItem[];
}

export interface GamingConfig {
  enabled: boolean;
  show_media_and_lyrics: boolean;
  show_notifications: boolean;
  custom_games: string[];
}

export interface GamingStatus {
  active: boolean;
  game_name: string | null;
  exe_name: string | null;
  reason: string;
}

export interface MonitorMetrics {
  physical_w: number;
  physical_h: number;
  logical_w: number;
  logical_h: number;
  scale_factor: number;
  auto_ui_scale: number;
  tier: string;
}

export interface AppWindowPreview {
  hwnd: number;
  title: string;
  is_minimized: boolean;
  is_focused: boolean;
  thumbnail_data_url: string | null;
}

export interface DockConfig {
  enabled: boolean;
  icon_size: number;
  magnification: number;
  bottom_margin: number;
  auto_hide: boolean;
  auto_hide_delay_secs?: number;
  hide_windows_taskbar: boolean;
  auto_hide_windows_taskbar?: boolean;
  show_running_apps: boolean;
  show_app_labels?: boolean;
  show_window_preview?: boolean;
  minimize_animation: boolean;
  window_animation_style?: "genie" | "slide" | string;
  finder_icon_style?: "finder" | "blue-folder" | "windows" | string;
  indicator_color?: string;
  launchpad_action: "spotlight" | "windows-start" | string;
  pinned_apps: PinnedApp[];
}

export interface NotchConfig {
  enabled: boolean;
  auto_hide: boolean;
  hover_sensitivity?: "low" | "medium" | "high" | string;
  show_idle_clock?: boolean;
  always_visible: boolean;
  show_visualizer: boolean;
  show_lyrics: boolean;
  romanize_lyrics?: boolean;
  lyric_font_size?: number;
  lyric_highlight_color?: string;
  lyric_color_match_artwork?: boolean;
  lyrics_offset_secs: number;
  lyrics_auto_sync?: boolean;
  lyrics_track_offsets?: Record<string, number>;
  show_sound_hud: boolean;
  show_brightness_hud: boolean;
  show_battery_hud: boolean;
  show_low_battery_hud: boolean;
  show_screenshot_hud?: boolean;
  show_whatsapp_hud?: boolean;
  show_call_hud?: boolean;
  low_battery_threshold: number;
  hide_native_osd: boolean;
  top_offset: number;
  scale: number;
  google_calendar_ics_url?: string;
  enabled_tabs?: string[];
  drop_shelf: ShelfItem[];
  appointments: AppointmentItem[];
  sticky_notes?: StickyNoteItem[];
}

export interface NotifHistoryItem {
  id: string;
  app: string;
  app_label: string;
  kind: string;
  sender: string;
  body: string;
  avatar_data_url?: string | null;
  timestamp_ms: number;
}

export interface RemovableDriveInfo {
  letter: string;
  label: string;
  total_gb: number;
  free_gb: number;
  fs_name: string;
}

export interface ScreenshotEvent {
  id: string;
  title: string;
  subtitle: string;
  file_path: string | null;
  preview_data_url: string;
  timestamp_ms: number;
}

export interface HudEvent {
  kind:
    | "volume"
    | "brightness"
    | "charging"
    | "unplugged"
    | "low-battery"
    | "focus-on"
    | "focus-off"
    | "focus-done"
    | "quick-share"
    | string;
  value: number;
  muted: boolean;
  label?: string | null;
}

export interface QuickShareStatus {
  google_quick_share_path: string | null;
  lan_ip: string | null;
  active_share_url: string | null;
  active_share_file: string | null;
}

export interface LyricLine {
  time_secs: number;
  text: string;
  romanized?: string | null;
}

export interface LyricsPayload {
  track_key: string;
  lines: LyricLine[];
  found: boolean;
  lrc_duration_secs?: number | null;
  is_music_video?: boolean;
  auto_sync_offset_secs?: number;
}

export interface AppNotifRule {
  enabled: boolean;
  duration_secs: number; // 0 = manual close only
  suppress_native_banner: boolean;
}

export interface NotificationsConfig {
  default_duration_secs: number;
  system_duration_secs: number;
  queue_instead_of_replace: boolean;
  whatsapp: AppNotifRule;
  discord: AppNotifRule;
  telegram: AppNotifRule;
  line: AppNotifRule;
  calls: AppNotifRule;
}

export interface WidgetsConfig {
  enabled: boolean;
  show_clock: boolean;
  show_system: boolean;
  show_calendar: boolean;
  show_notes: boolean;
  quick_notes: string;
}

export interface SpotlightConfig {
  hotkey: string;
  clipboard_history_enabled: boolean;
}

export interface CrashReportingConfig {
  enabled: boolean;
  github_repo: string;
  github_issue_number: number;
  github_token: string;
}

export interface CrashLogStatus {
  logs_dir: string;
  pending_count: number;
  sent_count: number;
  has_auth_token: boolean;
  auth_source: string;
  last_comment_url: string | null;
}

export interface TestCrashResult {
  ok: boolean;
  message: string;
  comment_url: string | null;
}

export interface YangituConfig {
  config_version: number;
  language: "en" | "id" | string;
  launch_at_startup: boolean;
  theme: ThemeId;
  accent_color: string;
  adaptive_wallpaper_tint: boolean;
  blur_intensity: number;
  glass_opacity?: number;
  menubar_enabled: boolean;
  menubar_transparent: boolean;
  status_pills_enabled: boolean;
  status_pills_auto_hide: boolean;
  status_pills_position?: "top-right" | "top-left" | "bottom-right" | "bottom-left" | string;
  status_pills_split?: boolean;
  status_pills_split_edge?: "top" | "bottom" | string;
  status_pills_left_items?: string[];
  status_pills_right_items?: string[];
  status_pills_items?: string[];
  icon_style?: "default" | "dark" | "clear" | "tinted" | string;
  icon_style_tone?: "light" | "dark" | "auto" | string;
  icon_tint_color?: string;
  notifications?: NotificationsConfig;
  power_pill_logo?: "windows" | "apple" | string;
  power_menu_style?: "cards" | "classic" | string;
  time_format?: "12h" | "24h" | string;
  turbo_mode?: boolean;
  auto_scale_monitor?: boolean;
  gaming?: GamingConfig;
  dock: DockConfig;
  notch: NotchConfig;
  widgets: WidgetsConfig;
  spotlight: SpotlightConfig;
  crash_reporting: CrashReportingConfig;
}

export interface RunningApp {
  hwnd: number;
  pid: number;
  title: string;
  app_name: string;
  exe_path: string;
  icon_data_url: string | null;
  is_focused: boolean;
}

export interface TrayAppItem {
  id: string;
  name: string;
  exe_path: string;
  pid: number;
  hwnd: number | null;
  is_minimized: boolean;
  is_background_tray: boolean;
  icon_data_url: string | null;
}

export interface InstalledApp {
  name: string;
  path: string;
  icon_data_url: string | null;
}

export interface MediaInfo {
  has_session: boolean;
  title: string;
  artist: string;
  album: string;
  is_playing: boolean;
  position_secs: number;
  duration_secs: number;
  position_updated_ms: number;
  playback_rate: number;
  thumbnail_data_url: string | null;
  artwork_accent_hex?: string | null;
  source_app: string;
  source_platform: string;
}

export interface AudioState {
  volume: number;
  muted: boolean;
  supported: boolean;
}

export interface BrightnessState {
  level: number;
  supported: boolean;
}

export interface BatteryState {
  has_battery: boolean;
  percent: number;
  is_charging: boolean;
  energy_saver?: boolean;
}

export interface SystemTelemetry {
  cpu_percent: number;
  mem_used_gb: number;
  mem_total_gb: number;
  mem_percent: number;
  gpu_percent?: number;
  gpu_name?: string;
  disk_used_gb: number;
  disk_total_gb: number;
  disk_percent: number;
  battery: BatteryState;
  audio: AudioState;
}

export interface RecycleBinInfo {
  item_count: number;
  size_bytes: number;
}

export interface StateTick {
  foreground_app: string;
  running_apps: RunningApp[];
  media: MediaInfo;
  telemetry: SystemTelemetry;
  recycle_bin: RecycleBinInfo;
  removable_drives?: RemovableDriveInfo[];
  wifi_radio_on?: boolean;
  wifi_connected?: boolean;
  wifi_signal?: number;
  dock_should_autohide: boolean;
  fullscreen_active?: boolean;
  gaming_active?: boolean;
  active_game_name?: string | null;
  monitor?: MonitorMetrics | null;
  dominant_rgb: [number, number, number];
  dominant_hex: string;
}

export interface WindowContextInfo {
  label: string;
  win_x: number;
  win_y: number;
  win_w: number;
  win_h: number;
  screen_w: number;
  screen_h: number;
  wallpaper_data_url: string | null;
  clear_wallpaper_data_url?: string | null;
  dominant_rgb: [number, number, number];
  dominant_hex: string;
}

export interface SpotlightResult {
  id: string;
  kind: "calc" | "app" | "file" | "action" | "clipboard" | string;
  title: string;
  subtitle: string;
  payload: string;
  score: number;
}

export interface ClipboardEntry {
  id: string;
  text: string;
  timestamp: number;
}

export interface AboutPcInfo {
  hostname: string;
  os_name: string;
  os_version: string;
  cpu_brand: string;
  cpu_cores: number;
  total_ram_gb: number;
  yangitu_version: string;
}

export interface UpdateInfo {
  current_version: string;
  latest_version: string;
  has_update: boolean;
  release_url: string;
  download_url: string;
  release_notes: string;
  checked: boolean;
  error: string | null;
}

export interface AudioSessionItem {
  pid: number;
  name: string;
  volume: number;
  muted: boolean;
  is_system: boolean;
}

export interface WifiNetworkItem {
  ssid: string;
  signal: number;
  secured: boolean;
  connected: boolean;
  auth: string;
}

export interface WifiStatus {
  radio_on: boolean;
  connected: boolean;
  ssid: string;
  signal: number;
  secured: boolean;
  auth: string;
  networks: WifiNetworkItem[];
}
