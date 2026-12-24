export type { ChangeEvent } from "./generated/ChangeEvent";
export type { Connection } from "./generated/Connection";
export type { ConnectionInput } from "./generated/ConnectionInput";
export type { ConnectionKind } from "./generated/ConnectionKind";
export type { FormFactor } from "./generated/FormFactor";
export type { Group } from "./generated/Group";
export type { GroupInput } from "./generated/GroupInput";
export type { Hotspot } from "./generated/Hotspot";
export type { Platform } from "./generated/Platform";
export type { Project } from "./generated/Project";
export type { ProjectInput } from "./generated/ProjectInput";
export type { ProjectMap } from "./generated/ProjectMap";
export type { ProjectSummary } from "./generated/ProjectSummary";
export type { Screen } from "./generated/Screen";
export type { ScreenInput } from "./generated/ScreenInput";
export type { ScreenKind } from "./generated/ScreenKind";
export type { ScreenPosition } from "./generated/ScreenPosition";
export type { Shot } from "./generated/Shot";
export type { Target } from "./generated/Target";
export type { TargetInput } from "./generated/TargetInput";

/** Reply of `GET /api/status`. */
export interface ServerStatus {
  version: string;
  authRequired: boolean;
  authenticated: boolean;
}
