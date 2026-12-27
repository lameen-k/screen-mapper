import { Check, ChevronsUpDown, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/api/client";
import { useProjects, useRemove } from "@/api/queries";
import type { Target } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppOnly } from "@/demo/app-only";
import { isDemo } from "@/demo/is-demo";
import { navigate } from "@/lib/router";
import { shortcut } from "@/lib/shortcut";
import { type View, workspaceHref } from "@/lib/workspace-url";
import { AgentsButton } from "../connect/agents-button";
import { HistoryButtons } from "../history/history-buttons";
import { ShareMenu } from "../share/share-menu";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { DeviceIcon } from "../shared/device-icon";
import { IconButton } from "../shared/icon-button";
import { Logo } from "../shared/logo";
import { ThemeMenu } from "../shared/theme-menu";
import { useNotice } from "../updates/use-updates";
import { SearchDialog } from "./search-dialog";
import { TargetDialog } from "./target-dialog";
import { useWorkspace } from "./workspace-context";

export function TopBar() {
  const { view, setView, play, screens } = useWorkspace();
  const news = useNotice().status !== null;
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setSearching((open) => !open);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header data-part="top-bar" className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b bg-background px-2.5">
      <div className="flex min-w-0 items-center gap-1">
        <AppOnly>
          <IconButton label={news ? "All projects. A new version is available" : "All projects"} className="relative" onClick={() => navigate("/")}>
            <Logo className="size-5" />
            {news && <span className="absolute top-1 right-1 size-2 rounded-full bg-warning ring-2 ring-background" />}
          </IconButton>
        </AppOnly>
        <ProjectSwitcher />
        <span className="text-border">/</span>
        <TargetSwitcher />
      </div>
      <Tabs value={view} onValueChange={(next) => setView(next as View)}>
        <TabsList className="h-8">
          <TabsTrigger value="flow" className="px-3">
            Flow
          </TabsTrigger>
          <TabsTrigger value="map" className="px-3">
            Site map
          </TabsTrigger>
          <TabsTrigger value="compare" className="px-3">
            Compare
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="flex items-center justify-end gap-1">
        <HistoryButtons />
        <Button variant="outline" size="sm" className="gap-2 px-2.5 font-normal text-muted-foreground" onClick={() => setSearching(true)}>
          <Search /> Search
          <kbd className="font-sans text-xs opacity-70">{shortcut("K")}</kbd>
        </Button>
        <IconButton label="Play the app" disabled={screens.length === 0} onClick={() => play()}>
          <Play />
        </IconButton>
        <ShareMenu />
        <AgentsButton compact />
        <ThemeMenu />
      </div>
      <SearchDialog open={searching} onOpenChange={setSearching} />
    </header>
  );
}

function ProjectSwitcher() {
  const { map, view } = useWorkspace();
  const { data: projects = [] } = useProjects();
  if (isDemo) {
    return (
      <span className="flex min-w-0 items-center gap-2 px-1.5 font-semibold">
        <Logo className="size-5 shrink-0" />
        <span className="truncate">{map.project.name}</span>
      </span>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="min-w-0 shrink px-2 font-semibold">
          <span className="truncate">{map.project.name}</span>
          <ChevronsUpDown className="opacity-40" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 w-60">
        <DropdownMenuLabel>Projects</DropdownMenuLabel>
        {projects.map((project) => (
          <DropdownMenuItem key={project.id} onSelect={() => navigate(workspaceHref({ project: project.slug, view }))}>
            <span className="truncate">{project.name}</span>
            {project.id === map.project.id && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/")}>All projects</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate("/settings")}>Settings</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TargetSwitcher() {
  const { map, project, target, setTarget } = useWorkspace();
  const [editing, setEditing] = useState<Target | "new" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const remove = useRemove(project, api.deleteTarget);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="min-w-0 shrink px-2">
            <DeviceIcon target={target} className="text-muted-foreground" />
            <span className="truncate">{target.name}</span>
            <ChevronsUpDown className="opacity-40" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel>Targets</DropdownMenuLabel>
          {map.targets.map((item) => (
            <DropdownMenuItem key={item.id} onSelect={() => setTarget(item)}>
              <DeviceIcon target={item} />
              <span className="truncate">{item.name}</span>
              {item.id === target.id && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
          <AppOnly>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setEditing("new")}>
              <Plus /> Add a target
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setEditing(target)}>
              <Pencil /> Edit {target.name}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" disabled={map.targets.length === 1} onSelect={() => setDeleting(true)}>
              <Trash2 /> Delete {target.name}
            </DropdownMenuItem>
          </AppOnly>
        </DropdownMenuContent>
      </DropdownMenu>
      {editing && <TargetDialog target={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete the target "${target.name}"?`}
        action="Delete target"
        onConfirm={() => remove.mutate(target.id)}
      >
        All screenshots taken on it are deleted too. Screens and connections stay. You can undo this.
      </ConfirmDialog>
    </>
  );
}
