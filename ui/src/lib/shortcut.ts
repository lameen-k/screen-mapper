const isMac = navigator.userAgent.includes("Mac");

/** A keyboard shortcut as people on this system write it: "⇧⌘Z" or "Ctrl Shift Z". */
export function shortcut(key: string, { shift = false } = {}): string {
  return isMac ? `${shift ? "⇧" : ""}⌘${key}` : `Ctrl ${shift ? "Shift " : ""}${key}`;
}
