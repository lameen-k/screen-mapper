import { expect, it } from "vitest";
import { labelScale, zoomLevel } from "./zoom";

it("picks a level of detail", () => {
  expect([0.05, 0.3, 1].map((zoom) => zoomLevel(zoom, 240))).toEqual(["far", "middle", "close"]);
});

it.each([
  ["far", "middle"],
  ["middle", "close"],
] as const)("does not switch back and forth between %s and %s", (low, high) => {
  let border = low === "far" ? 0.05 : 0.3;
  while (zoomLevel(border, 240) === low) border += 0.001;
  // Wobbling around the border keeps whichever level was there first.
  const levels = new Set([border, border - 0.001, border, border - 0.001].map((zoom) => zoomLevel(zoom, 240, high === "middle" ? low : high)));
  expect(levels.size).toBe(1);
});

it("shows the screens for longer when they are wide", () => {
  expect(zoomLevel(0.12, 240)).toBe("far");
  expect(zoomLevel(0.12, 320)).toBe("middle");
});

it("scales labels up when zoomed out, in steps", () => {
  expect(labelScale(2)).toBe(1);
  expect(labelScale(0.25)).toBeCloseTo(4, 0);
  expect(labelScale(0.25)).toBe(labelScale(0.252));
});
