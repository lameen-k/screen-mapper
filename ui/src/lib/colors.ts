export const groupColors = [
  "slate", "blue", "violet", "pink", "red", "orange", "amber", "green", "teal", "cyan",
] as const;

/** CSS colour for a group. Unknown names fall back to slate. */
export function groupColor(name: string | undefined): string {
  return `var(--group-${groupColors.find((color) => color === name) ?? "slate"})`;
}
