import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";

const storageKey = "screen-mapper:theme";
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

function read(): Theme {
  const stored = localStorage.getItem(storageKey);
  return stored === "light" || stored === "dark" ? stored : "system";
}

function apply() {
  const theme = read();
  document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && systemDark.matches));
  for (const listener of listeners) listener();
}

/** Sets the colours before the first render, and follows changes of the system and other windows. */
export function startTheme() {
  apply();
  systemDark.addEventListener("change", apply);
  window.addEventListener("storage", apply);
}

export function setTheme(theme: Theme) {
  localStorage.setItem(storageKey, theme);
  apply();
}

export function useTheme(): Theme {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, read);
}
