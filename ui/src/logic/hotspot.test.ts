import { expect, it } from "vitest";
import { hotspotBetween } from "./hotspot";

it("works in any drag direction and stays inside the screenshot", () => {
  expect(hotspotBetween({ x: 0.5, y: 0.5 }, { x: 0.25, y: 0.25 })).toEqual({ x: 0.25, y: 0.25, w: 0.25, h: 0.25 });
  const edge = hotspotBetween({ x: 0.33335, y: 0.66667 }, { x: 1.4, y: 1.2 })!;
  expect(edge.x + edge.w).toBeLessThanOrEqual(1);
  expect(edge.y + edge.h).toBeLessThanOrEqual(1);
});

it("ignores a click", () => {
  expect(hotspotBetween({ x: 0.5, y: 0.5 }, { x: 0.505, y: 0.5 })).toBeNull();
});
