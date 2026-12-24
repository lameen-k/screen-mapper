import type { Hotspot } from "@/api/types";

interface Point {
  x: number;
  y: number;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Rounded down, so that position plus size never passes the edge. */
const down = (value: number) => Math.floor(value * 10_000) / 10_000;

/** The area between two corners, given in fractions of the screenshot. Null when it is too small to be meant. */
export function hotspotBetween(a: Point, b: Point): Hotspot | null {
  const x = clamp(Math.min(a.x, b.x));
  const y = clamp(Math.min(a.y, b.y));
  const w = clamp(Math.max(a.x, b.x)) - x;
  const h = clamp(Math.max(a.y, b.y)) - y;
  if (w < 0.02 || h < 0.01) return null;
  return { x: down(x), y: down(y), w: down(w), h: down(h) };
}

export function hotspotStyle({ x, y, w, h }: Hotspot) {
  return { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` };
}
