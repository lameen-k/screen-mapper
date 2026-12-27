import { create } from "zustand";
import { isDemo } from "./is-demo";

const key = "screen-mapper:demo-about";

/** On a small window the panel shares the room below the map with the details of a screen, so only one is open. */
export const isNarrow = () => window.matchMedia("(max-width: 767px)").matches;

interface AboutState {
  open: boolean;
  /** Opens or closes the panel, and remembers it for the next visit. */
  setOpen: (open: boolean) => void;
}

/** Whether the panel about Screen Mapper is open. It is on a first visit, and never in the app. */
export const useAbout = create<AboutState>((set) => ({
  open: isDemo && localStorage.getItem(key) !== "closed",
  setOpen: (open) => {
    localStorage.setItem(key, open ? "open" : "closed");
    set({ open });
  },
}));
