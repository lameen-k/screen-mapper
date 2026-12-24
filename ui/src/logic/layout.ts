import type { ElkNode } from "elkjs/lib/elk-api";
import type { Connection, Screen, Target } from "@/api/types";
import { groupBy } from "@/lib/group-by";
import type { GroupSection } from "./tree";

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Rect = Point & Size;

/** Room above the screenshot for the title. */
export const TITLE_HEIGHT = 92;
const GROUP_PADDING = { top: 104, side: 56, bottom: 56 };
const GROUP_GAP = 150;
/** Between columns of screens. Arrows and their labels go here. */
export const COLUMN_GAP = 140;
/** Shape the whole map aims for: a little wider than most windows, which have panels at the sides. */
const MAP_ASPECT = 1.55;

/** Size of a screenshot on the canvas. Same scale for every screen of a target. */
export function frameSize(target: Pick<Target, "width" | "height">): Size {
  const scale = Math.min(520 / target.height, 320 / target.width);
  return { width: Math.round(target.width * scale), height: Math.round(target.height * scale) };
}

/** Everything the automatic layout depends on. Titles, screenshots and positions do not matter to it. */
export interface LayoutInput {
  size: Size;
  groups: { id: string; screens: string[]; links: { id: string; from: string; to: string }[] }[];
}

export function layoutInput(sections: GroupSection[], connections: Connection[], frame: Size): LayoutInput {
  const structural = connections.filter(({ kind, fromId, toId }) => kind !== "back" && kind !== "tab" && fromId !== toId);
  return {
    size: { width: frame.width, height: frame.height + TITLE_HEIGHT },
    groups: sections
      .filter((section) => section.screens.length > 0)
      .map((section) => {
        const ids = new Set(section.screens.map((screen) => screen.id));
        return {
          id: section.id,
          screens: [...ids],
          links: structural
            .filter((link) => ids.has(link.fromId) && ids.has(link.toId))
            .map((link) => ({ id: link.id, from: link.fromId, to: link.toId })),
        };
      }),
  };
}

/** One ELK graph per group. Groups are laid out on their own, then packed together. */
export function elkGraph(group: LayoutInput["groups"][number], size: Size): ElkNode {
  const { top, side, bottom } = GROUP_PADDING;
  const columns = assignColumns(group.screens, group.links);
  return {
    id: group.id,
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.partitioning.activate": "true",
      "elk.separateConnectedComponents": "false",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      // The others keep more lines straight, but make groups up to 45% taller.
      "elk.layered.nodePlacement.strategy": "SIMPLE",
      "elk.spacing.nodeNode": "56",
      "elk.spacing.edgeNode": "32",
      "elk.spacing.edgeEdge": "18",
      "elk.layered.spacing.nodeNodeBetweenLayers": String(COLUMN_GAP),
      "elk.layered.spacing.edgeNodeBetweenLayers": "36",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "18",
      "elk.padding": `[top=${top},left=${side},bottom=${bottom},right=${side}]`,
    },
    children: group.screens.map((id) => ({
      id,
      ...size,
      layoutOptions: { "elk.partitioning.partition": String(columns.get(id)) },
    })),
    edges: group.links.map((link) => ({ id: link.id, sources: [link.from], targets: [link.to] })),
  };
}

/**
 * Column of each screen: how many steps it is from where the group starts. A column that would get
 * too tall continues in the next one, with the screens that lead on last, next to what they lead to.
 */
export function assignColumns(screens: string[], links: { from: string; to: string }[]): Map<string, number> {
  const next = groupBy(links, (link) => link.from);
  const reached = new Set(links.map((link) => link.to));
  const depth = new Map<string, number>();
  const visit = (starts: string[]) => {
    const queue = starts.filter((id) => !depth.has(id));
    for (const id of queue) depth.set(id, 0);
    for (const id of queue) {
      for (const { to } of next.get(id) ?? []) {
        if (depth.has(to)) continue;
        depth.set(to, depth.get(id)! + 1);
        queue.push(to);
      }
    }
  };
  visit(screens.filter((id) => !reached.has(id)));
  // What is left can only be reached in a circle. Start each circle at its first screen.
  for (const id of screens) visit([id]);

  const tallest = Math.max(3, Math.round(Math.sqrt(screens.length / 2.5)));
  const columns = new Map<string, number>();
  let column = 0;
  const steps = groupBy(screens, (id) => depth.get(id)!);
  for (const step of [...steps.keys()].sort((a, b) => a - b)) {
    const ordered = steps.get(step)!.sort((a, b) => Number(next.has(a)) - Number(next.has(b)));
    ordered.forEach((id, index) => columns.set(id, column + Math.floor(index / tallest)));
    column += Math.ceil(ordered.length / tallest);
  }
  return columns;
}

/** Line of a connection, and where its two screens were when it was drawn. */
export interface Route {
  points: Point[];
  from: Point;
  to: Point;
}

export interface AutoLayout {
  screens: Map<string, Point>;
  routes: Map<string, Route>;
}

