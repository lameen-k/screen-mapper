import { useViewportStore } from "@xyflow/react";

const GAP = 28;

/** Dots behind the canvas. Moving shifts one finished layer, which costs nothing even in WebKit. */
export function Dots() {
  const [x, y, zoom] = useViewportStore((state) => state.transform);
  // Every second dot goes when they would get too close together.
  const gap = GAP * zoom * 2 ** Math.max(0, Math.ceil(Math.log2(0.6 / zoom)));
  return (
    <div
      className="dots"
      style={{ inset: -gap, backgroundSize: `${gap}px ${gap}px`, transform: `translate(${x % gap}px, ${y % gap}px)` }}
    />
  );
}
