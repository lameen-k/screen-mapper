import { useReactFlow, useViewportStore } from "@xyflow/react";
import { memo, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { type Rect, surround } from "@/logic/layout";
import type { FlowNode } from "./build-graph";

const WIDTH = 255;
const HEIGHT = 140;
const PADDING = 10;

interface Props {
  slot: HTMLElement | null;
  nodes: FlowNode[];
  canvas: RefObject<HTMLDivElement | null>;
}

/**
 * Overview of the whole map, drawn beside the canvas. The map and the frame of the visible part are
 * separate, so that moving around only moves the frame and never draws the map again.
 */
export function SmallMap({ slot, nodes, canvas }: Props) {
  const { getViewport, setViewport } = useReactFlow<FlowNode>();
  if (!slot || nodes.length === 0) return null;
  const bounds = surround(nodes.map(({ position, width = 0, height = 0 }) => ({ ...position, width, height })));
  const scale = Math.min((WIDTH - 2 * PADDING) / bounds.width, (HEIGHT - 2 * PADDING) / bounds.height);
  const left = (WIDTH - bounds.width * scale) / 2;
  const top = (HEIGHT - bounds.height * scale) / 2;

  const goTo = (event: PointerEvent<HTMLDivElement>) => {
    if (!(event.buttons & 1) || !canvas.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const { zoom } = getViewport();
    const x = bounds.x + (event.clientX - box.x - left) / scale;
    const y = bounds.y + (event.clientY - box.y - top) / scale;
    void setViewport({ zoom, x: canvas.current.clientWidth / 2 - x * zoom, y: canvas.current.clientHeight / 2 - y * zoom });
  };
  return createPortal(
    <div
      role="img"
      aria-label="Overview of the whole map"
      className="relative overflow-hidden bg-canvas"
      style={{ width: WIDTH, height: HEIGHT }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        goTo(event);
      }}
      onPointerMove={goTo}
    >
      <Shapes nodes={nodes} transform={`translate(${left} ${top}) scale(${scale}) translate(${-bounds.x} ${-bounds.y})`} />
      <VisiblePart bounds={bounds} scale={scale} left={left} top={top} />
    </div>,
    slot,
  );
}

const Shapes = memo(function Shapes({ nodes, transform }: { nodes: FlowNode[]; transform: string }) {
  return (
    <svg width={WIDTH} height={HEIGHT} className="block">
      <g transform={transform}>
        {nodes.map((node) => (
          <rect
            key={node.id}
            x={node.position.x}
            y={node.position.y}
            width={node.width}
            height={node.height}
            rx={24}
            style={{ fill: node.type === "area" ? `color-mix(in oklab, ${node.data.color} 25%, var(--canvas))` : "var(--edge)" }}
          />
        ))}
      </g>
    </svg>
  );
});

function VisiblePart({ bounds, scale, left, top }: { bounds: Rect; scale: number; left: number; top: number }) {
  const [x, y, zoom] = useViewportStore((state) => state.transform);
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const ratio = scale / zoom;
  return (
    <div
      className="absolute top-0 left-0 rounded-sm border-[1.5px] border-primary bg-primary/10 will-change-transform"
      style={{
        width: width * ratio,
        height: height * ratio,
        transform: `translate(${left - bounds.x * scale - x * ratio}px, ${top - bounds.y * scale - y * ratio}px)`,
      }}
    />
  );
}
