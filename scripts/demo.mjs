// Fills a running Screen Mapper server with the sample app "Trailhead".
// Usage: pnpm demo   (SCREEN_MAPPER_URL and SCREEN_MAPPER_TOKEN are optional)
import { readFile } from "node:fs/promises";
import { connections, groups, missing, outdated, screens, targets, variants } from "./demo/data.mjs";

const base = process.env.SCREEN_MAPPER_URL ?? "http://127.0.0.1:4747";
const token = process.env.SCREEN_MAPPER_TOKEN;
const assets = new URL("./demo-assets/", import.meta.url);

async function request(method, path, body, contentType = "application/json") {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: { "Content-Type": contentType, ...(token && { Authorization: `Bearer ${token}` }) },
    body: contentType === "application/json" ? JSON.stringify(body) : body,
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
  return text ? JSON.parse(text) : undefined;
}

async function uploadShot(project, screen, target, state) {
  const query = new URLSearchParams({
    screen: screen.key,
    target: target.key,
    state,
    sourceHash: outdated.includes(screen.key) ? screen.sourceHash.replace("v2", "v1") : screen.sourceHash,
  });
  const suffix = state === "default" ? "" : `.${state}`;
  const image = await readFile(new URL(`${target.key}/${screen.key}${suffix}.webp`, assets));
  await request("PUT", `/projects/${project}/shots?${query}`, image, "image/webp");
}

async function main() {
  const hotspots = JSON.parse(await readFile(new URL("hotspots.json", assets), "utf8"));
  const project = await request("POST", "/projects", {
    name: "Trailhead",
    description: "Find, plan and record hikes. A sample app.",
  });
  await request("POST", `/projects/${project.slug}/sync`, {
    mode: "full",
    dryRun: false,
    targets,
    groups,
    screens: screens.map((screen) => {
      const states = variants.filter((v) => v.screen === screen.key).map(({ state, title, trigger }) => ({ key: state, title, trigger }));
      return states.length > 0 ? { ...screen, states } : screen;
    }),
    connections: connections.map((c) => ({ ...c, hotspots: hotspots[`${c.from}>${c.to}`] })),
  });

  let count = 0;
  for (const target of targets) {
    const visible = screens.filter((s) => !missing.includes(s.key) && !s.hiddenOn?.includes(target.key));
    for (const screen of visible) {
      const states = ["default", ...variants.filter((v) => v.screen === screen.key).map((v) => v.state)];
      for (const state of states) {
        await uploadShot(project.slug, screen, target, state);
        count += 1;
      }
    }
  }
  console.log(`Added ${project.name}: ${screens.length} screens, ${count} screenshots. Open ${base}/p/${project.slug}`);
}

main().catch((error) => {
  const offline = error.cause?.code === "ECONNREFUSED";
  console.error(offline ? `No server at ${base}. Start it with "pnpm dev" first.` : error.message);
  process.exitCode = 1;
});
