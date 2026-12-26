export type { Actor } from "./generated/Actor";
export type { Agent } from "./generated/Agent";
export type { Change } from "./generated/Change";
export type { ChangeAction } from "./generated/ChangeAction";
export type { ChangeEntry } from "./generated/ChangeEntry";
export type { ChangeEvent } from "./generated/ChangeEvent";
export type { Connection } from "./generated/Connection";
export type { ConnectionInput } from "./generated/ConnectionInput";
export type { ConnectionKind } from "./generated/ConnectionKind";
export type { FormFactor } from "./generated/FormFactor";
export type { Group } from "./generated/Group";
export type { GroupInput } from "./generated/GroupInput";
export type { Hotspot } from "./generated/Hotspot";
export type { ItemKind } from "./generated/ItemKind";
export type { Platform } from "./generated/Platform";
export type { Project } from "./generated/Project";
export type { ProjectInput } from "./generated/ProjectInput";
export type { ProjectMap } from "./generated/ProjectMap";
export type { ProjectSummary } from "./generated/ProjectSummary";
export type { Screen } from "./generated/Screen";
export type { ScreenInput } from "./generated/ScreenInput";
export type { ScreenLevel } from "./generated/ScreenLevel";
export type { ScreenKind } from "./generated/ScreenKind";
export type { ScreenPosition } from "./generated/ScreenPosition";
export type { ScreenState } from "./generated/ScreenState";
export type { Shot } from "./generated/Shot";
export type { Target } from "./generated/Target";
export type { TargetInput } from "./generated/TargetInput";

/** Reply of `GET /api/status`. */
export interface ServerStatus {
  version: string;
  authRequired: boolean;
  authenticated: boolean;
}

/** Reply of `GET /api/settings`. */
export interface ServerSettings {
  dataFolder: string;
  /** Only the desktop app can open it. */
  canOpenDataFolder: boolean;
  /** Only the desktop app, and not when something else decides the folder. */
  canChangeDataFolder: boolean;
  links: {
    project: string;
    releases: string;
    /** A new issue with the version filled in. */
    reportProblem: string;
    /** Of the software it is built with. Only releases have it. */
    licenses: string | null;
  };
}

/** Reply of `GET /api/updates`. */
export interface UpdateStatus {
  current: string;
  /** Not in builds for development, or when the server is told not to. */
  canCheck: boolean;
  /** The newest version, if it is newer than this one. */
  available: string | null;
  how: "install" | "download" | "docker";
  download: string;
  /** The Docker image to get, when this runs in Docker. */
  image: string | null;
  stage: "idle" | "downloading" | "ready";
  percent: number;
  problem: string | null;
}
