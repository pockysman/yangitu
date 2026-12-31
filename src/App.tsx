import React, { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api } from "./api";
import { ControlCenterWindow } from "./windows/ControlCenterWindow";
import { DockWindow } from "./windows/DockWindow";
import { MenuBarWindow } from "./windows/MenuBarWindow";
import { NotchWindow } from "./windows/NotchWindow";
import { PowerPopoverWindow } from "./windows/PowerPopoverWindow";
import { SettingsWindow } from "./windows/SettingsWindow";
import { SpotlightWindow } from "./windows/SpotlightWindow";
import { StatusPillsWindow } from "./windows/StatusPillsWindow";
import { SystemMonitorPopoverWindow } from "./windows/SystemMonitorPopoverWindow";
import { TrayPopoverWindow } from "./windows/TrayPopoverWindow";
import { UsbPopoverWindow } from "./windows/UsbPopoverWindow";
import { VolumePopoverWindow } from "./windows/VolumePopoverWindow";
import { WidgetsWindow } from "./windows/WidgetsWindow";
import { WifiPopoverWindow } from "./windows/WifiPopoverWindow";

interface EBState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { label: string; children: React.ReactNode },
  EBState
> {
  state: EBState = { hasError: false, message: "" };

  static getDerivedStateFromError(err: Error): EBState {
    return { hasError: true, message: err?.message || String(err) };
  }

  componentDidCatch(err: Error, info: React.ErrorInfo) {
    api
      .reportFrontendCrash(
        `react:${this.props.label}`,
        err?.message || String(err),
        `${err?.stack || ""}\n${info?.componentStack || ""}`
      )
      .catch(() => {});
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: 16,
            borderRadius: 16,
            background: "rgba(24,24,28,0.92)",
            color: "#FFFFFF",
            fontSize: 12,
            textAlign: "center",
          }}
        >
          <strong>Yangitu recovered from a UI error</strong>
          <span style={{ opacity: 0.72 }}>{this.state.message}</span>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  let label = "settings";
  try {
    label = getCurrentWindow().label;
  } catch {
    const hash = window.location.hash.replace("#", "").trim();
    if (hash) label = hash;
  }

  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      api
        .reportFrontendCrash(
          `window.error:${label}`,
          e.message || "Unhandled error",
          e.error?.stack || `${e.filename}:${e.lineno}:${e.colno}`
        )
        .catch(() => {});
    };
    const onReject = (e: PromiseRejectionEvent) => {
      const reason = e.reason;
      api
        .reportFrontendCrash(
          `unhandledrejection:${label}`,
          reason?.message || String(reason),
          reason?.stack || ""
        )
        .catch(() => {});
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, [label]);

  let view: React.ReactNode;
  switch (label) {
    case "menubar":
      view = <MenuBarWindow />;
      break;
    case "notch":
      view = <NotchWindow />;
      break;
    case "dock":
      view = <DockWindow />;
      break;
    case "spotlight":
      view = <SpotlightWindow />;
      break;
    case "control-center":
      view = <ControlCenterWindow />;
      break;
    case "widgets":
      view = <WidgetsWindow />;
      break;
    case "status-pills":
      view = <StatusPillsWindow side="primary" />;
      break;
    case "status-pills-left":
      view = <StatusPillsWindow side="left" />;
      break;
    case "tray-popover":
      view = <TrayPopoverWindow />;
      break;
    case "usb-popover":
      view = <UsbPopoverWindow />;
      break;
    case "power-popover":
      view = <PowerPopoverWindow />;
      break;
    case "volume-popover":
      view = <VolumePopoverWindow />;
      break;
    case "wifi-popover":
      view = <WifiPopoverWindow />;
      break;
    case "system-popover":
      view = <SystemMonitorPopoverWindow />;
      break;
    case "settings":
    default:
      view = <SettingsWindow />;
      break;
  }

  return <AppErrorBoundary label={label}>{view}</AppErrorBoundary>;
};
