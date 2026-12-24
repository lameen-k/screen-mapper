import { expect, it } from "vitest";
import { connection, screen } from "./fixtures";
import { mainArrows } from "./main-arrows";

const start = screen("start", { isEntry: true, groupId: "g1" });

it("keeps one arrow into each screen, along the shortest way, and none back to the start", () => {
  const screens = [start, screen("a"), screen("b")];
  const links = [connection("start", "a"), connection("a", "b"), connection("start", "b"), connection("b", "start")];
  expect([...mainArrows(screens, links)]).toEqual(["start-a", "start-b"]);
});

it("prefers the parent, then the same group", () => {
  const screens = [start, screen("a"), screen("b", { groupId: "g2" }), screen("c", { groupId: "g2" }), screen("d", { parentId: "c" })];
  const links = [
    connection("start", "a"), connection("start", "b"), connection("a", "c"), connection("b", "c"),
    connection("start", "d"), connection("c", "d"),
  ];
  expect([...mainArrows(screens, links)]).toEqual(["start-a", "start-b", "b-c", "c-d"]);
});

it("covers screens the start does not lead to, also when they form a loop", () => {
  const screens = [start, screen("link"), screen("a"), screen("x"), screen("y")];
  const links = [connection("link", "a"), connection("x", "y"), connection("y", "x"), connection("a", "link", { kind: "back" })];
  expect([...mainArrows(screens, links)]).toEqual(["link-a", "x-y"]);
});
