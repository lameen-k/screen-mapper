import { createContext, useContext } from "react";
import type { Connection, ProjectMap, Screen, Target } from "@/api/types";
import type { View } from "@/lib/workspace-url";
import type { ShotIndex } from "@/logic/shots";
import type { DisplayOptions } from "@/logic/view";

/** What every part of the project workspace shares. */
export interface Workspace {
  map: ProjectMap;
  /** Project slug, as used in the URL and the API. */
  project: string;
  target: Target;
  view: View;
  selected: Screen | null;
  shots: ShotIndex;
  screensById: ReadonlyMap<string, Screen>;
  /** Screens and connections of the current target, following "show hidden". */
  screens: Screen[];
  connections: Connection[];
  display: DisplayOptions;
  setDisplay: (change: Partial<DisplayOptions>) => void;
  select: (screenId: string | null) => void;
  setView: (view: View) => void;
  setTarget: (target: Target) => void;
  /** A route being shown on the canvas. */
  route: Connection[] | null;
  setRoute: (route: Connection[] | null) => void;
  /** The connection open in the inspector's editor. */
  editing: string | null;
  setEditing: (connectionId: string | null) => void;
  play: (screenId?: string) => void;
}

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be used inside a project workspace");
  return workspace;
}
