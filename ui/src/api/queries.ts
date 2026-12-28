import { MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import { isDemo } from "@/demo/is-demo";
import { describeChange } from "@/logic/history";
import { ApiError, api } from "./client";
import type { ChangeEvent, ProjectMap, ScreenPosition, UpdateStatus } from "./types";

const keys = {
  status: ["status"] as const,
  settings: ["settings"] as const,
  updates: ["updates"] as const,
  agents: ["agents"] as const,
  projects: ["projects"] as const,
  maps: ["map"] as const,
  map: (project: string) => ["map", project] as const,
  histories: ["changes"] as const,
  history: (project: string) => ["changes", project] as const,
};

/** Signed out in the meantime: asking for the status again brings up the login page. */
function onError(error: Error) {
  if (error instanceof ApiError && error.status === 401) void queryClient.invalidateQueries({ queryKey: keys.status });
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({
    onError: (error) => {
      onError(error);
      toast.error(error.message);
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

export const useStatus = () => useQuery({ queryKey: keys.status, queryFn: api.status });
export const useSettings = () => useQuery({ queryKey: keys.settings, queryFn: api.settings });
export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: api.projects });
export const useProjectMap = (project: string) =>
  useQuery({ queryKey: keys.map(project), queryFn: () => api.map(project) });

const changesQuery = (project: string) => ({ queryKey: keys.history(project), queryFn: () => api.changes(project) });
/** Every step in the project's history, newest first. */
export const useChanges = (project: string) => useQuery(changesQuery(project));

const refresh = (client: QueryClient) =>
  Promise.all([keys.maps, keys.projects, keys.histories].map((queryKey) => client.invalidateQueries({ queryKey })));

/** Runs a change, then refreshes what is on screen. Errors are shown as a toast. */
export function useChange<Input, Result>(change: (input: Input) => Promise<Result>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => refresh(client) });
}

/** `watch` while someone waits for an agent to connect. */
export const useAgents = (watch: boolean) =>
  useQuery({ queryKey: keys.agents, queryFn: api.agents, refetchInterval: !isDemo && (watch ? 1500 : 30_000) });

const hour = 60 * 60 * 1000;
/** The server asks GitHub at most once a day, however often this runs. */
export const useUpdates = () =>
  useQuery({
    queryKey: keys.updates,
    queryFn: api.updates,
    refetchInterval: ({ state }) => (state.data?.stage === "downloading" ? 400 : hour),
  });

function useUpdateChange(change: () => Promise<UpdateStatus>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: (status) => client.setQueryData(keys.updates, status) });
}
export const useCheckForUpdates = () => useUpdateChange(api.checkForUpdates);
export const useInstallUpdate = () => useUpdateChange(api.installUpdate);
export const useRestartUpdate = () => useMutation({ mutationFn: api.restartUpdate });

/** Lets the person choose another data folder. Everything on screen may be different after it. */
export function useChangeDataFolder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.changeDataFolder,
    onSuccess: async ({ previous }) => {
      if (previous === null) return;
      await client.invalidateQueries();
      toast("The data folder was changed", {
        description: `The folder used until now was left as it is: ${previous}`,
        duration: 15_000,
      });
    },
  });
}

/** Undoes or redoes a change: the one given, or else the person's latest. */
export function useTravel(project: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ direction, changeId }: { direction: "undo" | "redo"; changeId?: string }) => api[direction](project, changeId),
    onSuccess: async (change) => {
      toast(change.undone ? "Undone" : "Redone", { id: "travel", description: describeChange(change), duration: 4000, action: undefined });
      await refresh(client);
    },
  });
}

/** Deletes something by id, and offers to undo it. */
export function useRemove(project: string, remove: (id: string) => Promise<void>) {
  const client = useQueryClient();
  const { mutate: travel } = useTravel(project);
  return useMutation({
    mutationFn: remove,
    onSuccess: async (_result, id) => {
      const [changes] = await Promise.all([client.fetchQuery({ ...changesQuery(project), staleTime: 0 }), refresh(client)]);
      const change = changes.find(({ undone, entries }) => !undone && entries.some((entry) => entry.id === id && entry.action === "removed"));
      if (!change) return;
      toast(describeChange(change), {
        id: "travel",
        duration: 8000,
        action: {
          label: "Undo",
          onClick: (event) => {
            // Stays open, because the answer takes its place.
            event.preventDefault();
            travel({ direction: "undo", changeId: change.id });
          },
        },
      });
    },
  });
}

/** Saves positions at once on screen, and puts them back if the server refuses. */
export function useMoveScreens(project: string) {
  const client = useQueryClient();
  const key = keys.map(project);
  return useMutation({
    mutationFn: (positions: ScreenPosition[]) => api.setPositions(project, positions),
    onMutate: async (positions) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<ProjectMap>(key);
      const moved = new Map(positions.map((position) => [position.screenId, position]));
      client.setQueryData<ProjectMap>(key, (map) =>
        map && {
          ...map,
          screens: map.screens.map((screen) => {
            const position = moved.get(screen.id);
            if (!position) return screen;
            const { x, y, simplified } = position;
            return simplified ? { ...screen, simpleX: x, simpleY: y } : { ...screen, x, y };
          }),
        },
      );
      return before;
    },
    onError: (_error, _positions, before) => client.setQueryData(key, before),
  });
}

/** Refreshes the maps that agents or other windows change. */
export function useLiveUpdates() {
  const client = useQueryClient();
  useEffect(() => {
    if (isDemo) return;
    const source = new EventSource("/api/events");
    let dropped = false;
    const waiting = new Set<string>();
    const update = () => {
      const changed = new Set(waiting);
      waiting.clear();
      // No project means all of them: the data folder was changed.
      if (changed.has("")) {
        void client.invalidateQueries();
        return;
      }
      void client.invalidateQueries({ queryKey: keys.projects });
      void client.invalidateQueries({ queryKey: keys.histories });
      void client.invalidateQueries({ queryKey: keys.agents });
      void client.invalidateQueries({
        queryKey: keys.maps,
        predicate: (query) => changed.has((query.state.data as ProjectMap | undefined)?.project.id ?? ""),
      });
    };
    source.addEventListener("change", (event) => {
      // An agent uploads many screenshots in a row. One refresh covers all that arrive together.
      if (waiting.size === 0) setTimeout(update, 120);
      waiting.add((JSON.parse(event.data) as ChangeEvent).projectId);
    });
    source.addEventListener("error", () => {
      dropped = true;
    });
    source.addEventListener("open", () => {
      if (dropped) void client.invalidateQueries();
      dropped = false;
    });
    return () => source.close();
  }, [client]);
}
