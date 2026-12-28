import { History, Redo2, Undo2 } from "lucide-react";
import { appOnly } from "@/demo/app-only";
import { shortcut } from "@/lib/shortcut";
import { IconButton } from "../shared/icon-button";
import { useWorkspace } from "../workspace/workspace-context";
import { useAgentNews } from "./use-agent-news";
import { useHistory, useUndoShortcuts } from "./use-history";

export function HistoryButtons() {
  const { map, historyVisible, setHistoryOpen, showChange } = useWorkspace();
  const { changes, travel, canUndo, canRedo } = useHistory();
  const unseen = useAgentNews({ projectId: map.project.id, changes, historyOpen: historyVisible, onShow: showChange });
  useUndoShortcuts();
  return (
    <>
      <IconButton label="Undo" hint={shortcut("Z")} disabled={!canUndo} onClick={() => travel({ direction: "undo" })} {...appOnly}>
        <Undo2 />
      </IconButton>
      <IconButton label="Redo" hint={shortcut("Z", { shift: true })} disabled={!canRedo} onClick={() => travel({ direction: "redo" })} {...appOnly}>
        <Redo2 />
      </IconButton>
      <IconButton
        label={unseen ? "History, with new changes by an agent" : "History"}
        aria-pressed={historyVisible}
        className="relative aria-pressed:bg-accent"
        onClick={() => setHistoryOpen(!historyVisible)}
      >
        <History />
        {unseen && <i className="absolute top-1 right-1 size-2 rounded-full border border-background bg-primary" />}
      </IconButton>
    </>
  );
}
