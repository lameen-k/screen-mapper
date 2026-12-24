import { useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { ScreenKind } from "@/api/types";
import { Input } from "@/components/ui/input";
import { screenKinds } from "@/lib/labels";
import { navigate } from "@/lib/router";
import { workspaceHref } from "@/lib/workspace-url";
import { Field, FormDialog } from "../shared/form-dialog";
import { OptionSelect } from "../shared/option-select";
import { useWorkspace } from "./workspace-context";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId?: string;
}

export function AddScreenDialog(props: Props) {
  return props.open ? <AddScreenForm {...props} /> : null;
}

function AddScreenForm({ open, onOpenChange, groupId = "" }: Props) {
  const { map, project, view, target } = useWorkspace();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ScreenKind>("screen");
  const [group, setGroup] = useState(groupId || "none");
  const create = useChange(() =>
    api.createScreen(project, { title: title.trim(), kind, groupId: group === "none" ? undefined : group }),
  );
  const submit = async () => {
    const screen = await create.mutateAsync(undefined);
    navigate(workspaceHref({ project, view, target: target.key, screen: screen.key }));
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a screen"
      submit="Add screen"
      disabled={!title.trim() || create.isPending}
      onSubmit={submit}
    >
      <Field label="Title">
        {(id) => <Input id={id} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Sign in" />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Group">
          {(id) => (
            <OptionSelect
              id={id}
              value={group}
              onChange={setGroup}
              options={{ none: "No group", ...Object.fromEntries(map.groups.map((item) => [item.id, item.name])) }}
            />
          )}
        </Field>
        <Field label="Kind">{(id) => <OptionSelect id={id} value={kind} onChange={setKind} options={screenKinds} />}</Field>
      </div>
    </FormDialog>
  );
}
