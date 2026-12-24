import { useCallback, useMemo, useState } from "react";
import type { Change, Connection, Screen } from "@/api/types";
import { useStoredState } from "@/lib/use-stored-state";
import { defaultMode, detailOwners, type Flow, type FlowMode, simplify } from "@/logic/simplify";

interface Input {
  project: string;
  screens: Screen[];
  connections: Connection[];
  /** What is pointed out has to be on the canvas, even when it is a detail. */
  selectedId: string | undefined;
  route: Connection[] | null;
  shownChange: Change | null;
}

/** The simplified or full flow, and which details are open. The mode is remembered per project. */
export function useFlow({ project, screens, connections, selectedId, route, shownChange }: Input) {
  const [stored, store] = useStoredState<{ mode: FlowMode | null }>(`screen-mapper:flow:${project}`, { mode: null });
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const owners = useMemo(() => detailOwners(screens, connections), [screens, connections]);
  const mode = stored.mode ?? defaultMode(screens);

  const pointedOut = [
    selectedId,
    ...(route ?? []).flatMap((step) => [step.fromId, step.toId]),
    ...(shownChange?.entries ?? []).flatMap((entry) => entry.screenIds),
  ].flatMap((id) => (id && owners.get(id)) || []);
  // Joined, so that the same screens in a new list do not count as a change.
  const openIds = [...new Set([...opened, ...pointedOut])].sort().join();
  const flow = useMemo(
    (): Flow =>
      mode === "simple" ? simplify(screens, connections, new Set(openIds.split(","))) : { screens, connections, details: new Map() },
    [mode, screens, connections, openIds],
  );

  const openDetails = useCallback((id: string, open: boolean) => {
    setOpened((previous) => {
      if (previous.has(id) === open) return previous;
      const next = new Set(previous);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  /** Opens the screen a detail is tucked into. It stays open, so that the map does not jump back later. */
  const reveal = useCallback(
    (screenId: string) => {
      const owner = owners.get(screenId);
      if (owner) openDetails(owner, true);
    },
    [owners, openDetails],
  );
  const setMode = useCallback((next: FlowMode) => store({ mode: next }), [store]);

  return { flow, mode, setMode, openDetails, reveal };
}
