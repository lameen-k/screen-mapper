import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { Change } from "@/api/types";
import { useStoredState } from "@/lib/use-stored-state";
import { agentChangesSince, describeChange, lastAgentChange } from "@/logic/history";

/** Changes this close together are announced once. */
const BURST_MS = 1200;

interface Input {
  projectId: string;
  changes: Change[] | undefined;
  historyOpen: boolean;
  onShow: (changeId: string) => void;
}

/** Says when an agent changed the open map. Returns whether there is something the person has not looked at yet. */
export function useAgentNews({ projectId, changes, historyOpen, onShow }: Input): boolean {
  const last = changes && lastAgentChange(changes);
  const [seen, setSeen] = useStoredState<Record<string, string>>("screen-mapper:seen-changes", {});
  const seenHere = seen[projectId];

  // Opening the history counts as looking. So does the first visit, when everything is new anyway.
  useEffect(() => {
    if (last !== undefined && seenHere !== last && (historyOpen || seenHere === undefined)) setSeen({ [projectId]: last });
  }, [last, seenHere, historyOpen, projectId, setSeen]);

  /** Everything up to here was there when the map was opened, or has been announced. */
  const announced = useRef<string>(undefined);
  /** Where the toast on screen starts, so that it can grow with each burst. */
  const start = useRef<string>(undefined);
  useEffect(() => {
    if (!changes || last === undefined) return;
    announced.current ??= last;
    if (last <= announced.current) return;
    const timer = setTimeout(() => {
      start.current ??= announced.current;
      announced.current = last;
      const news = agentChangesSince(changes, start.current!);
      const close = () => {
        start.current = undefined;
      };
      if (historyOpen || news.length === 0) return close();
      toast(news.length === 1 ? describeChange(news[0]) : `Agent made ${news.length} changes`, {
        id: "agent-news",
        duration: 8000,
        action: { label: "Show changes", onClick: () => onShow(news[0].id) },
        onAutoClose: close,
        onDismiss: close,
      });
    }, BURST_MS);
    return () => clearTimeout(timer);
  }, [changes, last, historyOpen, onShow]);

  return last !== undefined && seenHere !== undefined && last > seenHere;
}
