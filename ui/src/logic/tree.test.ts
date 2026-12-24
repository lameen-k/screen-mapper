import { expect, it } from "vitest";
import { screen } from "./fixtures";
import { buildTree, countTree, sectionByGroup, type TreeNode } from "./tree";

const outline = (nodes: TreeNode[]): unknown[] => nodes.map((node) => [node.screen.id, ...outline(node.children)]);

it("nests screens under their parent, entry and tabs first", () => {
  const tree = buildTree([
    screen("loose"), screen("home", { kind: "tab" }), screen("start", { isEntry: true }),
    screen("detail", { parentId: "home" }), screen("photo", { parentId: "detail" }),
  ]);
  expect(outline(tree)).toEqual([["start"], ["home", ["detail", ["photo"]]], ["loose"]]);
  expect(countTree(tree[1])).toBe(3);
});

it("keeps screens whose parent is not shown, or that form a loop", () => {
  const tree = buildTree([
    screen("orphan", { parentId: "gone" }), screen("a", { parentId: "b" }), screen("b", { parentId: "a" }), screen("c", { parentId: "a" }),
  ]);
  expect(tree.reduce((sum, node) => sum + countTree(node), 0)).toBe(4);
});

it("sections screens by group order, ungrouped last", () => {
  const group = (id: string, position: number) => ({ id, key: id, name: id, color: "blue", position });
  const sections = sectionByGroup([group("two", 2), group("one", 1)], [screen("x"), screen("a", { groupId: "two" }), screen("y", { groupId: "deleted" })]);
  expect(sections.map((s) => [s.id, s.screens.map((item) => item.id)])).toEqual([["one", []], ["two", ["a"]], ["ungrouped", ["x", "y"]]]);
});
