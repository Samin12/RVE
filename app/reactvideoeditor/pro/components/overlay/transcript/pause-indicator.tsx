import React from "react";
import { Pause } from "../../../hooks/use-transcript";

interface PauseIndicatorProps {
  pause: Pause;
  onClick?: () => void;
}

export const PauseIndicator: React.FC<PauseIndicatorProps> = ({
  pause,
  onClick,
}) => {
  const formatDuration = (ms: number): string => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  return (
    <span
      onClick={onClick}
      className="inline-flex items-center mx-1 cursor-pointer group"
      title={`Pause: ${formatDuration(pause.durationMs)}`}
    >
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-extralight text-muted-foreground/60 bg-muted/30 border border-border/30 group-hover:bg-muted/50 group-hover:text-muted-foreground transition-colors">
        <span className="opacity-60">|</span>
        {formatDuration(pause.durationMs)}
        <span className="opacity-60">|</span>
      </span>
    </span>
  );
};
