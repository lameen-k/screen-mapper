import type { Connection, ProjectMap, Screen } from "@/api/types";

/** What the display menu controls. */
export interface DisplayOptions {
  /** Only the main direction, with the other arrows of a screen when it is selected, or all of them. */
  arrows: "main" | "all";
  showBack: boolean;
  showTabs: boolean;
  showHidden: boolean;
}

export const defaultDisplay: DisplayOptions = { arrows: "main", showBack: false, showTabs: false, showHidden: false };

export function isHiddenOn(screen: Screen, targetId: string): boolean {
  return screen.hiddenTargetIds.includes(targetId);
}

export function appliesTo(connection: Connection, targetId: string): boolean {
  return connection.targetIds.length === 0 || connection.targetIds.includes(targetId);
}

/** Screens that exist on the target, or all of them when hidden ones are shown. */
export function visibleScreens(map: ProjectMap, targetId: string, showHidden: boolean): Screen[] {
  return showHidden ? map.screens : map.screens.filter((screen) => !isHiddenOn(screen, targetId));
}

/** Every connection that can be followed on the target, whatever the display menu says. */
export function usableConnections(map: ProjectMap, targetId: string, showHidden = false): Connection[] {
  const ids = new Set(visibleScreens(map, targetId, showHidden).map((screen) => screen.id));
  return map.connections.filter(
    (connection) =>
      ids.has(connection.fromId) && ids.has(connection.toId) && (showHidden || appliesTo(connection, targetId)),
  );
}

/** Whether a connection is drawn as an arrow. */
export function isDrawn(connection: Connection, options: DisplayOptions): boolean {
  if (connection.kind === "back") return options.showBack;
  if (connection.kind === "tab") return options.showTabs;
  return true;
}

/** The selected screen and everything one step away from it. */
export function neighbours(selectedId: string, connections: Connection[]): Set<string> {
  const ids = new Set([selectedId]);
  for (const { fromId, toId } of connections) {
    if (fromId === selectedId) ids.add(toId);
    if (toId === selectedId) ids.add(fromId);
  }
  return ids;
}

export interface GroupLink {
  id: string;
  fromGroupId: string;
  toGroupId: string;
  count: number;
}

/** Connections between groups, merged into one per direction. Used when zoomed far out. */
export function groupLinks(screens: Screen[], connections: Connection[]): GroupLink[] {
  const groupOf = new Map(screens.map((screen) => [screen.id, screen.groupId ?? UNGROUPED]));
  const links = new Map<string, GroupLink>();
  for (const { fromId, toId } of connections) {
    const fromGroupId = groupOf.get(fromId);
    const toGroupId = groupOf.get(toId);
    if (!fromGroupId || !toGroupId || fromGroupId === toGroupId) continue;
    const id = `${fromGroupId}>${toGroupId}`;
    const link = links.get(id) ?? { id, fromGroupId, toGroupId, count: 0 };
    link.count += 1;
    links.set(id, link);
  }
  return [...links.values()];
}

/** Stands in for a group id on screens without a group. */
export const UNGROUPED = "ungrouped";
