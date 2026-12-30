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
  return (
    <div className="traffic-lights">
      <button
        className="traffic-btn close"
        title="Close"
        onClick={onClose}
      >
        ×
      </button>
      <button
        className="traffic-btn minimize"
        title="Minimize"
        onClick={onMinimize}
      >
        –
      </button>
      <button
        className="traffic-btn maximize"
        title="Zoom"
        onClick={onMaximize}
      >
        +
      </button>
    </div>
  );
};
