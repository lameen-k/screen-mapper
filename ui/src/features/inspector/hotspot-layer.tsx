import { type PointerEvent, useRef, useState } from "react";
import type { Connection, Hotspot } from "@/api/types";
import { cn } from "@/lib/utils";
import { hotspotBetween, hotspotStyle } from "@/logic/hotspot";
import { useWorkspace } from "../workspace/workspace-context";

interface Props {
  connections: Connection[];
  /** Connection whose tappable area can be drawn now. */
  drawingId: string | null;
  onDraw: (connectionId: string, hotspot: Hotspot) => void;
  onFollow: (screenId: string) => void;
}

/** Tappable areas over a screenshot. While a connection is being edited, drag to draw its area. */
export function HotspotLayer({ connections, drawingId, onDraw, onFollow }: Props) {
  const { screensById, target } = useWorkspace();
  const layer = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number }>(null);
  const [draft, setDraft] = useState<Hotspot | null>(null);
  const drawing = connections.some((connection) => connection.id === drawingId);

  const pointOf = (event: PointerEvent) => {
    const box = layer.current!.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };
  const finish = () => {
    if (draft && drawingId) onDraw(drawingId, draft);
    start.current = null;
    setDraft(null);
  };

  return (
    <div
      ref={layer}
      className={cn("absolute inset-0", drawing && "cursor-crosshair touch-none")}
      onPointerDown={(event) => {
        if (!drawing) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = pointOf(event);
      }}
      onPointerMove={(event) => start.current && setDraft(hotspotBetween(start.current, pointOf(event)))}
      onPointerUp={finish}
      onPointerCancel={() => {
        start.current = null;
        setDraft(null);
      }}
    >
      {connections.map((connection) => {
        const own = connection.id === drawingId;
        const area = own && draft ? draft : connection.hotspots[target.id];
        if (!area || (drawing && !own)) return null;
        const title = screensById.get(connection.toId)?.title ?? "";
        return (
          <button
            key={connection.id}
            type="button"
            disabled={drawing}
            title={`${connection.trigger || "Go"} → ${title}`}
            aria-label={`${connection.trigger || "Go"}, to ${title}`}
            onClick={() => onFollow(connection.toId)}
            className={cn(
              "absolute rounded-[5px] border-[1.5px] border-primary/60 bg-primary/8 hover:border-primary hover:bg-primary/20",
              own && "pointer-events-none border-2 border-primary bg-primary/20",
            )}
            style={hotspotStyle(area)}
          />
        );
      })}
    </div>
  );
}
