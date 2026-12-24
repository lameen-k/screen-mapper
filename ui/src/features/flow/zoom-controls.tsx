import { useReactFlow, useViewportStore } from "@xyflow/react";
import { Maximize, Minus, Plus } from "lucide-react";
import { IconButton } from "../shared/icon-button";

export function ZoomControls({ onFit }: { onFit: () => void }) {
  const { zoomIn, zoomOut } = useReactFlow();
  const percent = useViewportStore((state) => Math.round(state.transform[2] * 100));
  return (
    <div className="absolute bottom-3.5 left-3.5 z-10 flex items-center rounded-lg border bg-background p-0.5">
      <IconButton label="Zoom out" onClick={() => void zoomOut({ duration: 150 })}>
        <Minus />
      </IconButton>
      <span className="w-10 text-center text-xs text-muted-foreground tabular-nums">{percent}%</span>
      <IconButton label="Zoom in" onClick={() => void zoomIn({ duration: 150 })}>
        <Plus />
      </IconButton>
      <IconButton label="Fit everything" onClick={onFit}>
        <Maximize />
      </IconButton>
    </div>
  );
}
