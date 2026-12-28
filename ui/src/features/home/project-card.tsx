import { ImageOff, MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { ProjectSummary } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { appOnly } from "@/demo/app-only";
import { timeAgo } from "@/lib/labels";
import { exportProject } from "@/lib/export-project";
import { linkTo, navigate } from "@/lib/router";
import { workspaceHref } from "@/lib/workspace-url";
import { shotUrl } from "@/logic/shots";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { ProjectDialog } from "./project-dialog";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const remove = useChange(() => api.deleteProject(project.id));
  const href = workspaceHref({ project: project.slug, view: "flow" });
  return (
    <article className="group relative overflow-hidden rounded-xl border bg-card transition-colors focus-within:border-ring hover:border-input">
      <a
        href={linkTo(href)}
        className="block outline-none"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          navigate(href);
        }}
      >
        <div className="flex h-44 justify-center gap-3 overflow-hidden border-b bg-canvas px-5 pt-6">
          {project.coverShotIds.map((id) => (
            <img
              key={id}
              // Covers come without a hash, so the time of the last change keeps them fresh.
              src={shotUrl({ id, hash: encodeURIComponent(project.updatedAt) }, "thumb")}
              alt=""
              loading="lazy"
              className="w-full max-w-20 min-w-0 self-start rounded-md ring-1 ring-foreground/12"
            />
          ))}
          {project.coverShotIds.length === 0 && <ImageOff className="mb-6 size-6 self-center text-muted-foreground" strokeWidth={1.5} />}
        </div>
        <div className="p-4">
          <h2 className="truncate pr-8 text-sm font-semibold">{project.name}</h2>
          <p className="mt-0.5 h-5 truncate text-muted-foreground">{project.description}</p>
          <p className="mt-2.5 text-xs text-muted-foreground">
            {plural(project.screenCount, "screen")} · {plural(project.targetCount, "target")} · updated {timeAgo(project.updatedAt)}
          </p>
        </div>
      </a>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label={`Options for ${project.name}`} className="absolute right-3 bottom-[62px]">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setDialog("edit")} {...appOnly}>
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => exportProject(project.slug)}>Export project</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")} {...appOnly}>
            Delete project
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === "edit" && <ProjectDialog project={project} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={() => setDialog(null)}
        title={`Delete "${project.name}"?`}
        action="Delete project"
        onConfirm={() => remove.mutate(undefined)}
      >
        This deletes {plural(project.screenCount, "screen")}, {plural(project.connectionCount, "connection")} and every
        screenshot. It cannot be undone.
      </ConfirmDialog>
    </article>
  );
}
