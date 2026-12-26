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
  if (replace) window.history.replaceState(window.history.state, "", href);
  else window.history.pushState({ inApp: true }, "", href);
  window.dispatchEvent(new Event(changed));
}

/** To the page before this one, or to the first page for someone who came straight here. */
export function goBack() {
  const state = window.history.state as { inApp?: boolean } | null;
  if (state?.inApp) window.history.back();
  else navigate("/");
}
