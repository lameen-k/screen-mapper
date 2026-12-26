// Puts the sample app together in the form the server keeps it: crates/core/sample/sample.json.
import { connections, groups, outdated, screens, targets, variants } from "./data.mjs";

const statesOf = (key) => variants.filter((v) => v.screen === key).map(({ state, title, trigger }) => ({ key: state, title, trigger }));

/** `hotspots` says where the button of each connection is, by "from>to". */
export const sample = (hotspots) => ({
  name: "Trailhead",
  description: "Find, plan and record hikes. A sample app.",
  outdated,
  map: {
    mode: "full",
    targets,
    groups,
    screens: screens.map((screen) => (statesOf(screen.key).length > 0 ? { ...screen, states: statesOf(screen.key) } : screen)),
    connections: connections.map((c) => ({ ...c, hotspots: hotspots[`${c.from}>${c.to}`] })),
  },
});
