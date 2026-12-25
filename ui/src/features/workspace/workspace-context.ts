import { createContext, useContext } from "react";
import type { Change, Connection, ProjectMap, Screen, Target } from "@/api/types";
import type { View } from "@/lib/workspace-url";
import type { ShotIndex } from "@/logic/shots";
import type { Flow, FlowMode } from "@/logic/simplify";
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
  /** What the flow canvas shows of them: everything, or only main screens. */
  flow: Flow;
  mode: FlowMode;
  setMode: (mode: FlowMode) => void;
  /** Shows or hides the details tucked into a main screen of the simplified flow. */
  openDetails: (screenId: string, open: boolean) => void;
  display: DisplayOptions;
  setDisplay: (change: Partial<DisplayOptions>) => void;
  select: (screenId: string | null) => void;
  setView: (view: View) => void;
  setTarget: (target: Target) => void;
  /** A route being shown on the canvas. */
  route: Connection[] | null;
  setRoute: (route: Connection[] | null) => void;
  historyOpen: boolean;
  /** False while the details of a selected screen cover the history. They share the right side. */
  historyVisible: boolean;
  setHistoryOpen: (open: boolean) => void;
  /** The change from the history that the canvas points out. */
  shownChange: Change | null;
  /** Opens the history at a change and points it out on the canvas. */
  showChange: (changeId: string | null) => void;
  /** The connection open in the inspector's editor. */
  editing: string | null;
  setEditing: (connectionId: string | null) => void;
  play: (screenId?: string) => void;
  /** Where the canvas draws its small map: beside the canvas, so that it never covers a screen. */
  minimapSlot: HTMLElement | null;
}

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be used inside a project workspace");
  return workspace;
}
