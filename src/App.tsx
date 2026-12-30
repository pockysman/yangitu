import React from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ControlCenterWindow } from "./windows/ControlCenterWindow";
import { DockWindow } from "./windows/DockWindow";
import { MenuBarWindow } from "./windows/MenuBarWindow";
import { NotchWindow } from "./windows/NotchWindow";
import { SettingsWindow } from "./windows/SettingsWindow";
import { SpotlightWindow } from "./windows/SpotlightWindow";
import { WidgetsWindow } from "./windows/WidgetsWindow";

export const App: React.FC = () => {
  let label = "settings";
  try {
    label = getCurrentWindow().label;
  } catch {
    const hash = window.location.hash.replace("#", "").trim();
    if (hash) label = hash;
  }

  switch (label) {
    case "menubar":
      return <MenuBarWindow />;
    case "notch":
      return <NotchWindow />;
    case "dock":
      return <DockWindow />;
    case "spotlight":
      return <SpotlightWindow />;
    case "control-center":
      return <ControlCenterWindow />;
    case "widgets":
      return <WidgetsWindow />;
    case "settings":
    default:
      return <SettingsWindow />;
  }
};
