import type { ConnectionKind, FormFactor, Platform, ScreenKind, ScreenLevel } from "@/api/types";
import type { ScreenFlag } from "@/logic/shots";

export const screenKinds: Record<ScreenKind, string> = {
  screen: "Screen",
  tab: "Tab",
  modal: "Modal",
  sheet: "Sheet",
  external: "External",
};

export const screenLevels: Record<ScreenLevel, string> = {
  auto: "Decide automatically",
  main: "Always show",
  detail: "Tuck into its parent",
};

export const connectionKinds: Record<ConnectionKind, string> = {
  push: "Push",
  modal: "Modal",
  tab: "Tab switch",
  replace: "Replace",
  back: "Back",
  deep_link: "Deep link",
  external: "External",
};

export const platforms: Record<Platform, string> = { ios: "iOS", android: "Android", web: "Web", other: "Other" };

export const formFactors: Record<FormFactor, string> = {
  phone: "Phone",
  foldable: "Foldable",
  tablet: "Tablet",
  desktop: "Desktop",
  watch: "Watch",
  other: "Other",
};

export const flagLabels: Record<ScreenFlag, string> = {
  missing: "No screenshot",
  outdated: "Outdated",
  removed: "Removed",
};

/** Field names, as in `lockedFields` and the history, in plain words. */
export function fieldLabel(field: string): string {
  const names: Record<string, string> = {
    groupId: "group",
    parentId: "parent",
    isEntry: "entry screen",
    hiddenTargetIds: "hidden on",
    sourceFiles: "source files",
    sourceHash: "source code",
    x: "position",
    y: "position",
    simpleX: "position",
    simpleY: "position",
    level: "simplified flow",
    position: "order",
    fromId: "start",
    toId: "destination",
    hotspots: "where to tap",
    targetIds: "targets",
    formFactor: "device",
    hash: "image",
    capturedAt: "time taken",
  };
  return names[field] ?? field;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000], ["month", 2_592_000], ["day", 86_400], ["hour", 3600], ["minute", 60],
  ];
  const unit = units.find(([, size]) => Math.abs(seconds) >= size);
  return unit ? format.format(Math.round(seconds / unit[1]), unit[0]) : "just now";
}
