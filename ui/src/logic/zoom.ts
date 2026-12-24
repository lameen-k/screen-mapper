/** How much detail the canvas shows: groups, then thumbnails, then full screenshots with labels. */
export type ZoomLevel = "far" | "middle" | "close";

const FAR = 0.15;
const CLOSE = 0.62;
/** Zoom has to move this much past a border before the level changes, so it does not flicker there. */
const MARGIN = 0.08;

export function zoomLevel(zoom: number, previous?: ZoomLevel): ZoomLevel {
  const far = FAR * (previous === "far" ? 1 + MARGIN : 1);
  const close = CLOSE * (previous === "close" ? 1 - MARGIN : 1);
  if (zoom < far) return "far";
  return zoom >= close ? "close" : "middle";
}

/**
 * Factor that keeps canvas text readable when zoomed out. Rounded to steps so that
 * text is not laid out again on every frame of a zoom.
 */
export function labelScale(zoom: number): number {
  const step = 1.15;
  const exact = Math.max(1, 1 / zoom);
  return Number((step ** Math.round(Math.log(exact) / Math.log(step))).toFixed(3));
}
