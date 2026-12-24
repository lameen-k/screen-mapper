import { MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import { ApiError, api } from "./client";
import type { ChangeEvent, ProjectMap, ScreenPosition } from "./types";

const keys = {
  status: ["status"] as const,
  projects: ["projects"] as const,
  maps: ["map"] as const,
  map: (project: string) => ["map", project] as const,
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
export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: api.projects });
export const useProjectMap = (project: string) =>
  useQuery({ queryKey: keys.map(project), queryFn: () => api.map(project) });

/** Runs a change, then refreshes what is on screen. Errors are shown as a toast. */
export function useChange<Input, Result>(change: (input: Input) => Promise<Result>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.maps }),
        client.invalidateQueries({ queryKey: keys.projects }),
      ]),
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
            return position ? { ...screen, x: position.x, y: position.y } : screen;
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
    const source = new EventSource("/api/events");
    let dropped = false;
    source.addEventListener("change", (event) => {
      const { projectId } = JSON.parse(event.data) as ChangeEvent;
      void client.invalidateQueries({ queryKey: keys.projects });
      void client.invalidateQueries({
        queryKey: keys.maps,
        predicate: (query) => (query.state.data as ProjectMap | undefined)?.project.id === projectId,
      });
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
