import { expect, it } from "vitest";
import { screen, shot } from "./fixtures";
import { countFlags, indexShots, listStates, screenFlags } from "./shots";

const shots = indexShots([
  shot("a", "phone", { state: "error", stale: true }),
  shot("a", "phone"),
  shot("b", "phone", { state: "empty" }),
  shot("a", "tablet"),
], []);

it("lists the default state first", () => {
  expect(shots.states("a", "phone").map((s) => s.state)).toEqual(["default", "error"]);
  expect(shots.get("a", "phone")?.state).toBe("default");
  expect(shots.get("a", "phone", "loading")).toBeUndefined();
});

it("follows the order the agent gave, then the alphabet", () => {
  const state = (key: string, title = "") => ({ key, title, trigger: "" });
  const tour = screen("tour", { states: [state("loans", "Your loans"), state("book")] });
  const uploaded = ["zoom", "book", "add-one", "default", "loans"];
  const index = indexShots(uploaded.map((key) => shot("tour", "phone", { state: key })), [tour]);
  expect(index.states("tour", "phone").map((s) => s.state)).toEqual(["default", "loans", "book", "add-one", "zoom"]);
  expect(listStates(tour, ["add-one"]).map((s) => s.title)).toEqual(["Default", "Your loans", "Book", "Add one"]);
});

it("flags screens per target", () => {
  expect(screenFlags(screen("a"), "phone", shots)).toEqual(["outdated"]);
  expect(screenFlags(screen("a"), "tablet", shots)).toEqual([]);
  expect(screenFlags(screen("b"), "phone", shots)).toEqual(["missing"]);
  expect(screenFlags(screen("c", { lifecycle: "removed" }), "phone", shots)).toEqual(["removed", "missing"]);
});

it("counts flags", () => {
  const screens = [screen("a"), screen("b"), screen("c", { lifecycle: "removed" })];
  expect(countFlags(screens, "phone", shots)).toEqual({ missing: 2, outdated: 1, removed: 1 });
});
