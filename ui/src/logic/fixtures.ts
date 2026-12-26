import type { Connection, ProjectMap, Screen, Shot, Target } from "@/api/types";

/** Builders for tests. Each fills in everything a test does not care about. */

export function screen(id: string, fields: Partial<Screen> = {}): Screen {
  return {
    id, key: id, title: id, description: "", kind: "screen", groupId: null, parentId: null, route: "", isEntry: false,
    sourceFiles: [], sourceHash: null, notes: "", x: null, y: null, level: "auto", simpleX: null, simpleY: null, states: [], hiddenTargetIds: [], lockedFields: [],
    createdBy: "agent", lifecycle: "active", updatedAt: "2026-01-01T00:00:00Z", ...fields,
  };
}

export function connection(fromId: string, toId: string, fields: Partial<Connection> = {}): Connection {
  return {
    id: `${fromId}-${toId}`, syncKey: `${fromId}-${toId}`, fromId, toId, trigger: "", kind: "push", hotspots: {},
    targetIds: [], locked: false, lifecycle: "active", ...fields,
  };
}

export function shot(screenId: string, targetId: string, fields: Partial<Shot> = {}): Shot {
  return {
    id: `${screenId}-${targetId}-${fields.state ?? "default"}`, screenId, targetId, state: "default", width: 390, height: 844,
    hash: "h", sourceHash: null, stale: false, capturedAt: "2026-01-01T00:00:00Z", ...fields,
  };
}

export function target(id: string, fields: Partial<Target> = {}): Target {
  return { id, key: id, name: id, platform: "ios", formFactor: "phone", width: 393, height: 852, position: 0, lockedFields: [], ...fields };
}

export function projectMap(fields: Partial<ProjectMap>): ProjectMap {
  return {
    project: { id: "p", slug: "p", name: "p", description: "", createdAt: "", updatedAt: "" },
    targets: [target("phone"), target("tablet")], groups: [], screens: [], connections: [], shots: [], ...fields,
  };
}
