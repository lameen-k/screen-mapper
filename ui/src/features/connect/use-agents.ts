import { useState } from "react";
import { useAgents } from "@/api/queries";
import type { Agent } from "@/api/types";

/** An agent reads code between two requests, so it counts as working a little longer than the last one. */
const WORKING = 2 * 60 * 1000;
const RECENT = 10 * 60 * 1000;

/** The agents that have been here, and whether each is at work. Agents do not stay connected, so this is a guess. */
export function useAgentList({ watch = false } = {}) {
  // `dataUpdatedAt` also draws the times again after every answer.
  const { data, dataUpdatedAt } = useAgents(watch);
  const seenWithin = (agent: Agent, time: number) => dataUpdatedAt - Date.parse(agent.lastSeenAt) < time;
  return {
    loaded: data !== undefined,
    now: dataUpdatedAt,
    agents: (data ?? []).map((agent) => ({
      ...agent,
      working: seenWithin(agent, WORKING),
      recent: seenWithin(agent, RECENT),
    })),
  };
}

/** The agent that connected while this is on screen. Unless `another` is wanted, one from just before counts too. */
export function useArrival(another: boolean) {
  const { agents, loaded } = useAgentList({ watch: true });
  const [before, setBefore] = useState<Map<string, string> | null>(null);
  if (loaded && !before) setBefore(new Map(agents.map((agent) => [agent.name, agent.connectedAt])));
  if (!before) return undefined;
  return agents.find((agent) => before.get(agent.name) !== agent.connectedAt || (!another && agent.recent));
}
