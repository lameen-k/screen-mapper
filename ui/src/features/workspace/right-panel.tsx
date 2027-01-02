import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { PANEL_WIDTH, usePanelWidth } from "./panel-width";

/** What a wide panel leaves of the map. The same as the flex basis of the map, which holds when the window gets smaller. */
const MAP_WIDTH = 320;
const KEY_STEP = 40;

/** Holds what is open on the right of the map. Drag its left edge to change the width. */
export function RightPanel({ children }: { children: ReactNode }) {
  const { width, setWidth } = usePanelWidth();
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; max: number; to: number | null }>(null);
  /** Saved only at the end, so that the map does not adjust on the way. */
  const [dragged, setDragged] = useState<number | null>(null);

  /** The width can be less than what was asked for, when the window is small. */
  const measure = () => {
    const from = panel.current!.offsetWidth;
    const map = panel.current!.previousElementSibling!.clientWidth;
    return { from, max: Math.max(PANEL_WIDTH, from + map - MAP_WIDTH) };
  };
  const limit = (next: number, max: number) => Math.round(Math.min(max, Math.max(PANEL_WIDTH, next)));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, to: null, ...measure() };
  };
  const onPointerMove = (event: PointerEvent) => {
    const now = drag.current;
    if (!now || (now.to === null && event.clientX === now.x)) return;
    now.to = limit(now.from + now.x - event.clientX, now.max);
    setDragged(now.to);
  };
  const finish = (save: boolean) => {
    const to = drag.current?.to;
    drag.current = null;
    setDragged(null);
    if (save && to) setWidth(to);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const { from, max } = measure();
    const next = { ArrowLeft: from + KEY_STEP, ArrowRight: from - KEY_STEP, Home: PANEL_WIDTH, End: max }[event.key];
    if (next === undefined) return;
    // Arrow keys elsewhere go to the next screen.
    event.preventDefault();
    setWidth(limit(next, max));
  };

  return (
    // Gives way before the map does.
    <div
      ref={panel}
      data-part="panel"
      className="@container relative flex shrink-[1000000]"
      style={{ width: dragged ?? width, minWidth: PANEL_WIDTH }}
    >
      {children}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize panel"
        aria-valuenow={dragged ?? width}
        aria-valuemin={PANEL_WIDTH}
        aria-valuemax={Math.max(window.innerWidth, width)}
        title="Drag to resize, double-click for the normal size"
        className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none outline-none select-none after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 hover:after:bg-primary/50 focus-visible:after:bg-primary active:after:bg-primary"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => finish(true)}
        onPointerCancel={() => finish(false)}
        onDoubleClick={() => setWidth(PANEL_WIDTH)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
