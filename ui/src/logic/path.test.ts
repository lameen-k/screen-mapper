import { expect, it } from "vitest";
import { connection } from "./fixtures";
import { shortestPath } from "./path";

const ids = (path: ReturnType<typeof shortestPath>) => path?.map((step) => step.id);

it("finds the way with the fewest steps", () => {
  const connections = [connection("a", "b"), connection("b", "c"), connection("c", "d"), connection("a", "c")];
  expect(ids(shortestPath(connections, "a", "d"))).toEqual(["a-c", "c-d"]);
});

it("uses back links only when there is no other way", () => {
  const shortcut = connection("a", "c", { id: "back", kind: "back" });
  expect(ids(shortestPath([shortcut, connection("a", "b"), connection("b", "c")], "a", "c"))).toEqual(["a-b", "b-c"]);
  expect(ids(shortestPath([shortcut], "a", "c"))).toEqual(["back"]);
});

it("says when there is no way, or nothing to do", () => {
  expect(shortestPath([connection("a", "b")], "b", "a")).toBeNull();
  expect(shortestPath([connection("a", "b", { lifecycle: "removed" })], "a", "b")).toBeNull();
  expect(shortestPath([], "a", "a")).toEqual([]);
});

it("copes with loops", () => {
  expect(shortestPath([connection("a", "b"), connection("b", "a"), connection("a", "a")], "a", "z")).toBeNull();
});
