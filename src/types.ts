export type ThemeId =
  | "liquid-glass"
  | "frosted-dark"
  | "frosted-light"
  | "clear-tahoe";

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

export interface DockConfig {
  enabled: boolean;
  icon_size: number;
  magnification: number;
  bottom_margin: number;
  auto_hide: boolean;
  hide_windows_taskbar: boolean;
  show_running_apps: boolean;
  pinned_apps: PinnedApp[];
}

export interface NotchConfig {
  enabled: boolean;
  always_visible: boolean;
  show_visualizer: boolean;
  scale: number;
  drop_shelf: ShelfItem[];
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

export interface YangituConfig {
  config_version: number;
  theme: ThemeId;
  accent_color: string;
  blur_intensity: number;
  menubar_enabled: boolean;
  menubar_transparent: boolean;
  dock: DockConfig;
  notch: NotchConfig;
  widgets: WidgetsConfig;
  spotlight: SpotlightConfig;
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
  thumbnail_data_url: string | null;
  source_app: string;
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
}

export interface SystemTelemetry {
  cpu_percent: number;
  mem_used_gb: number;
  mem_total_gb: number;
  mem_percent: number;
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
  dock_should_autohide: boolean;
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
