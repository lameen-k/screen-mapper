import type { Change, ChangeAction, ChangeEntry, ItemKind, ProjectMap } from "@/api/types";
import { fieldLabel } from "@/lib/labels";

/** Whether Undo and Redo have something to do. The server picks the same change. */
export function undoState(changes: Change[]): { canUndo: boolean; canRedo: boolean } {
  const own = changes.filter((change) => change.actor === "user");
  return { canUndo: own.some((change) => !change.undone), canRedo: own[0]?.undone ?? false };
}

/** When an agent last changed something, as an ISO time. Empty if it never did. */
export function lastAgentChange(changes: Change[]): string {
  return changes.reduce((last, { actor, undone, at }) => (actor === "agent" && !undone && at > last ? at : last), "");
}

/** Changes by an agent after the given time, newest first. */
export function agentChangesSince(changes: Change[], since: string): Change[] {
  return changes.filter(({ actor, undone, at }) => actor === "agent" && !undone && at > since);
}

// ---- Wording ----

const nouns: Record<ItemKind, [one: string, many: string]> = {
  screen: ["screen", "screens"],
  connection: ["connection", "connections"],
  shot: ["screenshot", "screenshots"],
  group: ["group", "groups"],
  target: ["target", "targets"],
  project: ["project", "projects"],
};
const itemOrder = Object.keys(nouns) as ItemKind[];
const actionOrder: ChangeAction[] = ["added", "changed", "removed"];

const amount = (count: number, item: ItemKind) => `${count} ${nouns[item][count === 1 ? 0 : 1]}`;

/** One change in a sentence, such as "You renamed Home". */
export function describeChange(change: Change): string {
  const who = change.actor === "user" ? "You" : "Agent";
  if (change.entries.length === 0) return change.kind === "sync" ? `${who} synced: nothing visible changed` : `${who} made a small change`;
  if (change.kind === "sync") return `${who} synced: ${countEntries(change.entries)}`;
  return `${who} ${describeEdit(change.entries)}`;
}

/** "3 screens added, 2 changed, 1 connection removed". The noun is said once for each kind of item. */
function countEntries(entries: ChangeEntry[]): string {
  return itemOrder
    .flatMap((item) => {
      const counts = actionOrder
        .map((action) => ({ action, count: entries.filter((entry) => entry.item === item && entry.action === action).length }))
        .filter(({ count }) => count > 0);
      return counts.map(({ action, count }, index) => `${index === 0 ? amount(count, item) : count} ${action}`);
    })
    .join(", ");
}

function describeEdit(entries: ChangeEntry[]): string {
  // Deleting or adding something also touches what belongs to it. Only the thing itself is worth saying.
  const order: ItemKind[] = ["project", "target", "group", "screen", "connection", "shot"];
  for (const action of ["removed", "added"] as const) {
    for (const item of order) {
      const same = entries.filter((entry) => entry.action === action && entry.item === item);
      if (same.length > 0) return `${action === "removed" ? "deleted" : "added"} ${nameAll(same)}`;
    }
  }
  const item = order.find((kind) => entries.some((entry) => entry.item === kind))!;
  const same = entries.filter((entry) => entry.item === item);
  const fields = changedFields(same);
  if (item === "shot") return `replaced ${nameAll(same)}`;
  if (fields.length === 1 && fields[0] === "position" && item === "screen") return `moved ${nameAll(same)}`;
  if (same.length > 1 || fields.length > 2) return `changed ${nameAll(same)}`;
  if (fields.length === 1 && (fields[0] === "title" || fields[0] === "name")) return `renamed ${nameAll(same)}`;
  if (fields.length === 1 && fields[0] === "where to tap") return `changed where to tap for ${nameAll(same)}`;
  return `changed the ${fields.join(" and ")} of ${nameAll(same)}`;
}

function nameAll(entries: ChangeEntry[]): string {
  const [{ item, name }] = entries;
  if (entries.length > 1) return amount(entries.length, item);
  if (item === "screen") return name || "a screen";
  return item === "shot" ? `the screenshot of ${name}` : `the ${nouns[item][0]} ${name}`;
}

/** Names of the changed fields in plain words, each once. */
export function changedFields(entries: Pick<ChangeEntry, "fields">[]): string[] {
  return [...new Set(entries.flatMap((entry) => entry.fields.map(fieldLabel)))];
}

/** What happened to one item, for the list below a change: "Title and notes", "New screenshot". */
export function describeEntry({ item, action, fields }: ChangeEntry): string {
  if (item === "shot") return { added: "New screenshot", changed: "Screenshot replaced", removed: "Screenshot removed" }[action];
  if (action !== "changed") return { added: "Added", removed: "Removed" }[action];
  const text = changedFields([{ fields }]).join(", ");
  return text ? text[0].toUpperCase() + text.slice(1) : "Changed";
}

// ---- On the map ----

export interface ChangeOnMap {
  /** Screens the change touched, and how. A new or removed screenshot counts as a changed screen. */
  screens: ReadonlyMap<string, ChangeAction>;
  /** Both ends of changed connections, shown for orientation. */
  around: ReadonlySet<string>;
  connections: ReadonlyMap<string, ChangeAction>;
}

/** Which parts of a change can be pointed at. Things deleted since then are not on the map any more. */
export function changeOnMap(change: Change, map: Pick<ProjectMap, "screens" | "connections">): ChangeOnMap {
  const screenIds = new Set(map.screens.map((screen) => screen.id));
  const connectionIds = new Set(map.connections.map((connection) => connection.id));
  const screens = new Map<string, ChangeAction>();
  const around = new Set<string>();
  const connections = new Map<string, ChangeAction>();
  for (const { item, id, action, screenIds: near } of change.entries) {
    if (item === "screen" && screenIds.has(id)) screens.set(id, action);
    if (item === "connection" && connectionIds.has(id)) connections.set(id, action);
    if (item === "connection") for (const end of near) if (screenIds.has(end)) around.add(end);
  }
  for (const { item, screenIds: near } of change.entries) {
    if (item !== "shot") continue;
    for (const id of near) if (screenIds.has(id) && !screens.has(id)) screens.set(id, "changed");
  }
  return { screens, around, connections };
}

/** Screens first, then what belongs to them. */
export function sortEntries(entries: ChangeEntry[]): ChangeEntry[] {
  return entries.toSorted((a, b) => itemOrder.indexOf(a.item) - itemOrder.indexOf(b.item));
}

/** What a change did to one screen. */
export function entriesOf(change: Change, screenId: string): ChangeEntry[] {
  return sortEntries(change.entries.filter((entry) => entry.screenIds.includes(screenId)));
}
