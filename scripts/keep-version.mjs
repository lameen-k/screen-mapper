// Keeps what this version makes in `compatibility/<version>`, for the tests of every later version to open.
// Usage: pnpm keep-version   (see docs/releasing.md)
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { deflateSync, crc32 } from "node:zlib";

const root = join(import.meta.dirname, "..");
const program = join(root, "target/debug", process.platform === "win32" ? "screen-mapper.exe" : "screen-mapper");
const port = 4791;
const api = `http://127.0.0.1:${port}/api`;
const data = mkdtempSync(join(tmpdir(), "screen-mapper-"));

async function call(method, path, body, headers = {}) {
  const raw = body instanceof Uint8Array;
  const response = await fetch(path.startsWith("http") ? path : api + path, {
    method,
    headers: { ...(raw || body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
    body: raw || body === undefined ? body : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response;
}
const json = async (...request) => (await call(...request)).json();

/** A picture in one colour, so that the files stay small. */
function png(width, height, colour) {
  const chunk = (name, content) => {
    const body = Buffer.concat([Buffer.from(name), content]);
    const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(content.length);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  const row = Buffer.concat([Buffer.from([0]), ...Array(width).fill(Buffer.from(colour))]);
  const pixels = deflateSync(Buffer.concat(Array(height).fill(row)));
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", pixels), chunk("IEND", Buffer.alloc(0))]);
}

/** One small app that uses every part of the model: what an agent reports and what people do with it. */
async function fill() {
  const { slug } = await json("POST", "/projects", { name: "Little shop", description: "Sells little things" });
  const report = {
    mode: "full",
    targets: [
      { key: "iphone", name: "iPhone", platform: "ios", formFactor: "phone", width: 393, height: 852 },
      { key: "tablet", name: "Tablet", platform: "android", formFactor: "tablet", width: 800, height: 1280 },
    ],
    groups: [{ key: "shop", name: "Shop" }, { key: "account", name: "Account" }],
    screens: [
      { key: "home", title: "Home", description: "Everything on sale", group: "shop", isEntry: true, route: "/", sourceFiles: ["src/Home.tsx"], sourceHash: "one", states: [{ key: "empty", title: "Nothing on sale" }] },
      { key: "item", title: "Item", group: "shop", parent: "home", level: "main", hiddenOn: ["tablet"] },
      { key: "cart", title: "Cart", group: "shop", kind: "sheet" },
      { key: "sign-in", title: "Sign in", group: "account", kind: "modal" },
      { key: "old-offer", title: "Old offer" },
      { key: "unwanted", title: "Unwanted" },
    ],
    connections: [
      { from: "home", to: "item", trigger: "Tap an item", hotspots: { iphone: { x: 0.1, y: 0.2, w: 0.8, h: 0.1 } } },
      { from: "item", to: "cart", trigger: "Add to cart", kind: "modal", onlyOn: ["iphone"] },
      { from: "cart", to: "sign-in", trigger: "Pay" },
    ],
  };
  await call("POST", `/projects/${slug}/sync`, report);
  const upload = (query, bytes) => call("PUT", `/projects/${slug}/shots?${query}`, bytes);
  await upload("screen=home&target=iphone&sourceHash=one", png(60, 130, [0, 113, 234]));
  await upload("screen=home&target=iphone&state=empty", png(60, 130, [240, 240, 240]));
  await upload("screen=home&target=tablet", png(80, 128, [40, 160, 90]));
  await upload("screen=cart&target=iphone", readFileSync(join(root, "crates/core/sample/ipad/onboarding.splash.webp")));

  const { screens, connections, groups } = await json("GET", `/projects/${slug}`);
  const id = (key) => screens.find((screen) => screen.key === key).id;
  await call("PATCH", `/screens/${id("home")}`, { title: "Start", notes: "Ask Sam about the banner – ünïcode" });
  await call("PATCH", `/connections/${connections.find((c) => c.fromId === id("cart")).id}`, { trigger: "Pay now" });
  await call("PATCH", `/groups/${groups[1].id}`, { color: "teal" });
  await call("PUT", `/projects/${slug}/positions`, [{ screenId: id("home"), x: 10, y: 20 }, { screenId: id("home"), x: 5, y: 6, simplified: true }]);
  await call("DELETE", `/screens/${id("unwanted")}`);
  // The code of a screen changed, and another screen is gone from the app.
  report.screens = report.screens.filter((screen) => screen.key !== "old-offer");
  report.screens[0].sourceHash = "two";
  await call("POST", `/projects/${slug}/sync`, report);
  // Something to undo, and something to redo.
  await call("PATCH", `/screens/${id("item")}`, { title: "Product" });
  await call("PATCH", `/screens/${id("item")}`, { title: "A mistake" });
  await call("POST", `/projects/${slug}/undo`, {});
  return slug;
}

const server = spawn(program, ["--port", String(port), "--data", data], {
  stdio: "ignore",
  env: { ...process.env, SCREEN_MAPPER_TOKEN: "", SCREEN_MAPPER_UPDATES: "off" },
});
const stopped = new Promise((resolve) => server.once("exit", resolve));
try {
  let status;
  for (let i = 0; !status && i < 50; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    status = await json("GET", "/status").catch(() => undefined);
  }
  if (!status) throw new Error(`${program} did not start`);
  if (execFileSync("git", ["tag", "--list", `v${status.version}`], { cwd: root }).length) {
    throw new Error(`${status.version} is released, so what it made must stay as it is. Raise the version first.`);
  }
  const slug = await fill();
  const expected = await json("GET", `/projects/${slug}`);
  const exported = Buffer.from(await (await call("GET", `/projects/${slug}/file`)).arrayBuffer());
  const { result } = await json(
    "POST",
    `http://127.0.0.1:${port}/mcp`,
    { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
    { Accept: "application/json, text/event-stream" },
  );
  server.kill();
  await stopped;
  // Moves what is still in the log into the database itself.
  const database = new DatabaseSync(join(data, "screen-mapper.db"));
  database.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  database.close();

  const folder = join(root, "compatibility", status.version);
  const again = existsSync(folder);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  cpSync(data, join(folder, "data"), { recursive: true });
  writeFileSync(join(folder, "project.screenmapper"), exported);
  writeFileSync(join(folder, "expected.json"), `${JSON.stringify(expected, null, 2)}\n`);
  const tools = result.tools.map(({ name, inputSchema }) => ({ name, inputSchema }));
  writeFileSync(join(folder, "tools.json"), `${JSON.stringify(tools, null, 2)}\n`);
  console.log(`${again ? "Replaced" : "Made"} compatibility/${status.version}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  server.kill();
  await stopped;
  rmSync(data, { recursive: true, force: true });
}
