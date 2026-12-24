import type { Connection } from "@/api/types";
import { groupBy } from "@/lib/group-by";

/** The connections to follow, in order. Empty when both screens are the same, null when there is no way. */
export function shortestPath(connections: Connection[], fromId: string, toId: string): Connection[] | null {
  const active = connections.filter((connection) => connection.lifecycle === "active");
  const forward = active.filter((connection) => connection.kind !== "back");
  return search(forward, fromId, toId) ?? search(active, fromId, toId);
}

function search(connections: Connection[], fromId: string, toId: string): Connection[] | null {
  if (fromId === toId) return [];
  const outgoing = groupBy(connections, (connection) => connection.fromId);
  const arrivedBy = new Map<string, Connection>();
  const queue = [fromId];
  for (const id of queue) {
    for (const connection of outgoing.get(id) ?? []) {
      const next = connection.toId;
      if (next === fromId || arrivedBy.has(next)) continue;
      arrivedBy.set(next, connection);
      if (next === toId) return walkBack(arrivedBy, fromId, toId);
      queue.push(next);
    }
  }
  return null;
}

function walkBack(arrivedBy: Map<string, Connection>, fromId: string, toId: string): Connection[] {
  const steps: Connection[] = [];
  for (let id = toId; id !== fromId; ) {
    const connection = arrivedBy.get(id)!;
    steps.unshift(connection);
    id = connection.fromId;
  }
  return steps;
}
