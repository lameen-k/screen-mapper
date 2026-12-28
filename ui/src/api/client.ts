import { isDemo } from "@/demo/is-demo";
import { answer, demoFileUrl } from "@/demo/server";
import type * as T from "./types";

/** An error whose message comes from the server and can be shown as it is. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<Result>(method: string, path: string, body?: unknown): Promise<Result> {
  if (isDemo) return (await answer(method, path)) as Result;
  const isFile = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined || isFile ? undefined : { "Content-Type": "application/json" },
      body: body === undefined || isFile ? (body as Blob | undefined) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Could not reach the Screen Mapper server. Is it still running?", 0);
  }
  if (!response.ok) {
    const reply = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(reply?.error ?? `The server answered with an error (${response.status})`, response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as Result;
}

const enc = encodeURIComponent;

export interface ShotPlace {
  screenId: string;
  targetId: string;
  state: string;
}

export const api = {
  status: () => request<T.ServerStatus>("GET", "/status"),
  login: (token: string) => request<void>("POST", "/login", { token }),

  settings: () => request<T.ServerSettings>("GET", "/settings"),
  openDataFolder: () => request<void>("POST", "/data-folder/open"),
  /** Answers when the person is done with the windows of the system. `previous` is null when they cancelled. */
  changeDataFolder: () => request<{ previous: string | null }>("POST", "/data-folder/change"),

  agents: () => request<T.Agent[]>("GET", "/agents"),
  updates: () => request<T.UpdateStatus>("GET", "/updates"),
  checkForUpdates: () => request<T.UpdateStatus>("POST", "/updates/check"),
  installUpdate: () => request<T.UpdateStatus>("POST", "/updates/install"),
  restartUpdate: () => request<void>("POST", "/updates/restart"),

  projects: () => request<T.ProjectSummary[]>("GET", "/projects"),
  map: (project: string) => request<T.ProjectMap>("GET", `/projects/${enc(project)}`),
  createProject: (input: T.ProjectInput) => request<T.Project>("POST", "/projects", input),
  importProject: (file: Blob) => request<T.Project>("POST", "/import", file),
  /** Where the browser downloads a whole project from. */
  projectFileUrl: (project: string) => (isDemo ? demoFileUrl(project) : `/api/projects/${enc(project)}/file`),
  createSample: () => request<T.Project>("POST", "/sample"),
  updateProject: (id: string, input: T.ProjectInput) => request<T.Project>("PATCH", `/projects/${enc(id)}`, input),
  deleteProject: (id: string) => request<void>("DELETE", `/projects/${enc(id)}`),

  createTarget: (project: string, input: T.TargetInput) =>
    request<T.Target>("POST", `/projects/${enc(project)}/targets`, input),
  updateTarget: (id: string, input: T.TargetInput) => request<T.Target>("PATCH", `/targets/${enc(id)}`, input),
  deleteTarget: (id: string) => request<void>("DELETE", `/targets/${enc(id)}`),

  createGroup: (project: string, input: T.GroupInput) =>
    request<T.Group>("POST", `/projects/${enc(project)}/groups`, input),
  updateGroup: (id: string, input: T.GroupInput) => request<T.Group>("PATCH", `/groups/${enc(id)}`, input),
  deleteGroup: (id: string) => request<void>("DELETE", `/groups/${enc(id)}`),

  createScreen: (project: string, input: T.ScreenInput) =>
    request<T.Screen>("POST", `/projects/${enc(project)}/screens`, input),
  updateScreen: (id: string, input: T.ScreenInput) => request<T.Screen>("PATCH", `/screens/${enc(id)}`, input),
  deleteScreen: (id: string) => request<void>("DELETE", `/screens/${enc(id)}`),
  setPositions: (project: string, positions: T.ScreenPosition[]) =>
    request<void>("PUT", `/projects/${enc(project)}/positions`, positions),

  createConnection: (project: string, input: T.ConnectionInput) =>
    request<T.Connection>("POST", `/projects/${enc(project)}/connections`, input),
  updateConnection: (id: string, input: T.ConnectionInput) =>
    request<T.Connection>("PATCH", `/connections/${enc(id)}`, input),
  deleteConnection: (id: string) => request<void>("DELETE", `/connections/${enc(id)}`),

  putShot: (project: string, { screenId, targetId, state, sourceHash }: ShotPlace & { sourceHash?: string }, image: Blob) => {
    const query = new URLSearchParams({ screen: screenId, target: targetId, state, by: "user" });
    if (sourceHash) query.set("sourceHash", sourceHash);
    return request<T.Shot>("PUT", `/projects/${enc(project)}/shots?${query}`, image);
  },
  deleteShot: (id: string) => request<void>("DELETE", `/shots/${enc(id)}`),

  /** Newest first. */
  changes: (project: string) => request<T.Change[]>("GET", `/projects/${enc(project)}/changes`),
  /** Without an id: the person's latest change. */
  undo: (project: string, changeId?: string) => request<T.Change>("POST", `/projects/${enc(project)}/undo`, { changeId }),
  redo: (project: string, changeId?: string) => request<T.Change>("POST", `/projects/${enc(project)}/redo`, { changeId }),
  exportMap: (project: string) => request<unknown>("GET", `/projects/${enc(project)}/export`),
};
