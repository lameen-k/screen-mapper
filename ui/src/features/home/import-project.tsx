import { FolderInput } from "lucide-react";
import { useRef } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { appOnly } from "@/demo/app-only";
import { navigate } from "@/lib/router";
import { workspaceHref } from "@/lib/workspace-url";

/** Adds a project from a file that "Export project" made, and opens it. */
export function ImportProjectButton() {
  const input = useRef<HTMLInputElement>(null);
  const load = useChange(api.importProject);
  const open = (file: File | undefined) => {
    if (file) load.mutate(file, { onSuccess: ({ slug }) => navigate(workspaceHref({ project: slug, view: "flow" })) });
  };
  return (
    <>
      <Button variant="outline" size="sm" disabled={load.isPending} onClick={() => input.current?.click()} {...appOnly}>
        <FolderInput /> {load.isPending ? "Importing…" : "Import project"}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".screenmapper"
        aria-label="Project file"
        hidden
        onChange={(event) => {
          open(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </>
  );
}
