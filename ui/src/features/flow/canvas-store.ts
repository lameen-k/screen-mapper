import { create } from "zustand";
import type { ZoomLevel } from "@/logic/zoom";

/**
 * What is highlighted on the canvas. It lives outside React so that selecting a screen
 * only updates the few nodes and arrows it concerns, not all of them.
 */
interface CanvasState {
  level: ZoomLevel;
  /** Screens in view when zoomed in close. Only these load their full-size screenshot. */
  sharpScreens: ReadonlySet<string>;
  selectedId: string | null;
  /** Screens that stay bright. Everything else fades while this is set. */
  brightScreens: ReadonlySet<string> | null;
  /** Arrows that stay bright, with their step number when they are part of a route. */
  brightEdges: ReadonlyMap<string, number | null> | null;
}

export const useCanvasStore = create<CanvasState>(() => ({
  level: "middle",
  sharpScreens: new Set(),
  selectedId: null,
  brightScreens: null,
  brightEdges: null,
}));
