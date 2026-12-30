import React from "react";
import type { WindowContextInfo } from "../types";

interface GlassSurfaceProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  ctx?: WindowContextInfo | null;
  elevated?: boolean;
  offsetX?: number;
  offsetY?: number;
  borderRadius?: number | string;
}

export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  children,
  className = "",
  style = {},
  ctx,
  elevated = false,
  offsetX = 0,
  offsetY = 0,
  borderRadius = 22,
}) => {
  const winX = (ctx?.win_x ?? 0) + offsetX;
  const winY = (ctx?.win_y ?? 0) + offsetY;
  const screenW = ctx?.screen_w ?? 1536;
  const screenH = ctx?.screen_h ?? 864;
  const wallpaper = ctx?.wallpaper_data_url;

  const varStyle: React.CSSProperties = {
    borderRadius,
    ["--win-x" as string]: `${winX}px`,
    ["--win-y" as string]: `${winY}px`,
    ["--screen-w" as string]: `${screenW}px`,
    ["--screen-h" as string]: `${screenH}px`,
    ...style,
  };

  return (
    <div
      className={`liquid-glass ${elevated ? "elevated" : ""} ${className}`}
      style={varStyle}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "inherit",
          overflow: "hidden",
          pointerEvents: "none",
          zIndex: 0,
        }}
      >
        {wallpaper && (
          <div
            className="liquid-glass-wallpaper"
            style={{ backgroundImage: `url("${wallpaper}")` }}
          />
        )}
        <div className="liquid-glass-tint" />
        <div className="liquid-glass-specular" />
      </div>
      <div className="liquid-glass-content">{children}</div>
    </div>
  );
};
