import type { Change, ChangeAction, Connection, Screen } from "@/api/types";
import { changeOnMap } from "@/logic/history";
import { neighbours } from "@/logic/view";

/** What stays bright on the canvas while everything else fades. Null means nothing fades. */
export interface Highlight {
  selectedId: string | null;
  brightScreens: ReadonlySet<string> | null;
  /** With the step number when the arrow is part of a route. */
  brightEdges: ReadonlyMap<string, number | null> | null;
  /** Screens and arrows marked as added, changed or removed. */
  marks: ReadonlyMap<string, ChangeAction> | null;
}

interface Input {
  selectedId: string | null;
  route: Connection[] | null;
  change: Change | null;
  screens: Screen[];
  /** All connections of the target, and the ones drawn as arrows. */
  connections: Connection[];
  drawn: Connection[];
}

/** A route comes first, then a change from the history, then the selected screen. */
export function highlight({ selectedId, route, change, screens, connections, drawn }: Input): Highlight {
  if (route) {
    return {
      selectedId,
      brightScreens: new Set(route.flatMap((step) => [step.fromId, step.toId])),
      brightEdges: new Map(route.map((step, index) => [step.id, index + 1])),
      marks: null,
    };
  }
  if (change) {
    const found = changeOnMap(change, { screens, connections });
    return {
      selectedId,
      brightScreens: new Set([...found.screens.keys(), ...found.around, ...(selectedId ? [selectedId] : [])]),
      brightEdges: new Map([...found.connections.keys()].map((id) => [id, null])),
      marks: new Map([...found.screens, ...found.connections]),
    };
  }
  if (selectedId) {
    const own = drawn.filter(({ fromId, toId }) => fromId === selectedId || toId === selectedId);
    return {
      selectedId,
      brightScreens: neighbours(selectedId, drawn),
      brightEdges: new Map(own.map((connection) => [connection.id, null])),
      marks: null,
    };
  }
  return { selectedId: null, brightScreens: null, brightEdges: null, marks: null };
}
