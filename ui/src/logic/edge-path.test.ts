import { expect, it } from "vitest";
import { curvedPath, routedPath, routeStillFits } from "./edge-path";

const box = (x: number, y: number) => ({ x, y, width: 100, height: 200 });

it("leaves and arrives on the sides that face each other", () => {
  expect(curvedPath(box(0, 0), box(300, 0)).head).toMatchObject({ x: 300, y: 100, angle: 0 });
  expect(curvedPath(box(300, 0), box(0, 0)).head).toMatchObject({ x: 100, y: 100, angle: 180 });
  expect(curvedPath(box(0, 0), box(0, 400)).head).toMatchObject({ x: 50, y: 400, angle: 90 });
});

it("puts the label of a route just before it arrives", () => {
  const path = routedPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 50 }, { x: 110, y: 50 }]);
  expect(path.label).toEqual({ x: 40, y: 50 });
  expect(path.head).toEqual({ x: 110, y: 50, angle: 0 });
});

it("drops a route once one of its screens has moved", () => {
  const route = { points: [], from: { x: 0, y: 0 }, to: { x: 300, y: 0 } };
  expect(routeStillFits(route, { x: 0, y: 0 }, { x: 300, y: 0 })).toBe(true);
  expect(routeStillFits(route, { x: 0, y: 40 }, { x: 300, y: 0 })).toBe(false);
  expect(routeStillFits(undefined, { x: 0, y: 0 }, { x: 300, y: 0 })).toBe(false);
});
