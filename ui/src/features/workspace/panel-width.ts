import { create } from "zustand";

const key = "screen-mapper:panel-width";

/** In pixels. A panel starts at its smallest. */
export const PANEL_WIDTH = 340;

interface PanelWidth {
  width: number;
  /** Remembers it for the next visit too. */
  setWidth: (width: number) => void;
}

const stored = Number(localStorage.getItem(key));

/** How wide the panel on the right is. The details of a screen and the history share it, so nothing jumps between them. */
export const usePanelWidth = create<PanelWidth>((set) => ({
  width: Number.isFinite(stored) ? Math.max(PANEL_WIDTH, stored) : PANEL_WIDTH,
  setWidth: (width) => {
    localStorage.setItem(key, String(width));
    set({ width });
  },
}));
