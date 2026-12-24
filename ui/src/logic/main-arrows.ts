import type { Connection, Screen } from "@/api/types";
import { groupBy } from "@/lib/group-by";

/**
 * The main direction through an app: one connection into each screen, so that arrows read like a path
 * from the start. It comes from the screen's parent, or else from the shortest way to get there.
 */
export function mainArrows(screens: Screen[], connections: Connection[]): Set<string> {
  const byId = new Map(screens.map((screen) => [screen.id, screen]));
  const forward = connections.filter(
    ({ kind, fromId, toId, lifecycle }) =>
      kind !== "back" && lifecycle === "active" && fromId !== toId && byId.has(fromId) && byId.has(toId),
  );
  const outgoing = groupBy(forward, (connection) => connection.fromId);
  const incoming = groupBy(forward, (connection) => connection.toId);

  const reached = new Set<string>();
  const shortest = new Map<string, Connection>();
  const walk = (starts: Screen[]) => {
    let row = starts.map((screen) => screen.id).filter((id) => !reached.has(id));
    for (const id of row) reached.add(id);
    while (row.length > 0) {
      const next = new Map<string, Connection>();
      for (const connection of row.flatMap((id) => outgoing.get(id) ?? [])) {
        const { toId } = connection;
        if (reached.has(toId)) continue;
        // Of equally short ways, one from the same group makes the shorter arrow.
        const inGroup = byId.get(connection.fromId)!.groupId === byId.get(toId)!.groupId;
        if (!next.has(toId) || (inGroup && byId.get(next.get(toId)!.fromId)!.groupId !== byId.get(toId)!.groupId)) {
          next.set(toId, connection);
        }
      }
      for (const [id, connection] of next) {
        reached.add(id);
        shortest.set(id, connection);
      }
      row = [...next.keys()];
    }
  };
  walk(screens.filter((screen) => screen.isEntry));
  // Then what the start does not lead to, such as a screen that opens from a link.
  walk(screens.filter((screen) => !incoming.has(screen.id)));
  for (const screen of screens) walk([screen]);

  return new Set(
    screens.flatMap(({ id, parentId, isEntry }) => {
      const fromParent = isEntry ? undefined : incoming.get(id)?.find((connection) => connection.fromId === parentId);
      const main = fromParent ?? shortest.get(id);
      return main ? [main.id] : [];
    }),
  );
}
