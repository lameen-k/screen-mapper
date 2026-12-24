import { useCallback, useMemo, useState } from "react";
import { useProjectMap } from "@/api/queries";
import type { Connection, ProjectMap, Target } from "@/api/types";
import { Button } from "@/components/ui/button";
import { navigate } from "@/lib/router";
import { useStoredState } from "@/lib/use-stored-state";
import { type View, type WorkspaceUrl, workspaceHref } from "@/lib/workspace-url";
import { indexShots } from "@/logic/shots";
import { defaultDisplay, usableConnections, visibleScreens } from "@/logic/view";
import { CompareView } from "../compare/compare-view";
import { FlowCanvas } from "../flow/flow-canvas";
import { Inspector } from "../inspector/inspector";
import { PlayMode } from "../play/play-mode";
import { SiteMapView } from "../sitemap/site-map-view";
import { EmptyProject } from "./empty-project";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";
import { useShortcuts } from "./use-shortcuts";
import { type Workspace, WorkspaceContext } from "./workspace-context";
import { WorkspaceSkeleton } from "./workspace-skeleton";

export function WorkspacePage({ url }: { url: WorkspaceUrl }) {
  const { data: map, error, refetch } = useProjectMap(url.project);
  if (map) return <LoadedWorkspace key={map.project.id} map={map} url={url} />;
  if (!error) return <WorkspaceSkeleton />;
  return (
    <main className="grid h-full place-content-center justify-items-center gap-3 text-center">
      <h1 className="text-base font-semibold">This project could not be opened</h1>
      <p className="text-muted-foreground">{error.message}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => navigate("/")}>
          All projects
        </Button>
        <Button size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    </main>
  );
}

function LoadedWorkspace({ map, url }: { map: ProjectMap; url: WorkspaceUrl }) {
  const { project, view, target: targetKey, screen: screenKey } = url;
  const [display, setDisplay] = useStoredState("screen-view:display", defaultDisplay);
  const [route, setRoute] = useState<Connection[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const target = map.targets.find((item) => item.key === targetKey) ?? map.targets[0];
  const selected = map.screens.find((screen) => screen.key === screenKey) ?? null;
  const shots = useMemo(() => indexShots(map.shots), [map.shots]);
  const screensById = useMemo(() => new Map(map.screens.map((screen) => [screen.id, screen])), [map.screens]);
  const screens = useMemo(() => visibleScreens(map, target.id, display.showHidden), [map, target.id, display.showHidden]);
  const connections = useMemo(
    () => usableConnections(map, target.id, display.showHidden),
    [map, target.id, display.showHidden],
  );

  const select = useCallback(
    (screenId: string | null) => {
      setEditing(null);
      const key = screenId ? screensById.get(screenId)?.key : undefined;
      navigate(workspaceHref({ project, view, target: targetKey, screen: key }));
    },
    [project, screensById, targetKey, view],
  );
  const setView = useCallback(
    (next: View) => navigate(workspaceHref({ project, view: next, target: targetKey, screen: screenKey })),
    [project, screenKey, targetKey],
  );
  const setTarget = useCallback(
    (next: Target) => {
      setRoute(null);
      navigate(workspaceHref({ project, view, target: next.key, screen: screenKey }));
    },
    [project, screenKey, view],
  );
  const play = useCallback(
    (screenId?: string) => {
      const start = screenId ?? (screens.find((screen) => screen.isEntry) ?? screens[0])?.id;
      if (start) setPlaying(start);
    },
    [screens],
  );

  const workspace: Workspace = {
    map, project, target, view, selected, shots, screensById, screens, connections,
    display, setDisplay, select, setView, setTarget, route, setRoute, editing, setEditing, play,
  };
  useShortcuts(workspace, playing === null);

  return (
    <WorkspaceContext value={workspace}>
      <div className="flex h-full flex-col">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <main className="relative min-w-0 flex-1 bg-canvas">
            {map.screens.length === 0 ? (
              <EmptyProject />
            ) : view === "flow" ? (
              <FlowCanvas key={target.id} />
            ) : view === "map" ? (
              <SiteMapView />
            ) : (
              <CompareView />
            )}
          </main>
          {selected && view !== "compare" && <Inspector key={selected.id} screen={selected} />}
        </div>
      </div>
      {playing && <PlayMode startId={playing} onClose={() => setPlaying(null)} />}
    </WorkspaceContext>
  );
}
