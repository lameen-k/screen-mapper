// Builds the online demo into `ui/dist-demo`: the interface, and the sample app as files. Any web host can serve it.
// Usage: pnpm demo:build   (see docs/demo.md)
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..");
const program = join(root, "target/debug", process.platform === "win32" ? "screen-mapper.exe" : "screen-mapper");
const output = join(root, "ui/dist-demo");
const port = 4792;
const api = `http://127.0.0.1:${port}/api`;
const data = mkdtempSync(join(tmpdir(), "screen-mapper-"));

async function call(method, path, body) {
  const response = await fetch(api + path, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response;
}
const json = async (...request) => (await call(...request)).json();

function save(path, content) {
  const file = join(output, "data", path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

/** Something to see in the history: what an agent reported, and what a person wrote. */
async function addHistory(project) {
  await call("POST", `${project}/sync`, {
    mode: "partial",
    screens: [
      { key: "explore.trail", title: "Trail details", description: "Everything about one trail: photos, height profile, conditions and reviews." },
    ],
    connections: [{ from: "explore.conditions", to: "map.home", trigger: "Tap Show on map" }],
  });
  const { screens } = await json("GET", project);
  const trail = screens.find(({ key }) => key === "explore.trail");
  await call("PATCH", `/screens/${trail.id}`, { notes: "Hikers asked for the parking spot here. Discuss before the next version." });
}

execFileSync("pnpm", ["--filter", "ui", "exec", "vite", "build", "--mode", "demo"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
const server = spawn(program, ["--port", String(port), "--data", data], {
  stdio: "ignore",
  env: { ...process.env, SCREEN_MAPPER_TOKEN: "", SCREEN_MAPPER_UPDATES: "off" },
});
const stopped = new Promise((resolve) => {
  server.once("exit", resolve);
  server.once("error", resolve);
});
try {
  let status;
  for (let i = 0; !status && i < 50; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    status = await json("GET", "/status").catch(() => undefined);
  }
  if (!status) throw new Error(`${program} did not start`);
  const { slug } = await json("POST", "/sample");
  const project = `/projects/${slug}`;
  await addHistory(project);
  for (const path of ["/status", "/agents", "/projects", project, `${project}/changes`, `${project}/export`]) {
    save(`${path}.json`, JSON.stringify(await json("GET", path)));
  }
  // As in the Mac app. The real folder is a temporary one on this computer.
  const { links, ...settings } = await json("GET", "/settings");
  const licenses = "third-party-licenses.txt";
  const reportProblem = new URL(links.reportProblem);
  reportProblem.searchParams.set("where", `${status.version}, online demo`);
  save("settings.json", JSON.stringify({
    ...settings,
    links: { ...links, reportProblem: reportProblem.href, licenses: existsSync(join(output, licenses)) ? licenses : null },
    dataFolder: "/Users/you/Library/Application Support/screen-mapper",
    canOpenDataFolder: true,
    canChangeDataFolder: true,
  }));
  save("updates.json", JSON.stringify({ ...(await json("GET", "/updates")), canCheck: true }));
  const file = await call("GET", `${project}/file`);
  save(`${project}.screenmapper`, Buffer.from(await file.arrayBuffer()));
  const { shots } = await json("GET", project);
  for (const { id } of shots) {
    for (const [size, type] of [["full", "webp"], ["thumb", "jpg"]]) {
      const image = await call("GET", `/shots/${id}/image?size=${size}`);
      save(`shots/${id}.${type}`, Buffer.from(await image.arrayBuffer()));
    }
  }
  console.log(`Made ui/dist-demo with ${shots.length} screenshots`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  server.kill();
  await stopped;
  rmSync(data, { recursive: true, force: true });
}
