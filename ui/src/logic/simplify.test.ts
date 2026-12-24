import { describe, expect, it } from "vitest";
import { connection, screen } from "./fixtures";
import { defaultMode, mainScreens, simplify } from "./simplify";

const shelf = screen("shelf", { kind: "tab" });
const scan = screen("scan", { kind: "modal", parentId: "shelf" });
const form = screen("form", { parentId: "scan" });
const filter = screen("filter", { kind: "sheet", parentId: "shelf" });
const remove = screen("remove", { kind: "sheet", parentId: "form" });
const paywall = screen("paywall", { kind: "modal" });

describe("main screens", () => {
  const main = (...screens: Parameters<typeof mainScreens>[0]) => [...mainScreens(screens)];

  it("tucks away sheets and modals inside a screen, but not ones that hold a main screen or stand alone", () => {
    expect(main(shelf, scan, form, filter, remove, paywall)).toEqual(["shelf", "scan", "form", "paywall"]);
  });
  it("follows the level when there is one", () => {
    expect(main(shelf, { ...filter, level: "main" }, { ...form, level: "detail" })).toEqual(["shelf", "filter"]);
  });
  it("survives parents that form a loop", () => {
    expect(main(screen("a", { kind: "sheet", parentId: "b" }), screen("b", { kind: "sheet", parentId: "a" }))).toEqual([]);
  });
});

describe("the simplified flow", () => {
  const hiddenScan = { ...scan, level: "detail" as const };
  const all = [shelf, hiddenScan, form, filter, remove];
  const links = [
    connection("shelf", "scan", { trigger: "Tap Add" }),
    connection("scan", "form", { trigger: "Scan a code" }),
    connection("shelf", "filter"),
    connection("form", "remove"),
    connection("remove", "shelf"),
  ];
  const view = (opened: string[] = []) => simplify(all, links, new Set(opened));
  const arrows = (flow: ReturnType<typeof view>) => flow.connections.map(({ fromId, toId, trigger }) => `${fromId}>${toId} ${trigger}`.trim());

  it("draws one arrow through hidden screens, and none that only lead back up", () => {
    expect(view().screens.map(({ id }) => id)).toEqual(["shelf", "form"]);
    expect(arrows(view())).toEqual(["shelf>form Tap Add"]);
  });
  it("shows the details of an opened screen with their own arrows", () => {
    const flow = view(["shelf"]);
    expect(flow.screens.map(({ id }) => id)).toEqual(["shelf", "scan", "form", "filter"]);
    expect(arrows(flow)).toEqual(["shelf>scan Tap Add", "scan>form Scan a code", "shelf>filter"]);
    expect(flow.details.get("shelf")?.map(({ id }) => id)).toEqual(["scan", "filter"]);
  });
  it("uses its own positions", () => {
    const [moved] = simplify([screen("a", { x: 1, y: 1, simpleX: 5, simpleY: 6 })], [], new Set()).screens;
    expect([moved.x, moved.y]).toEqual([5, 6]);
  });
  it("keeps a detail that nothing leads to within reach", () => {
    const alone = screen("alone", { level: "detail" });
    expect(simplify([alone], [], new Set()).screens).toEqual([]);
    expect(simplify([alone], [], new Set(["alone"])).screens).toHaveLength(1);
  });
});

it("opens large apps simplified, if that leaves anything out", () => {
  const many = Array.from({ length: 50 }, (_, i) => screen(`s${i}`));
  expect(defaultMode(many)).toBe("full");
  expect(defaultMode([...many, { ...filter, parentId: "s0" }])).toBe("simple");
  expect(defaultMode([shelf, filter])).toBe("full");
});
