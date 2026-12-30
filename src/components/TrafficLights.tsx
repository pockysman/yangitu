import React from "react";

interface TrafficLightsProps {
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
}

export const TrafficLights: React.FC<TrafficLightsProps> = ({
  onClose,
  onMinimize,
  onMaximize,
}) => {
  const wrap = (fn?: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn?.();
  };
  return (
    <div className="traffic-lights" onMouseDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="traffic-btn close"
        title="Close"
        onClick={wrap(onClose)}
      >
        ×
      </button>
      <button
        type="button"
        className="traffic-btn minimize"
        title="Minimize"
        onClick={wrap(onMinimize)}
      >
        –
      </button>
      <button
        type="button"
        className="traffic-btn maximize"
        title="Zoom"
        onClick={wrap(onMaximize)}
      >
        +
      </button>
    </div>
  );
};
