import { useSyncExternalStore } from "react";
import { isDemo } from "@/demo/is-demo";

/** Where the person is. Everything needed to share a link or go back is in the URL. */
export interface Location {
  path: string;
  params: URLSearchParams;
}

const changed = "screen-mapper:navigate";
let current: Location & { href: string } = read();

/** The demo is one file on a plain web host, so there the place comes after a `#`. It opens with the map. */
function here(): string {
  const { pathname, search, hash } = window.location;
  return isDemo ? hash.slice(1) || "/p/trailhead/flow" : pathname + search;
}

function read() {
  const href = here();
  const [path, search] = href.split("?");
  return { path, params: new URLSearchParams(search), href };
}

function snapshot(): Location {
  if (current.href !== here()) current = read();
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

/** What to put in a link to a place in the app. */
export const linkTo = (href: string) => (isDemo ? `#${href}` : href);

export function navigate(href: string, { replace = false } = {}) {
  if (href === here()) return;
  const url = linkTo(href);
  if (replace) window.history.replaceState(window.history.state, "", url);
  else window.history.pushState({ inApp: true }, "", url);
  window.dispatchEvent(new Event(changed));
}

/** To the page before this one, or to the first page for someone who came straight here. */
export function goBack() {
  const state = window.history.state as { inApp?: boolean } | null;
  if (state?.inApp) window.history.back();
  else navigate("/");
}
