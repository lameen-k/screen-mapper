import type { Connection, Screen } from "@/api/types";
import { groupBy } from "@/lib/group-by";

export type FlowMode = "simple" | "full";

/** What the flow canvas shows. */
export interface Flow {
  screens: Screen[];
  connections: Connection[];
  /** Details tucked into each main screen, whether they are shown now or not. Empty in the full flow. */
  details: ReadonlyMap<string, Screen[]>;
}

/** From this size on, a project opens in the simplified flow. */
const LARGE = 40;

/**
 * Screens that matter to the flow. A sheet or modal inside another screen is a detail, unless
 * a main screen lives inside it. `level` overrides that.
 */
export function mainScreens(screens: Screen[]): Set<string> {
  const ids = new Set(screens.map((screen) => screen.id));
  const children = groupBy(screens, (screen) => screen.parentId ?? "");
  const known = new Map<string, boolean>();
  const isMain = (screen: Screen): boolean => {
    const answer = known.get(screen.id);
    if (answer !== undefined) return answer;
    known.set(screen.id, false); // In case parents form a loop.
    const inside = screen.parentId !== null && ids.has(screen.parentId);
    const small = screen.kind === "sheet" || screen.kind === "modal";
    const main =
      screen.level === "auto" ? !small || !inside || (children.get(screen.id) ?? []).some(isMain) : screen.level === "main";
    known.set(screen.id, main);
    return main;
  };
  return new Set(screens.filter(isMain).map((screen) => screen.id));
}

export function defaultMode(screens: Screen[]): FlowMode {
  return screens.length > LARGE && mainScreens(screens).size < screens.length ? "simple" : "full";
}

/** The main screen each detail is tucked into: the nearest one above it, or else one that leads to it. */
export function detailOwners(screens: Screen[], connections: Connection[]): Map<string, string> {
  const main = mainScreens(screens);
  const byId = new Map(screens.map((screen) => [screen.id, screen]));
  const incoming = groupBy(connections, (connection) => connection.toId);
  const ownerOf = (id: string, seen: Set<string>): string | undefined => {
    if (main.has(id)) return id;
    if (seen.has(id)) return undefined;
    seen.add(id);
    const parentId = byId.get(id)?.parentId;
    const above = [...(parentId && byId.has(parentId) ? [parentId] : []), ...(incoming.get(id) ?? []).map((c) => c.fromId)];
    for (const next of above) {
      const owner = ownerOf(next, seen);
      if (owner) return owner;
    }
    return undefined;
  };
  const owners = new Map<string, string>();
  for (const { id } of screens) {
    // A detail nothing leads to belongs to itself, so that it can still be opened.
    if (!main.has(id)) owners.set(id, ownerOf(id, new Set()) ?? id);
  }
  return owners;
}

/** The flow with only main screens, and the details of the ones in `opened`. */
export function simplify(screens: Screen[], connections: Connection[], opened: ReadonlySet<string>): Flow {
  const owners = detailOwners(screens, connections);
  const isShown = ({ id }: Screen) => !owners.has(id) || opened.has(owners.get(id)!);
  const shown = screens.filter(isShown).map((screen) => ({ ...screen, x: screen.simpleX, y: screen.simpleY }));
  const ids = new Set(shown.map((screen) => screen.id));
  const direct = connections.filter(({ fromId, toId }) => ids.has(fromId) && ids.has(toId));
  return {
    screens: shown,
    connections: [...direct, ...shortcuts(screens, connections, ids, direct)],
    details: groupBy(screens.filter((screen) => owners.has(screen.id)), (screen) => owners.get(screen.id)!),
  };
}

/**
 * One arrow for each path that runs through hidden screens, named after its first step. Paths that only
 * lead back up, such as confirming a deletion, are left out.
 */
function shortcuts(screens: Screen[], connections: Connection[], shown: ReadonlySet<string>, direct: Connection[]): Connection[] {
  const onward = groupBy(
    connections.filter(({ kind, lifecycle }) => kind !== "back" && kind !== "tab" && lifecycle === "active"),
    (connection) => connection.fromId,
  );
  const parents = new Map(screens.map((screen) => [screen.id, screen.parentId]));
  const known = new Set(direct.map(({ fromId, toId }) => `${fromId}>${toId}`));
  const found: Connection[] = [];
  for (const start of shown) {
    const above = new Set([start]);
    for (let id = parents.get(start); id && !above.has(id); id = parents.get(id)) above.add(id);
    const seen = new Set<string>();
    const follow = (id: string, first: Connection) => {
      if (shown.has(id)) {
        const pair = `${start}>${id}`;
        if (above.has(id) || known.has(pair)) return;
        known.add(pair);
        found.push({ ...first, id: `via:${pair}`, toId: id, hotspots: {} });
        return;
      }
      if (seen.has(id)) return;
      seen.add(id);
      for (const next of onward.get(id) ?? []) follow(next.toId, first);
    };
    for (const first of onward.get(start) ?? []) if (!shown.has(first.toId)) follow(first.toId, first);
  }
  return found;
}
