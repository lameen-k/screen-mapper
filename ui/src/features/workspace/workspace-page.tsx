import { useCallback, useMemo, useState } from "react";
import { useChanges, useProjectMap } from "@/api/queries";
import type { Connection, ProjectMap, Target } from "@/api/types";
import { Button } from "@/components/ui/button";
import { AboutPanel } from "@/demo/about-panel";
import { isDemo } from "@/demo/is-demo";
import { navigate } from "@/lib/router";
import { useStoredState } from "@/lib/use-stored-state";
import { type View, type WorkspaceUrl, workspaceHref } from "@/lib/workspace-url";
import { indexShots } from "@/logic/shots";
import { defaultDisplay, usableConnections, visibleScreens } from "@/logic/view";
import { CompareView } from "../compare/compare-view";
import { FlowCanvas } from "../flow/flow-canvas";
import { HistoryPanel } from "../history/history-panel";
import { Inspector } from "../inspector/inspector";
import { PlayMode } from "../play/play-mode";
import { SiteMapView } from "../sitemap/site-map-view";
import { EmptyProject } from "./empty-project";
import { LeftColumn } from "./left-column";
import { RightPanel } from "./right-panel";
import { TopBar } from "./top-bar";
import { useFlow } from "./use-flow";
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
  const [display, setDisplay] = useStoredState("screen-mapper:display", defaultDisplay);
  const [route, setRoute] = useState<Connection[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shownChangeId, setShownChangeId] = useState<string | null>(null);
  const [minimapSlot, setMinimapSlot] = useState<HTMLElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const { data: changes } = useChanges(project);
  const shownChange = changes?.find((change) => change.id === shownChangeId) ?? null;
  const target = map.targets.find((item) => item.key === targetKey) ?? map.targets[0];
  const selected = map.screens.find((screen) => screen.key === screenKey) ?? null;
  const shots = useMemo(() => indexShots(map.shots, map.screens), [map.shots, map.screens]);
  const screensById = useMemo(() => new Map(map.screens.map((screen) => [screen.id, screen])), [map.screens]);
  const screens = useMemo(() => visibleScreens(map, target.id, display.showHidden), [map, target.id, display.showHidden]);
  const connections = useMemo(
    () => usableConnections(map, target.id, display.showHidden),
    [map, target.id, display.showHidden],
  );

  const { flow, mode, setMode, openDetails, reveal } = useFlow({
    project, screens, connections, selectedId: selected?.id, route, shownChange,
  });

  const select = useCallback(
    (screenId: string | null) => {
      setEditing(null);
      if (screenId) reveal(screenId);
      const key = screenId ? screensById.get(screenId)?.key : undefined;
      navigate(workspaceHref({ project, view, target: targetKey, screen: key }));
    },
    [reveal, project, screensById, targetKey, view],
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
  const showChange = useCallback(
    (changeId: string | null) => {
      setShownChangeId(changeId);
      if (!changeId) return;
      setHistoryOpen(true);
      setRoute(null);
      setEditing(null);
      navigate(workspaceHref({ project, view: "flow", target: targetKey }));
    },
    [project, targetKey],
  );
  const inspected = view === "compare" ? null : selected;
  const toggleHistory = useCallback(
    (open: boolean) => {
      setHistoryOpen(open);
      if (open) select(null);
      else setShownChangeId(null);
    },
    [select],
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
    flow, mode, setMode, openDetails,
    display, setDisplay, select, setView, setTarget, route, setRoute, editing, setEditing, play,
    historyOpen, historyVisible: historyOpen && !inspected, setHistoryOpen: toggleHistory, shownChange, showChange, minimapSlot,
  };
  useShortcuts(workspace, playing === null);

  return (
    <WorkspaceContext value={workspace}>
      <div className="flex h-full flex-col">
        <TopBar />
        <div data-part="body" className="flex min-h-0 flex-1">
          {isDemo && <AboutPanel />}
          <LeftColumn minimapRef={setMinimapSlot} />
          <main data-part="map" className="relative min-w-0 flex-[1_1_320px] bg-canvas">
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
          {(inspected || historyOpen) && (
            <RightPanel>{inspected ? <Inspector key={inspected.id} screen={inspected} /> : <HistoryPanel />}</RightPanel>
          )}
        </div>
      </div>
      {playing && <PlayMode startId={playing} onClose={() => setPlaying(null)} />}
    </WorkspaceContext>
  );
}
