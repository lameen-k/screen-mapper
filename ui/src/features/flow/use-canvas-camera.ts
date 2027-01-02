import { getViewportForBounds, useOnViewportChange, useReactFlow, type Viewport } from "@xyflow/react";
import { type RefObject, useCallback, useMemo, useRef } from "react";
import type { Point, Rect } from "@/logic/layout";
import { labelScale, zoomLevel } from "@/logic/zoom";
import type { FlowEdge, FlowNode } from "./build-graph";
import { useCanvasStore } from "./canvas-store";

export const MIN_ZOOM = 0.04;
export const MAX_ZOOM = 2.5;
/** Below this width in pixels, a screen shows the tiny copy of its screenshot. */
const OVERVIEW_WIDTH = 80;

/** Reads the setting each time, because it can change while the app is open. */
const flightTime = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420);

type Padding = Parameters<typeof getViewportForBounds>[5];

/** Milliseconds in which screens that move are followed after `hold`. The new arrangement comes in steps. */
const HOLD_FOR = 3000;

interface Flight {
  maxZoom?: number;
  padding?: Padding;
  /** Jump there without an animation. */
  instant?: boolean;
}

/** Moves around the canvas, and keeps the level of detail in step with the zoom. */
export function useCanvasCamera(container: RefObject<HTMLDivElement | null>, frameWidth: number) {
  const { setViewport, getViewport, getNodesBounds, getNode, getNodes } = useReactFlow<FlowNode, FlowEdge>();

  const held = useRef<{ places: Map<string, Point>; since: number }>(null);
  /** The screen held last, and where that left the canvas. */
  const lastHeld = useRef<{ id: string; viewport: Viewport }>(null);

  /** Where the canvas was when it last showed everything. */
  const lastAll = useRef<Viewport>(null);

  const applyZoom = useCallback(
    ({ zoom }: Viewport) => {
      const element = container.current;
      if (!element) return;
      const scale = String(labelScale(zoom));
      if (element.style.getPropertyValue("--scale") !== scale) element.style.setProperty("--scale", scale);
      const { level } = useCanvasStore.getState();
      const next = zoomLevel(zoom, frameWidth, level);
      element.toggleAttribute("data-enlarged", zoom > 1);
      element.toggleAttribute("data-overview", zoom * frameWidth < OVERVIEW_WIDTH);
      if (element.dataset.level !== next) element.setAttribute("data-level", next);
      if (next !== level) useCanvasStore.setState({ level: next });
    },
    [container, frameWidth],
  );
  /** Once the canvas is still, sharpens what is in view. Doing it on the way would load images nobody looks at. */
  const sharpen = useCallback(
    ({ x, y, zoom }: Viewport) => {
      const element = container.current;
      const before = useCanvasStore.getState().sharpScreens;
      const inView = (node: FlowNode) => {
        const left = node.position.x * zoom + x;
        const top = node.position.y * zoom + y;
        const { clientWidth, clientHeight } = element!;
        return left < clientWidth && top < clientHeight && left + node.width! * zoom > 0 && top + node.height! * zoom > 0;
      };
      const close = element && useCanvasStore.getState().level === "close";
      const ids = close ? getNodes().filter((node) => node.type === "screen" && inView(node)).map((node) => node.id) : [];
      if (ids.length !== before.size || ids.some((id) => !before.has(id))) {
        useCanvasStore.setState({ sharpScreens: new Set(ids) });
      }
    },
    [container, getNodes],
  );
  useOnViewportChange({ onChange: applyZoom, onEnd: sharpen });

  return useMemo(() => {
    const fly = (bounds: Rect, { maxZoom = MAX_ZOOM, padding = "8%", instant = false }: Flight = {}) => {
      const element = container.current;
      if (!element || bounds.width === 0) return;
      held.current = null;
      const { clientWidth, clientHeight } = element;
      const viewport = getViewportForBounds(bounds, clientWidth, clientHeight, MIN_ZOOM, maxZoom, padding);
      if (instant) applyZoom(viewport);
      void setViewport(viewport, { duration: instant ? 0 : flightTime() }).then(() => sharpen(getViewport()));
      return viewport;
    };
    const toAll = (options?: { instant?: boolean }) => {
      const padding = { top: "60px", bottom: "24px", x: "24px" } as const;
      lastAll.current = fly(getNodesBounds(getNodes()), { maxZoom: 1, padding, ...options }) ?? null;
    };
    return {
      restore: (viewport: Viewport) => {
        held.current = null;
        applyZoom(viewport);
        void setViewport(viewport).then(() => sharpen(viewport));
      },
      toAll,
      /** After the canvas got more or less room: shows everything again, unless people have looked elsewhere since. */
      keepAll: () => {
        const { x, y, zoom } = getViewport();
        const all = lastAll.current;
        if (all && Math.abs(all.x - x) < 1 && Math.abs(all.y - y) < 1 && Math.abs(all.zoom - zoom) < 0.001) toAll();
      },
      toNodes: (ids: string[], options?: Flight) => {
        const nodes = ids.filter((id) => getNode(id));
        if (nodes.length > 0) fly(getNodesBounds(nodes), options);
      },
      /** Before the screens are arranged anew: remembers what is looked at, so that `follow` can keep it in place. */
      hold: (nodes: FlowNode[], selectedId: string | null) => {
        const element = container.current;
        if (!element) return;
        const { x, y, zoom } = getViewport();
        const middle = { x: (element.clientWidth / 2 - x) / zoom, y: (element.clientHeight / 2 - y) / zoom };
        // Without a move in between, the same screen again, so that switching there and back ends where it began.
        const last = lastHeld.current;
        const unmoved = last && last.viewport.x === x && last.viewport.y === y && last.viewport.zoom === zoom;
        const first = selectedId ?? (unmoved ? last.id : null);
        const away = ({ id, position, width = 0, height = 0 }: FlowNode) =>
          id === first ? -1 : Math.hypot(position.x + width / 2 - middle.x, position.y + height / 2 - middle.y);
        const nearest = nodes.filter((node) => node.type === "screen").sort((a, b) => away(a) - away(b));
        held.current = { places: new Map(nearest.map((node) => [node.id, node.position])), since: performance.now() };
      },
      /** Moves along with the held screen, or the nearest one that is still there. The zoom stays. */
      follow: (nodes: FlowNode[]) => {
        if (!held.current) return;
        const { places, since } = held.current;
        const now = new Map(nodes.map((node) => [node.id, node.position]));
        const id = [...places.keys()].find((key) => now.has(key));
        if (!id || performance.now() - since > HOLD_FOR) {
          held.current = null;
          return;
        }
        const before = places.get(id)!;
        const after = now.get(id)!;
        held.current = { places: new Map([[id, after]]), since };
        const { x, y, zoom } = getViewport();
        lastHeld.current = { id, viewport: { x, y, zoom } };
        if (before.x === after.x && before.y === after.y) return;
        const viewport = { x: x - (after.x - before.x) * zoom, y: y - (after.y - before.y) * zoom, zoom };
        void setViewport(viewport).then(() => sharpen(getViewport()));
        lastHeld.current = { id, viewport: getViewport() };
      },
      release: () => {
        held.current = null;
      },
      /** True when a node is completely inside the canvas, or would be if that were wider by `extraWidth`. */
      canSee: (id: string, extraWidth = 0) => {
        const element = container.current;
        const node = getNode(id);
        if (!element || !node) return false;
        const { x, y, zoom } = getViewport();
        const left = node.position.x * zoom + x;
        const top = node.position.y * zoom + y;
        const right = left + (node.width ?? 0) * zoom;
        const bottom = top + (node.height ?? 0) * zoom;
        return left >= 0 && top >= 0 && right <= element.clientWidth + extraWidth && bottom <= element.clientHeight;
      },
    };
  }, [applyZoom, container, getNode, getNodes, getNodesBounds, getViewport, setViewport, sharpen]);
}
