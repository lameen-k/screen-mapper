import { useEffect } from "react";
import { defaultDisplay, isDrawn } from "@/logic/view";
import type { Workspace } from "./workspace-context";

/** Escape clears the route, then the selection, then the shown change. Arrow keys follow connections of the selected screen. */
export function useShortcuts(workspace: Workspace, enabled: boolean) {
  const { selected, select, route, setRoute, shownChange, showChange, flow, view } = workspace;
  const { connections } = flow;
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isBusy(event.target)) return;
      if (event.key === "Escape") {
        if (route) setRoute(null);
        else if (selected) select(null);
        else if (shownChange) showChange(null);
        return;
      }
      if (!selected || view === "compare") return;
      const forward = event.key === "ArrowRight";
      if (!forward && event.key !== "ArrowLeft") return;
      const next = connections
        .filter((connection) => isDrawn(connection, defaultDisplay))
        .map(({ fromId, toId }) => (forward ? [fromId, toId] : [toId, fromId]))
        .find(([here, there]) => here === selected.id && there !== here);
      if (!next) return;
      event.preventDefault();
      select(next[1]);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, selected, select, route, setRoute, shownChange, showChange, connections, view]);
}

/** Typing, or using a menu, dialog or tab list that has its own keys. */
export function isBusy(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.closest("input, textarea, select, [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=tablist]") !== null
  );
}
