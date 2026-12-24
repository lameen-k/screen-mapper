import ELK from "elkjs/lib/elk.bundled.js";
import { describe, expect, it } from "vitest";
import { connection, screen } from "./fixtures";
import { assignColumns, elkGraph, frameSize, groupArea, layoutInput, packGroups, type Point, placeScreens, type Size } from "./layout";
import { sectionByGroup } from "./tree";

const size: Size = { width: 100, height: 200 };
const apart = (a: Point, b: Point, { width, height }: Size) => Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= height;

function expectNoOverlap(points: Point[], box: Size) {
  points.forEach((a, i) => points.slice(i + 1).forEach((b) => expect(apart(a, b, box)).toBe(true)));
}

it("keeps the shape of the device, and limits wide ones", () => {
  expect(frameSize({ width: 393, height: 852 })).toEqual({ width: 240, height: 520 });
  expect(frameSize({ width: 1440, height: 900 })).toEqual({ width: 320, height: 200 });
});

describe("columns", () => {
  const link = (from: string, to: string) => ({ from, to });

  it("follows the steps from the start of the group", () => {
    const columns = assignColumns(["a", "b", "c", "d"], [link("a", "b"), link("b", "c"), link("c", "a"), link("d", "c")]);
    expect(Object.fromEntries(columns)).toEqual({ d: 0, c: 1, a: 2, b: 3 });
  });

  it("splits a tall column and keeps screens that lead on next to the following one", () => {
    const columns = assignColumns(["a", "b", "c", "d", "e", "f"], ["b", "c", "d", "e"].map((id) => link("a", id)).concat(link("b", "f")));
    expect(columns.get("b")).toBe(2);
    expect(columns.get("f")).toBe(3);
  });

  it("starts somewhere when every screen is part of a circle", () => {
    expect(assignColumns(["a", "b"], [link("a", "b"), link("b", "a")]).get("a")).toBe(0);
  });
});

describe("placing screens", () => {
  const auto = new Map([["a", { x: 0, y: 0 }], ["b", { x: 200, y: 0 }], ["c", { x: 400, y: 0 }]]);

  it("uses the automatic layout as it is when nobody moved anything", () => {
    expect(placeScreens([screen("a"), screen("b"), screen("c")], auto, size)).toEqual(auto);
  });

  it("never moves a screen a person placed, and moves automatic ones out of its way", () => {
    const placed = placeScreens([screen("a", { x: 210, y: 20 }), screen("b"), screen("c")], auto, size);
    expect(placed.get("a")).toEqual({ x: 210, y: 20 });
    expect(placed.get("c")).toEqual({ x: 400, y: 0 });
    expectNoOverlap([...placed.values()], size);
  });

  it("finds room for several screens under the same one", () => {
    const pile = new Map(["b", "c", "d", "e"].map((id) => [id, { x: 0, y: 0 }]));
    const placed = placeScreens([screen("a", { x: 0, y: 0 }), ...[...pile.keys()].map((id) => screen(id))], pile, size);
    expectNoOverlap([...placed.values()], size);
  });
});

it("lays out groups without overlap, the same way every time", async () => {
  const groups = ["one", "two", "three"].map((id, position) => ({ id, key: id, name: id, color: "blue", position }));
  const screens = groups.flatMap(({ id }) => Array.from({ length: 7 }, (_, i) => screen(`${id}${i}`, { groupId: id })));
  const connections = groups.flatMap(({ id }) => [1, 2, 3, 4, 5, 6].map((i) => connection(`${id}0`, `${id}${i}`)));
  const sections = sectionByGroup(groups, screens);
  const input = layoutInput(sections, [...connections, connection("one1", "one0", { kind: "back" })], frameSize({ width: 393, height: 852 }));
  expect(input.groups[0].links).toHaveLength(6);

  const elk = new ELK();
  const run = async () => packGroups(await Promise.all(input.groups.map((group) => elk.layout(elkGraph(group, input.size)))));
  const layout = await run();
  expect(await run()).toEqual(layout);
  expect(layout.routes.size).toBe(18);
  expectNoOverlap([...layout.screens.values()], input.size);

  const areas = sections.map((section) => groupArea(section.screens.map((item) => layout.screens.get(item.id)!), input.size));
  areas.forEach((a, i) =>
    areas.slice(i + 1).forEach((b) => {
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    }),
  );
});
