import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { Connection, ConnectionInput } from "@/api/types";
import { Button } from "@/components/ui/button";
import { connectionKinds } from "@/lib/labels";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { DraftInput } from "../shared/draft-field";
import { Field } from "../shared/form-dialog";
import { OptionSelect } from "../shared/option-select";
import { useWorkspace } from "../workspace/workspace-context";
import { TargetChecks } from "./target-checks";

/** Changes are saved as they are made. While it is open, the tappable area can be drawn on the screenshot. */
export function ConnectionEditor({ connection, title }: { connection: Connection; title: string }) {
  const { map, target, selected, setEditing } = useWorkspace();
  const [deleting, setDeleting] = useState(false);
  const { mutate: update } = useChange((input: ConnectionInput) => api.updateConnection(connection.id, input));
  const remove = useChange(() => api.deleteConnection(connection.id));
  const outgoing = connection.fromId === selected?.id;
  const removed = connection.lifecycle === "removed";
  const allTargets = map.targets.map((target) => target.id);

  return (
    <li className="my-1.5 grid gap-3 rounded-lg border bg-card p-3">
      <p className="truncate font-medium">
        {outgoing ? "To" : "From"} {title}
      </p>
      <Field label="Trigger">
        {(id) => (
          <DraftInput id={id} value={connection.trigger} placeholder="Tap Sign in" autoFocus={!connection.trigger} onSave={(trigger) => update({ trigger })} className="h-8" />
        )}
      </Field>
      <Field label="Kind">
        {(id) => <OptionSelect id={id} value={connection.kind} options={connectionKinds} onChange={(kind) => update({ kind })} />}
      </Field>
      {map.targets.length > 1 && (
        <TargetChecks
          label="Exists on"
          checked={connection.targetIds.length === 0 ? allTargets : connection.targetIds}
          onChange={(ids) => ids.length > 0 && update({ targetIds: ids.length === allTargets.length ? [] : ids })}
        />
      )}
      {outgoing && (
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          {connection.hotspots[target.id]
            ? `Drag on the screenshot to redraw the tappable area on ${target.name}.`
            : `Drag on the screenshot to mark where to tap on ${target.name}.`}
          {connection.hotspots[target.id] && (
            <Button variant="ghost" size="xs" onClick={() => update({ hotspots: { [target.id]: null } })}>
              Clear
            </Button>
          )}
        </div>
      )}
      <div className="flex items-center gap-1">
        <Button size="xs" onClick={() => setEditing(null)}>
          Done
        </Button>
        {removed && (
          <Button variant="outline" size="xs" onClick={() => update({ lifecycle: "active" })}>
            <RotateCcw /> Restore
          </Button>
        )}
        <Button variant="ghost" size="xs" className="ml-auto text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
          <Trash2 /> Delete
        </Button>
      </div>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this connection?"
        action="Delete connection"
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => setEditing(null) })}
      >
        {removed ? "This cannot be undone." : "This cannot be undone. Agents will not add it back when they sync."}
      </ConfirmDialog>
    </li>
  );
}
