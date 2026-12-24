import type { Group, Screen } from "@/api/types";
import { groupBy } from "@/lib/group-by";
import { UNGROUPED } from "./view";

export interface TreeNode {
  screen: Screen;
  children: TreeNode[];
}

/** Site map from `parentId`. Screens whose parent is absent, or part of a loop, become roots. */
export function buildTree(screens: Screen[]): TreeNode[] {
  const byId = new Map(screens.map((screen) => [screen.id, screen]));
  const children = groupBy(screens, (screen) => parentOf(screen, byId));
  const grow = (screen: Screen): TreeNode => ({ screen, children: (children.get(screen.id) ?? []).map(grow) });
  return (children.get(undefined) ?? []).map(grow).sort(compareRoots);
}

function parentOf(screen: Screen, byId: Map<string, Screen>): string | undefined {
  if (!screen.parentId || !byId.has(screen.parentId)) return undefined;
  const seen = new Set<string>();
  for (let next: Screen | undefined = screen; next?.parentId; next = byId.get(next.parentId)) {
    if (seen.has(next.id)) return seen.has(screen.id) && next.id === screen.id ? undefined : screen.parentId;
    seen.add(next.id);
  }
  return screen.parentId;
}

/** Entry screens first, then tabs, then the rest. */
function compareRoots(a: TreeNode, b: TreeNode): number {
  const rank = ({ screen }: TreeNode) => (screen.isEntry ? 0 : screen.kind === "tab" ? 1 : 2);
  return rank(a) - rank(b);
}

export function countTree(node: TreeNode): number {
  return node.children.reduce((total, child) => total + countTree(child), 1);
}

export interface GroupSection {
  /** Null for screens without a group. */
  group: Group | null;
  id: string;
  screens: Screen[];
}

/** Groups in their order, each with its screens. Ungrouped screens come last. Empty groups are kept. */
export function sectionByGroup(groups: Group[], screens: Screen[]): GroupSection[] {
  const known = new Set(groups.map((group) => group.id));
  const byGroup = groupBy(screens, ({ groupId }) => (groupId && known.has(groupId) ? groupId : UNGROUPED));
  const sections: GroupSection[] = [...groups]
    .sort((a, b) => a.position - b.position)
    .map((group) => ({ group, id: group.id, screens: byGroup.get(group.id) ?? [] }));
  const rest = byGroup.get(UNGROUPED);
  if (rest) sections.push({ group: null, id: UNGROUPED, screens: rest });
  return sections;
}
