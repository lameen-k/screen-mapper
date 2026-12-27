import { ArrowLeft, Play, RotateCcw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { api } from "@/api/client";
import { useChange, useRemove } from "@/api/queries";
import type { Screen, ScreenInput } from "@/api/types";
import { Button } from "@/components/ui/button";
import { AppOnly, EditableInApp } from "@/demo/app-only";
import { isDemo } from "@/demo/is-demo";
import { groupColor } from "@/lib/colors";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { DraftInput } from "../shared/draft-field";
import { IconButton } from "../shared/icon-button";
import { useWorkspace } from "../workspace/workspace-context";
import { ConnectionsSection } from "./connections-section";
import { DetailsSection } from "./details-section";
import { ShownChangeNote } from "../history/shown-change-note";
import { ScreenshotSection } from "./screenshot-section";

/** Everything about the selected screen. */
export function Inspector({ screen }: { screen: Screen }) {
  const { map, project, select, play, historyOpen } = useWorkspace();
  const [deleting, setDeleting] = useState(false);
  const update = useChange((input: ScreenInput) => api.updateScreen(screen.id, input));
  const remove = useRemove(project, api.deleteScreen);
  const group = map.groups.find((item) => item.id === screen.groupId);
  const removed = screen.lifecycle === "removed";

  return (
    <aside aria-label={`Details of ${screen.title}`} className="flex w-[340px] shrink-0 flex-col border-l bg-background">
      {historyOpen && (
        <Button size="sm" variant="ghost" className="m-1 mb-0 self-start text-muted-foreground" onClick={() => select(null)}>
          <ArrowLeft /> Back to history
        </Button>
      )}
      <header className="flex items-start gap-1 border-b py-2.5 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <DraftInput
            aria-label="Title"
            required
            readOnly={isDemo}
            value={screen.title}
            onSave={(title) => update.mutate({ title })}
            className="-ml-2 h-7 border-transparent bg-transparent px-2 text-sm font-semibold shadow-none hover:border-input md:text-sm dark:bg-transparent"
          />
          <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <i className="size-2 shrink-0 rounded-[3px]" style={{ background: groupColor(group?.color) }} />
            {group?.name ?? "No group"} · <span className="truncate font-mono text-[11px]">{screen.key}</span>
          </p>
        </div>
        <IconButton label="Play from here" onClick={() => play(screen.id)}>
          <Play />
        </IconButton>
        <IconButton label="Close" hint="Esc" onClick={() => select(null)}>
          <X />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 divide-y overflow-y-auto">
        {removed && (
          <div className="bg-destructive/8 p-4">
            <p className="font-medium">No longer in the app</p>
            <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
              The last sync did not list this screen. Restore it if that was a mistake.
            </p>
            <AppOnly>
              <div className="flex gap-2">
                <Button size="xs" variant="outline" onClick={() => update.mutate({ lifecycle: "active" })}>
                  <RotateCcw /> Restore
                </Button>
                <Button size="xs" variant="destructive" onClick={() => setDeleting(true)}>
                  <Trash2 /> Delete
                </Button>
              </div>
            </AppOnly>
          </div>
        )}
        <ShownChangeNote screen={screen} />
        <ScreenshotSection screen={screen} />
        <ConnectionsSection screen={screen} />
        <EditableInApp>
          <DetailsSection screen={screen} onSave={(input) => update.mutate(input)} />
        </EditableInApp>
        {!removed && (
          <AppOnly>
            <div className="p-4">
              <Button size="sm" variant="ghost" className="-ml-2.5 text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
                <Trash2 /> Delete screen
              </Button>
            </div>
          </AppOnly>
        )}
      </div>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete "${screen.title}"?`}
        action="Delete screen"
        onConfirm={() => {
          select(null);
          remove.mutate(screen.id);
        }}
      >
        Its screenshots and connections are deleted too. {!removed && "Agents will not add it back when they sync. "}
        You can undo this.
      </ConfirmDialog>
    </aside>
  );
}
