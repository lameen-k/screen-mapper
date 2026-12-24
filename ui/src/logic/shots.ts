import type { Screen, Shot } from "@/api/types";

export const DEFAULT_STATE = "default";

/** Finds screenshots without scanning the whole list for every screen. */
export interface ShotIndex {
  get(screenId: string, targetId: string, state?: string): Shot | undefined;
  /** All states of a screen on a target, `default` first. */
  states(screenId: string, targetId: string): Shot[];
}

export function indexShots(shots: Shot[]): ShotIndex {
  const byPlace = new Map<string, Shot[]>();
  for (const shot of shots) {
    const place = `${shot.screenId}:${shot.targetId}`;
    const list = byPlace.get(place);
    if (list) list.push(shot);
    else byPlace.set(place, [shot]);
  }
  for (const list of byPlace.values()) list.sort(compareStates);
  const states = (screenId: string, targetId: string) => byPlace.get(`${screenId}:${targetId}`) ?? [];
  return {
    states,
    get: (screenId, targetId, state = DEFAULT_STATE) =>
      states(screenId, targetId).find((shot) => shot.state === state),
  };
}

function compareStates(a: Shot, b: Shot): number {
  if (a.state === DEFAULT_STATE) return -1;
  if (b.state === DEFAULT_STATE) return 1;
  return a.state.localeCompare(b.state);
}

export type ScreenFlag = "missing" | "outdated" | "removed";

/** What needs attention on a screen, on one target. */
export function screenFlags(screen: Screen, targetId: string, shots: ShotIndex): ScreenFlag[] {
  const flags: ScreenFlag[] = [];
  if (screen.lifecycle === "removed") flags.push("removed");
  const states = shots.states(screen.id, targetId);
  if (!states.some((shot) => shot.state === DEFAULT_STATE)) flags.push("missing");
  if (states.some((shot) => shot.stale)) flags.push("outdated");
  return flags;
}

export function countFlags(screens: Screen[], targetId: string, shots: ShotIndex): Record<ScreenFlag, number> {
  const counts = { missing: 0, outdated: 0, removed: 0 };
  for (const screen of screens) {
    for (const flag of screenFlags(screen, targetId, shots)) counts[flag] += 1;
  }
  return counts;
}

export function shotUrl(shot: Pick<Shot, "id" | "hash">, size: "full" | "thumb"): string {
  return `/api/shots/${shot.id}/image?size=${size}&v=${shot.hash}`;
}
