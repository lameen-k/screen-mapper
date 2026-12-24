import { useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { Project } from "@/api/types";
import { Input } from "@/components/ui/input";
import { navigate } from "@/lib/router";
import { workspaceHref } from "@/lib/workspace-url";
import { Field, FormDialog } from "../shared/form-dialog";

/** Creates a project, or edits the name and description of the one given. */
export function ProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const save = useChange(() => {
    const input = { name: name.trim(), description: description.trim() };
    return project ? api.updateProject(project.id, input) : api.createProject(input);
  });
  const submit = async () => {
    const saved = await save.mutateAsync(undefined);
    if (!project) navigate(workspaceHref({ project: saved.slug, view: "flow" }));
  };
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={project ? "Rename project" : "New project"}
      submit={project ? "Save" : "Create project"}
      disabled={!name.trim() || save.isPending}
      onSubmit={submit}
    >
      <Field label="Name">
        {(id) => <Input id={id} autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="My app" />}
      </Field>
      <Field label="Description">
        {(id) => <Input id={id} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional" />}
      </Field>
    </FormDialog>
  );
}
