import { describe, expect, it } from "vitest";
import type { Change, ChangeEntry } from "@/api/types";
import { connection, projectMap, screen } from "./fixtures";
import { agentChangesSince, changeOnMap, describeChange, describeEntry, entriesOf, lastAgentChange, undoState } from "./history";

function entry(fields: Partial<ChangeEntry>): ChangeEntry {
  return { item: "screen", id: "home", name: "Home", action: "changed", fields: [], screenIds: [], ...fields };
}
function change(entries: ChangeEntry[], fields: Partial<Change> = {}): Change {
  return { id: "1", actor: "user", kind: "edit", at: "2026-01-01T00:00:00Z", undone: false, entries, ...fields };
}
const many = (count: number, fields: Partial<ChangeEntry>) => Array.from({ length: count }, (_, i) => entry({ id: `${i}`, ...fields }));

describe("describeChange", () => {
  const agent = { actor: "agent", kind: "sync" } as const;
  it.each<[string, Change]>([
    ["Agent synced: 3 screens added, 2 changed", change([...many(3, { action: "added" }), ...many(2, {})], agent)],
    ["Agent synced: 1 screen removed, 2 connections added", change([entry({ action: "removed" }), ...many(2, { item: "connection", action: "added" })], agent)],
    ["Agent synced: nothing visible changed", change([], agent)],
    ["You renamed Home", change([entry({ fields: ["title"] })])],
    ["You renamed the project Trailhead", change([entry({ item: "project", fields: ["name"], name: "Trailhead", screenIds: [] })])],
    ["You moved Home", change([entry({ fields: ["x", "y"] })])],
    ["You moved 4 screens", change(many(4, { fields: ["x"] }))],
    ["You changed the notes and route of Home", change([entry({ fields: ["notes", "route"] })])],
    ["You changed Home", change([entry({ fields: ["notes", "route", "title"] })])],
    ["You deleted Home", change([entry({ item: "connection", action: "removed", name: "A → Home" }), entry({ action: "removed" }), entry({ item: "shot", action: "removed" })])],
    ["You deleted the group Explore", change([...many(5, { fields: ["groupId"] }), entry({ item: "group", action: "removed", name: "Explore" })])],
    ["You added the connection Home → Map", change([entry({ item: "connection", action: "added", name: "Home → Map" })])],
    ["You changed where to tap for the connection Home → Map", change([entry({ item: "connection", fields: ["hotspots"], name: "Home → Map" })])],
    ["You replaced the screenshot of Home on iPhone", change([entry({ item: "shot", fields: ["hash"], name: "Home on iPhone" })])],
    ["Agent added 12 screenshots", change(many(12, { item: "shot", action: "added" }), { actor: "agent", kind: "screenshots" })],
  ])("%s", (text, input) => expect(describeChange(input)).toBe(text));
});

it("names what changed on one item", () => {
  expect(describeEntry(entry({ fields: ["title", "x", "y"] }))).toBe("Title, position");
  expect(describeEntry(entry({ item: "shot", action: "added" }))).toBe("New screenshot");
  expect(describeEntry(entry({ action: "removed" }))).toBe("Removed");
});

it("offers redo only right after an undo, and never for an agent's change", () => {
  const user = (undone: boolean) => change([], { undone });
  const agent = change([], { actor: "agent" });
  expect(undoState([agent])).toEqual({ canUndo: false, canRedo: false });
  expect(undoState([agent, user(true), user(false)])).toEqual({ canUndo: true, canRedo: true });
  expect(undoState([user(false), user(true)])).toEqual({ canUndo: true, canRedo: false });
});

it("finds what an agent did since a moment", () => {
  const at = (hour: number, fields: Partial<Change> = {}) => change([], { actor: "agent", at: `2026-01-01T0${hour}:00:00Z`, ...fields });
  const changes = [at(5, { actor: "user" }), at(4, { undone: true }), at(3), at(1)];
  expect(lastAgentChange(changes)).toBe("2026-01-01T03:00:00Z");
  expect(agentChangesSince(changes, "2026-01-01T02:00:00Z")).toEqual([changes[2]]);
  expect(lastAgentChange([])).toBe("");
});

it("lists the screen itself before what belongs to it", () => {
  const link = entry({ id: "l", item: "connection", screenIds: ["home", "map"] });
  const own = entry({ screenIds: ["home"] });
  expect(entriesOf(change([link, own, entry({ id: "map", screenIds: ["map"] })]), "home")).toEqual([own, link]);
});

it("points at what is still on the map", () => {
  const map = projectMap({ screens: [screen("a"), screen("b"), screen("c")], connections: [connection("a", "b")] });
  const found = changeOnMap(
    change([
      entry({ id: "a", action: "added" }),
      entry({ id: "gone", action: "removed" }),
      entry({ id: "a-b", item: "connection", action: "added", screenIds: ["a", "b"] }),
      entry({ id: "old", item: "connection", action: "removed", screenIds: ["a", "gone"] }),
      entry({ id: "s1", item: "shot", action: "added", screenIds: ["a"] }),
      entry({ id: "s2", item: "shot", action: "removed", screenIds: ["c"] }),
    ]),
    map,
  );
  expect([...found.screens]).toEqual([["a", "added"], ["c", "changed"]]);
  expect([...found.around]).toEqual(["a", "b"]);
  expect([...found.connections]).toEqual([["a-b", "added"]]);
});
