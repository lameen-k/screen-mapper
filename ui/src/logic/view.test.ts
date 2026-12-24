import { describe, expect, it } from "vitest";
import { connection, projectMap, screen } from "./fixtures";
import { defaultDisplay, groupLinks, isDrawn, neighbours, usableConnections, visibleScreens } from "./view";

const map = projectMap({
  screens: [screen("a"), screen("b", { hiddenTargetIds: ["tablet"] }), screen("c")],
  connections: [connection("a", "b"), connection("a", "c", { targetIds: ["phone"] }), connection("c", "a")],
});

describe("what a target shows", () => {
  it("leaves out hidden screens and the connections that touch them", () => {
    expect(visibleScreens(map, "tablet", false).map((s) => s.id)).toEqual(["a", "c"]);
    expect(usableConnections(map, "tablet").map((c) => c.id)).toEqual(["c-a"]);
    expect(usableConnections(map, "phone")).toHaveLength(3);
  });

  it("shows everything when hidden screens are asked for", () => {
    expect(visibleScreens(map, "tablet", true)).toHaveLength(3);
    expect(usableConnections(map, "tablet", true)).toHaveLength(3);
  });
});

it("draws back and tab connections only when asked", () => {
  const back = connection("a", "b", { kind: "back" });
  const tab = connection("a", "b", { kind: "tab" });
  expect([back, tab].map((c) => isDrawn(c, defaultDisplay))).toEqual([false, false]);
  expect(isDrawn(back, { ...defaultDisplay, showBack: true })).toBe(true);
  expect(isDrawn(tab, { ...defaultDisplay, showTabs: true })).toBe(true);
});

it("finds the screens one step away, in both directions", () => {
  const connections = [connection("a", "b"), connection("c", "a"), connection("b", "d")];
  expect([...neighbours("a", connections)].sort()).toEqual(["a", "b", "c"]);
});

it("merges connections between groups, per direction", () => {
  const screens = [screen("a", { groupId: "g1" }), screen("b", { groupId: "g1" }), screen("c", { groupId: "g2" }), screen("d")];
  const links = groupLinks(screens, [connection("a", "c"), connection("b", "c"), connection("a", "b"), connection("c", "d")]);
  expect(links.map(({ id, count }) => [id, count])).toEqual([["g1>g2", 2], ["g2>ungrouped", 1]]);
});
