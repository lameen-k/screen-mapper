import type { Edge, Node } from "@xyflow/react";
import type { Connection, Screen, ScreenKind, Target } from "@/api/types";
import { groupColor } from "@/lib/colors";
import { type AutoLayout, groupArea, type Point, placeScreens, type Route, type Size, TITLE_HEIGHT } from "@/logic/layout";
import { mainArrows } from "@/logic/main-arrows";
import { screenFlags, type ShotIndex } from "@/logic/shots";
import type { GroupSection } from "@/logic/tree";
import { type DisplayOptions, groupLinks, isDrawn, isHiddenOn } from "@/logic/view";

/** Only plain values, so that an unchanged node is recognised and not drawn again. */
export type ScreenNodeData = {
  title: string;
  kind: ScreenKind;
  isEntry: boolean;
  shotId: string | null;
  shotHash: string;
  outdated: boolean;
  removed: boolean;
  hidden: boolean;
  frameWidth: number;
  frameHeight: number;
  radius: number;
  /** How many details are tucked into it, and whether they are shown. */
  details: number;
  opened: boolean;
  /** How many states have a screenshot. */
  states: number;
};
export type GroupNodeData = { name: string; color: string; screenCount: number; attention: number };
export type FlowEdgeData = { trigger: string; kind: Connection["kind"]; removed: boolean; crossesGroups: boolean; extra: boolean; route?: Route };
export type GroupEdgeData = { count: number };

export type ScreenFlowNode = Node<ScreenNodeData, "screen">;
export type GroupFlowNode = Node<GroupNodeData, "area">;
export type FlowNode = ScreenFlowNode | GroupFlowNode;
export type ScreenFlowEdge = Edge<FlowEdgeData, "connection">;
export type GroupFlowEdge = Edge<GroupEdgeData, "groups">;
export type FlowEdge = ScreenFlowEdge | GroupFlowEdge;

export const groupNodeId = (id: string) => `group:${id}`;

const radii: Partial<Record<Target["formFactor"], number>> = { phone: 28, foldable: 20, tablet: 14, watch: 60 };

interface NodeInput {
  sections: GroupSection[];
  layout: AutoLayout;
  frame: Size;
  target: Target;
  shots: ShotIndex;
  details: ReadonlyMap<string, Screen[]>;
}

export function buildNodes({ sections, layout, frame, target, shots, details }: NodeInput): FlowNode[] {
  const size = { width: frame.width, height: frame.height + TITLE_HEIGHT };
  const positions = placeScreens(sections.flatMap((section) => section.screens), layout.screens, size);
  const shown = new Set(sections.flatMap((section) => section.screens.map((screen) => screen.id)));
  return sections.flatMap((section): FlowNode[] => {
    if (section.screens.length === 0) return [];
    const flags = section.screens.map((screen) => screenFlags(screen, target.id, shots));
    const area = groupArea(section.screens.map((screen) => positions.get(screen.id)!), size);
    const group: GroupFlowNode = {
      id: groupNodeId(section.id),
      type: "area",
      position: { x: area.x, y: area.y },
      width: area.width,
      height: area.height,
      zIndex: -1,
      draggable: false,
      connectable: false,
      data: {
        name: section.group?.name ?? "No group",
        color: groupColor(section.group?.color),
        screenCount: section.screens.length,
        attention: flags.filter((list) => list.length > 0).length,
      },
    };
    return [group, ...section.screens.map((screen, i) => screenNode(screen, positions.get(screen.id)!, flags[i].includes("outdated")))];
  });

  function screenNode(screen: Screen, position: Point, outdated: boolean): ScreenFlowNode {
    const shot = shots.get(screen.id, target.id);
    const own = (details.get(screen.id) ?? []).filter((detail) => detail.id !== screen.id);
    return {
      id: screen.id,
      type: "screen",
      position,
      ...size,
      zIndex: 1,
      data: {
        title: screen.title,
        kind: screen.kind,
        isEntry: screen.isEntry,
        shotId: shot?.id ?? null,
        shotHash: shot?.hash ?? "",
        outdated,
        removed: screen.lifecycle === "removed",
        hidden: isHiddenOn(screen, target.id),
        frameWidth: frame.width,
        frameHeight: frame.height,
        radius: radii[target.formFactor] ?? 8,
        details: own.length,
        opened: own.some((detail) => shown.has(detail.id)),
        states: shots.states(screen.id, target.id).length,
      },
    };
  }
}

interface EdgeInput {
  screens: Screen[];
  connections: Connection[];
  layout: AutoLayout;
  display: DisplayOptions;
  /** Ids of connections that are drawn even when their kind is hidden. */
  pointedOut: string[];
}

export function buildEdges({ screens, connections, layout, display, pointedOut }: EdgeInput): FlowEdge[] {
  const groupOf = new Map(screens.map((screen) => [screen.id, screen.groupId]));
  const always = new Set(pointedOut);
  const drawn = connections.filter(
    (connection) => (isDrawn(connection, display) || always.has(connection.id)) && connection.fromId !== connection.toId,
  );
  // Back and tab connections have their own switches, so whoever turned those on wants to see them.
  const main = display.arrows === "main" ? mainArrows(screens, connections) : null;
  const isExtra = ({ id, kind }: Connection) => main !== null && kind !== "back" && kind !== "tab" && !main.has(id);
  const titles = new Map(screens.map((screen) => [screen.id, screen.title]));
  const single = drawn.map((connection): ScreenFlowEdge => ({
    id: connection.id,
    ariaLabel: `${titles.get(connection.fromId)} → ${titles.get(connection.toId)}: ${connection.trigger}`,
    type: "connection",
    source: connection.fromId,
    target: connection.toId,
    data: {
      trigger: connection.trigger,
      kind: connection.kind,
      removed: connection.lifecycle === "removed",
      crossesGroups: groupOf.get(connection.fromId) !== groupOf.get(connection.toId),
      extra: isExtra(connection),
      route: layout.routes.get(connection.id),
    },
  }));
  const merged = groupLinks(screens, drawn.filter((connection) => !isExtra(connection))).map((link): GroupFlowEdge => ({
    id: `groups:${link.id}`,
    ariaLabel: `${link.count} connections between groups`,
    type: "groups",
    source: groupNodeId(link.fromGroupId),
    target: groupNodeId(link.toGroupId),
    // Under the group cards, so that their names stay readable.
    zIndex: -2,
    data: { count: link.count },
  }));
  return [...single, ...merged];
}

/** Keeps the previous object for every node that did not change. */
export function reuseNodes(previous: FlowNode[], next: FlowNode[]): FlowNode[] {
  const before = new Map(previous.map((node) => [node.id, node]));
  return next.map((node) => {
    const old = before.get(node.id);
    const same =
      old &&
      old.position.x === node.position.x &&
      old.position.y === node.position.y &&
      old.width === node.width &&
      old.height === node.height &&
      shallowEqual(old.data, node.data);
    return same ? old : node;
  });
}

function shallowEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return Object.keys(b).every((key) => Object.is(a[key], b[key]));
}
