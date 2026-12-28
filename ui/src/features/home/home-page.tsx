import { Map, Plus, Settings } from "lucide-react";
import { useState } from "react";
import { api } from "@/api/client";
import { useChange, useProjects } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AboutButton } from "@/demo/about-button";
import { AboutPanel } from "@/demo/about-panel";
import { appOnly } from "@/demo/app-only";
import { isDemo } from "@/demo/is-demo";
import { navigate } from "@/lib/router";
import { workspaceHref } from "@/lib/workspace-url";
import { AgentsButton } from "../connect/agents-button";
import { ConnectInstructions } from "../connect/connect-agent";
import { IconButton } from "../shared/icon-button";
import { Logo } from "../shared/logo";
import { ThemeMenu } from "../shared/theme-menu";
import { UpdateBar } from "../updates/update-bar";
import { ImportProjectButton } from "./import-project";
import { ProjectCard } from "./project-card";
import { ProjectDialog } from "./project-dialog";

export function HomePage() {
  const { data: projects, error, refetch } = useProjects();
  const [creating, setCreating] = useState(false);
  return (
    <div className="flex h-full flex-col">
      <header data-part="home-bar" className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <Logo className="size-5 shrink-0" />
        <span className="font-semibold">Screen Mapper</span>
        {isDemo && <AboutButton />}
        <div className="ml-auto flex items-center gap-1">
          <AgentsButton />
          <ThemeMenu />
          <IconButton label="Settings" onClick={() => navigate("/settings")}>
            <Settings />
          </IconButton>
        </div>
      </header>
      <div data-part="body" className="flex min-h-0 flex-1">
        {isDemo && <AboutPanel />}
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-6 py-8">
            <UpdateBar />
            {error ? (
              <div className="grid justify-items-center gap-3 py-24 text-center">
                <h1 className="text-base font-semibold">Projects could not be loaded</h1>
                <p className="text-muted-foreground">{error.message}</p>
                <Button size="sm" onClick={() => void refetch()}>
                  Try again
                </Button>
              </div>
            ) : !projects ? (
              <ProjectsSkeleton />
            ) : projects.length === 0 ? (
              <FirstProject onCreate={() => setCreating(true)} />
            ) : (
              <>
                <div className="mb-5 flex items-center justify-between">
                  <h1 className="text-lg font-semibold tracking-tight">Projects</h1>
                  <div className="flex gap-2">
                    <ImportProjectButton />
                    <Button size="sm" onClick={() => setCreating(true)} {...appOnly}>
                      <Plus /> New project
                    </Button>
                  </div>
                </div>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-5">
                  {projects.map((project) => (
                    <li key={project.id}>
                      <ProjectCard project={project} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </main>
      </div>
      {creating && <ProjectDialog project={null} onClose={() => setCreating(false)} />}
    </div>
  );
}

function FirstProject({ onCreate }: { onCreate: () => void }) {
  const sample = useChange(api.createSample);
  const openSample = () =>
    sample.mutate(undefined, { onSuccess: ({ slug }) => navigate(workspaceHref({ project: slug, view: "flow" })) });
  return (
    <div className="mx-auto max-w-xl py-10">
      <h1 className="text-xl font-semibold tracking-tight">See your whole app on one map</h1>
      <p className="mt-2 text-muted-foreground">
        Every screen as a real screenshot, joined by arrows that show how people move between them. A coding agent can
        build the map from your code, or you can start by hand.
      </p>
      <div className="mt-6 rounded-xl border bg-card p-5">
        <h2 className="mb-4 font-semibold">Connect an agent</h2>
        <ConnectInstructions />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={sample.isPending} onClick={openSample}>
          <Map /> {sample.isPending ? "Opening the sample app…" : "Open a sample app"}
        </Button>
        <Button variant="outline" size="sm" onClick={onCreate}>
          <Plus /> Create an empty project
        </Button>
        <ImportProjectButton />
      </div>
    </div>
  );
}

function ProjectsSkeleton() {
  return (
    <div role="status" aria-label="Loading projects" className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-5 pt-12">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-64 rounded-xl" />
      ))}
    </div>
  );
}
