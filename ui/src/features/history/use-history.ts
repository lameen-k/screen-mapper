import { useEffect, useEffectEvent, useMemo } from "react";
import { useChanges, useTravel } from "@/api/queries";
import { isDemo } from "@/demo/is-demo";
import { undoState } from "@/logic/history";
import { useWorkspace } from "../workspace/workspace-context";

/** The project's history, and ways to move through it. */
export function useHistory() {
  const { project } = useWorkspace();
  const { data: changes } = useChanges(project);
  const { mutate: travel } = useTravel(project);
  const state = useMemo(() => undoState(changes ?? []), [changes]);
  return { changes, travel, ...state };
}

/** Cmd or Ctrl with Z, and with Shift to redo. In a text field the browser's own undo applies. */
export function useUndoShortcuts() {
  const { travel, canUndo, canRedo } = useHistory();
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "z" || !(event.metaKey || event.ctrlKey) || event.altKey || ownsUndo(event.target)) return;
    event.preventDefault();
    if (event.shiftKey ? canRedo : canUndo) travel({ direction: event.shiftKey ? "redo" : "undo" });
  });
  useEffect(() => {
    if (isDemo) return;
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}

/** Text fields undo typing. Behind an open dialog nothing should change. */
function ownsUndo(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest("input, textarea, [role=dialog], [role=alertdialog]") !== null;
}
