import { useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { Group } from "@/api/types";
import { Input } from "@/components/ui/input";
import { groupColor, groupColors } from "@/lib/colors";
import { Field, FormDialog } from "../shared/form-dialog";
import { useWorkspace } from "./workspace-context";

/** Adds a group, or edits the one given. */
export function GroupDialog({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const { map, project } = useWorkspace();
  const [name, setName] = useState(group?.name ?? "");
  const [color, setColor] = useState<string>(group?.color ?? groupColors[map.groups.length % groupColors.length]);
  const save = useChange(() => {
    const input = { name: name.trim(), color };
    return group ? api.updateGroup(group.id, input) : api.createGroup(project, input);
  });
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={group ? "Edit group" : "Add a group"}
      submit={group ? "Save" : "Add group"}
      disabled={!name.trim() || save.isPending}
      onSubmit={() => save.mutateAsync(undefined)}
    >
      <Field label="Name">
        {(id) => <Input id={id} autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Onboarding" />}
      </Field>
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted-foreground">Colour</legend>
        <div className="flex gap-2">
          {groupColors.map((option) => (
            <label key={option} className="relative rounded-full has-focus-visible:ring-2 has-focus-visible:ring-ring">
              <input type="radio" name="color" value={option} checked={option === color} onChange={() => setColor(option)} className="peer sr-only" />
              <span
                title={option}
                className="block size-6 rounded-full border-3 border-background ring-foreground/70 peer-checked:ring-2"
                style={{ background: groupColor(option) }}
              />
              <span className="sr-only">{option}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </FormDialog>
  );
}