/** Packs the groups in rows, in reading order, in the shape that fits a window best. */
export function packGroups(laidOut: ElkNode[]): AutoLayout {
  const boxes = laidOut.map((node) => ({ width: node.width ?? 0, height: node.height ?? 0 }));
  const corners = packRows(boxes);
  const layout: AutoLayout = { screens: new Map(), routes: new Map() };
  laidOut.forEach((node, index) => {
    const corner = corners[index];
    const shift = (point: Point): Point => ({ x: Math.round(corner.x + point.x), y: Math.round(corner.y + point.y) });
    for (const child of node.children ?? []) layout.screens.set(child.id, shift({ x: child.x ?? 0, y: child.y ?? 0 }));
    for (const edge of node.edges ?? []) {
      const section = edge.sections?.[0];
      const from = layout.screens.get(edge.sources[0]);
      const to = layout.screens.get(edge.targets[0]);
      if (!section || !from || !to) continue;
      const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(shift);
      layout.routes.set(edge.id, { points, from, to });
    }
  });
  return layout;
}

function packRows(boxes: Size[]): Point[] {
  let best: { corners: Point[]; score: number } | undefined;
  for (let first = 0; first < boxes.length; first += 1) {
    for (let last = first; last < boxes.length; last += 1) {
      const limit = boxes.slice(first, last + 1).reduce((sum, box) => sum + box.width + GROUP_GAP, 0);
      const { corners, width, height } = fillRows(boxes, limit);
      const score = Math.max(width / MAP_ASPECT, height);
      if (!best || score < best.score) best = { corners, score };
    }
  }
  return best?.corners ?? [];
}

function fillRows(boxes: Size[], limit: number) {
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  let width = 0;
  const corners = boxes.map((box) => {
    if (x > 0 && x + box.width > limit) {
      x = 0;
      y += rowHeight + GROUP_GAP;
      rowHeight = 0;
    }
    const corner = { x, y };
    x += box.width + GROUP_GAP;
    rowHeight = Math.max(rowHeight, box.height);
    width = Math.max(width, x - GROUP_GAP);
    return corner;
  });
  return { corners, width, height: y + rowHeight };
}

/**
 * Final positions: screens a person placed stay exactly there. An automatic screen that would
 * end up under one of them moves to the nearest free spot; all others keep their place.
 */
export function placeScreens(screens: Pick<Screen, "id" | "x" | "y">[], auto: Map<string, Point>, size: Size): Map<string, Point> {
  const placed = new Map<string, Point>();
  const waiting: { id: string; point: Point }[] = [];
  for (const { id, x, y } of screens) {
    if (x !== null && y !== null) placed.set(id, { x, y });
    else waiting.push({ id, point: auto.get(id) ?? { x: 0, y: 0 } });
  }
  if (placed.size === 0) return new Map(waiting.map(({ id, point }) => [id, point]));

  const taken = [...placed.values()];
  const free = (point: Point, others: Point[]) => others.every((other) => !overlaps(point, other, size));
  const blocked = waiting.filter(({ id, point }) => {
    if (!free(point, taken)) return true;
    placed.set(id, point);
    return false;
  });
  for (const { id, point } of blocked) placed.set(id, nearestFree(point, [...placed.values()], size));
  return placed;
}

const CLEARANCE = 32;

function overlaps(a: Point, b: Point, size: Size): boolean {
  return Math.abs(a.x - b.x) < size.width + CLEARANCE && Math.abs(a.y - b.y) < size.height + CLEARANCE;
}

/** Tries spots right beside the screens in the way, closest first. */
function nearestFree(point: Point, taken: Point[], size: Size): Point {
  const stepX = size.width + CLEARANCE;
  const stepY = size.height + CLEARANCE;
  const xs = [point.x, ...taken.flatMap((other) => [other.x - stepX, other.x + stepX])];
  const ys = [point.y, ...taken.flatMap((other) => [other.y - stepY, other.y + stepY])];
  const distance = (spot: Point) => Math.hypot(spot.x - point.x, spot.y - point.y);
  let best: Point | undefined;
  for (const x of xs) {
    for (const y of ys) {
      const spot = { x, y };
      if (best && distance(spot) >= distance(best)) continue;
      if (taken.every((other) => !overlaps(spot, other, size))) best = spot;
    }
  }
  return best ?? point;
}

/** Tinted area behind the screens of a group. */
export function groupArea(positions: Point[], size: Size): Rect {
  const { top, side, bottom } = GROUP_PADDING;
  const left = Math.min(...positions.map(({ x }) => x)) - side;
  const above = Math.min(...positions.map(({ y }) => y)) - top;
  return {
    x: left,
    y: above,
    width: Math.max(...positions.map(({ x }) => x)) + size.width + side - left,
    height: Math.max(...positions.map(({ y }) => y)) + size.height + bottom - above,
  };
}

/** The smallest box around all boxes, with a margin. */
export function surround(boxes: Rect[], margin = 0): Rect {
  if (boxes.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  const left = Math.min(...boxes.map((box) => box.x)) - margin;
  const top = Math.min(...boxes.map((box) => box.y)) - margin;
  return {
    x: left,
    y: top,
    width: Math.max(...boxes.map((box) => box.x + box.width)) + margin - left,
    height: Math.max(...boxes.map((box) => box.y + box.height)) + margin - top,
  };
}
