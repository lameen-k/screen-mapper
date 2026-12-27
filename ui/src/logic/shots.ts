import type { Screen, ScreenState, Shot } from "@/api/types";
import { isDemo } from "@/demo/is-demo";
import { demoShotUrl } from "@/demo/server";

export const DEFAULT_STATE = "default";

/** Finds screenshots without scanning the whole list for every screen. */
export interface ShotIndex {
  get(screenId: string, targetId: string, state?: string): Shot | undefined;
  /** All states of a screen on a target, in the order people meet them. */
  states(screenId: string, targetId: string): Shot[];
}

export function indexShots(shots: Shot[], screens: Screen[]): ShotIndex {
  const listed = new Map(screens.map((screen) => [screen.id, screen.states.map((state) => state.key)]));
  const byPlace = new Map<string, Shot[]>();
  for (const shot of shots) {
    const place = `${shot.screenId}:${shot.targetId}`;
    const list = byPlace.get(place);
    if (list) list.push(shot);
    else byPlace.set(place, [shot]);
  }
  for (const list of byPlace.values()) {
    const compare = compareStates(listed.get(list[0].screenId) ?? []);
    list.sort((a, b) => compare(a.state, b.state));
  }
  const states = (screenId: string, targetId: string) => byPlace.get(`${screenId}:${targetId}`) ?? [];
  return {
    states,
    get: (screenId, targetId, state = DEFAULT_STATE) =>
      states(screenId, targetId).find((shot) => shot.state === state),
  };
}

/** `default` first, then as the agent listed them, then the rest by name. */
function compareStates(listed: string[]) {
  const rank = (key: string) => {
    if (key === DEFAULT_STATE) return -1;
    const index = listed.indexOf(key);
    return index < 0 ? listed.length : index;
  };
  return (a: string, b: string) => rank(a) - rank(b) || a.localeCompare(b);
}

/** The states of a screen in order: `default`, those the agent listed and those in `others`, each with a title. */
export function listStates(screen: Screen, others: string[]): ScreenState[] {
  const listed = new Map(screen.states.map((state) => [state.key, state]));
  return [...new Set([DEFAULT_STATE, ...listed.keys(), ...others])].sort(compareStates([...listed.keys()])).map((key) => {
    const state = listed.get(key);
    return { key, title: state?.title || titleFromKey(key), trigger: state?.trigger ?? "" };
  });
}

function titleFromKey(key: string): string {
  const words = key.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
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
  if (isDemo) return demoShotUrl(shot.id, size);
  return `/api/shots/${shot.id}/image?size=${size}&v=${shot.hash}`;
}
