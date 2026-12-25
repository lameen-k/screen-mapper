import type { ConnectionKind, ProjectMap, ScreenKind, Target } from "@/api/types";
import { curvedPath, type EdgePath, routedPath, routeStillFits } from "@/logic/edge-path";
import { type AutoLayout, frameSize, layoutInput, type LayoutInput, type Rect, type Size, surround, TITLE_HEIGHT } from "@/logic/layout";
import { indexShots } from "@/logic/shots";
import { type GroupSection, sectionByGroup } from "@/logic/tree";
import { type DisplayOptions, usableConnections, visibleScreens } from "@/logic/view";
import { buildEdges, buildNodes } from "../flow/build-graph";

/** The whole flow of one target as plain shapes, ready to be drawn anywhere. */
export interface Scene {
  bounds: Rect;
  frame: Size & { radius: number };
  groups: (Rect & { name: string; color: string })[];
  screens: SceneScreen[];
  arrows: SceneArrow[];
}
export interface SceneScreen {
  id: string;
  /** Corner of the screenshot. The title is above it. */
  x: number;
  y: number;
  title: string;
  kind: ScreenKind;
  isEntry: boolean;
  shot: { id: string; hash: string } | null;
}
export interface SceneArrow {
  id: string;
  from: string;
  to: string;
  kind: ConnectionKind;
  trigger: string;
  crossesGroups: boolean;
  /** Beside the main direction. Only shown for the selected screen. */
  extra: boolean;
  path: EdgePath;
}

const MARGIN = 60;

/** What is shared: the app as it is now, without what a sync flagged as removed or the target does not have. */
export function sharedPart(map: ProjectMap, target: Target) {
  const active = {
    ...map,
    screens: map.screens.filter((screen) => screen.lifecycle === "active"),
    connections: map.connections.filter((connection) => connection.lifecycle === "active"),
  };
  const screens = visibleScreens(active, target.id, false);
  const connections = usableConnections(active, target.id).filter(({ fromId, toId }) => fromId !== toId);
  const sections = sectionByGroup(map.groups, screens);
  return { screens, connections, sections };
}
export type SharedPart = ReturnType<typeof sharedPart>;

export function sceneLayoutInput({ sections, connections }: { sections: GroupSection[] } & Pick<SharedPart, "connections">, target: Target): LayoutInput {
  return layoutInput(sections, connections, frameSize(target));
}

export function buildScene(map: ProjectMap, target: Target, part: SharedPart, layout: AutoLayout, display: DisplayOptions): Scene {
  const frame = frameSize(target);
  const nodes = buildNodes({ sections: part.sections, layout, frame, target, shots: indexShots(map.shots, map.screens), details: new Map() });
  const edges = buildEdges({ ...part, layout, display, pointedOut: [] });

  const scene: Scene = { bounds: { x: 0, y: 0, width: 0, height: 0 }, frame: { ...frame, radius: 0 }, groups: [], screens: [], arrows: [] };
  const corners = new Map(nodes.map((node) => [node.id, node.position]));
  for (const { id, type, position, width = 0, height = 0, data } of nodes) {
    if (type === "area") {
      scene.groups.push({ ...position, width, height, name: data.name, color: data.color });
      continue;
    }
    const { title, kind, isEntry, shotId, shotHash } = data;
    scene.frame.radius = data.radius;
    scene.screens.push({ id, x: position.x, y: position.y + TITLE_HEIGHT, title, kind, isEntry, shot: shotId ? { id: shotId, hash: shotHash } : null });
  }
  for (const edge of edges) {
    if (edge.type !== "connection" || !edge.data) continue;
    const { route, trigger, kind, crossesGroups, extra } = edge.data;
    const from = corners.get(edge.source)!;
    const to = corners.get(edge.target)!;
    const box = (corner: { x: number; y: number }): Rect => ({ x: corner.x, y: corner.y + TITLE_HEIGHT, ...frame });
    const path = routeStillFits(route, from, to) ? routedPath(route.points) : curvedPath(box(from), box(to));
    scene.arrows.push({ id: edge.id, from: edge.source, to: edge.target, kind, trigger, crossesGroups, extra, path });
  }
  scene.bounds = surround(scene.groups, MARGIN);
  return scene;
}
