export const views = ["flow", "map", "compare"] as const;
export type View = (typeof views)[number];

/** `/p/<project>/<view>?target=<key>&screen=<key>` */
export interface WorkspaceUrl {
  project: string;
  view: View;
  target?: string;
  screen?: string;
}

export function parseWorkspaceUrl(path: string, params: URLSearchParams): WorkspaceUrl | null {
  const match = /^\/p\/([^/]+)(?:\/([^/]+))?\/?$/.exec(path);
  if (!match) return null;
  return {
    project: decodeURIComponent(match[1]),
    view: views.find((view) => view === match[2]) ?? "flow",
    target: params.get("target") ?? undefined,
    screen: params.get("screen") ?? undefined,
  };
}

export function workspaceHref({ project, view, target, screen }: WorkspaceUrl): string {
  const params = new URLSearchParams();
  if (target) params.set("target", target);
  if (screen) params.set("screen", screen);
  const query = params.toString();
  return `/p/${encodeURIComponent(project)}/${view}${query ? `?${query}` : ""}`;
}
