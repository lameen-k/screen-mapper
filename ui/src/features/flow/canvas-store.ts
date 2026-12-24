import { create } from "zustand";
import type { ZoomLevel } from "@/logic/zoom";
import type { Highlight } from "./highlight";

/**
 * What is highlighted on the canvas. It lives outside React so that selecting a screen
 * only updates the few nodes and arrows it concerns, not all of them.
 */
interface CanvasState extends Highlight {
  level: ZoomLevel;
  /** Screens in view when zoomed in close. Only these load their full-size screenshot. */
  sharpScreens: ReadonlySet<string>;
}

export const useCanvasStore = create<CanvasState>(() => ({
  level: "middle",
  sharpScreens: new Set(),
  selectedId: null,
  brightScreens: null,
  brightEdges: null,
  marks: null,
}));
