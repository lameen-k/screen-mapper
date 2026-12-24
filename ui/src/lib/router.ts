import { useSyncExternalStore } from "react";

/** Where the person is. Everything needed to share a link or go back is in the URL. */
export interface Location {
  path: string;
  params: URLSearchParams;
}

const changed = "screen-mapper:navigate";
let current: Location & { href: string } = read();

function read() {
  const { pathname, search } = window.location;
  return { path: pathname, params: new URLSearchParams(search), href: pathname + search };
}

function snapshot(): Location {
  if (current.href !== window.location.pathname + window.location.search) current = read();
  return current;
}

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(changed, listener);
  };
}

export function useLocation(): Location {
  return useSyncExternalStore(subscribe, snapshot);
}

export function navigate(href: string, { replace = false } = {}) {
  if (href === window.location.pathname + window.location.search) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
  window.dispatchEvent(new Event(changed));
}
