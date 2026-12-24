import { expect, it } from "vitest";
import type { Change } from "@/api/types";
import { connection, screen } from "@/logic/fixtures";
import { highlight } from "./highlight";

const screens = ["a", "b", "c", "d"].map((id) => screen(id));
const connections = [connection("a", "b"), connection("b", "c"), connection("c", "d", { kind: "back" })];
const change: Change = {
  id: "1", actor: "agent", kind: "sync", at: "", undone: false,
  entries: [
    { item: "screen", id: "a", name: "a", action: "added", fields: [], screenIds: ["a"] },
    { item: "connection", id: "c-d", name: "c → d", action: "removed", fields: [], screenIds: ["c", "d"] },
  ],
};
const base = { selectedId: null, route: null, change: null, screens, connections, drawn: connections.slice(0, 2) };

it("fades nothing when nothing is chosen", () => {
  expect(highlight(base).brightScreens).toBeNull();
});

it("shows the selected screen with its neighbours", () => {
  const { brightScreens, brightEdges } = highlight({ ...base, selectedId: "b" });
  expect([...brightScreens!].sort()).toEqual(["a", "b", "c"]);
  expect([...brightEdges!.keys()]).toEqual(["a-b", "b-c"]);
});

it("marks what a change touched, and keeps a screen selected in it bright", () => {
  const { brightScreens, marks } = highlight({ ...base, change, selectedId: "b" });
  expect([...brightScreens!].sort()).toEqual(["a", "b", "c", "d"]);
  expect([...marks!]).toEqual([["a", "added"], ["c-d", "removed"]]);
});

it("puts a route before everything else, with numbered steps", () => {
  const { brightEdges, marks } = highlight({ ...base, change, selectedId: "d", route: connections.slice(0, 2) });
  expect([...brightEdges!]).toEqual([["a-b", 1], ["b-c", 2]]);
  expect(marks).toBeNull();
});
