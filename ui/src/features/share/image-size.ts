/** Works in every browser that is supported, and is still a file one can send. */
const MAX_PIXELS = 48_000_000;
const MAX_SIDE = 8192;

/** Pixels per point: 2 is as sharp as the small screenshots are, large maps get less. */
export function imageScale(width: number, height: number): number {
  return Math.min(2, MAX_SIDE / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
}
