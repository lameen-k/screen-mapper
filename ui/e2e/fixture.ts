import { test as base, expect, type Locator, type Page } from "@playwright/test";
import type { Project, ProjectMap, Screen, Shot } from "../src/api/types";
import { png } from "./image";
import { type Server, startServer } from "./server";

/** A small app: two groups, five screens, two targets. */
const flow = {
  mode: "full",
  dryRun: false,
  targets: [
    { key: "iphone", name: "iPhone", platform: "ios", formFactor: "phone", width: 393, height: 852 },
    { key: "ipad", name: "iPad", platform: "ios", formFactor: "tablet", width: 820, height: 1180 },
  ],
  groups: [
    { key: "start", name: "Start", color: "violet" },
    { key: "main", name: "Main", color: "green" },
  ],
  screens: [
    { key: "welcome", title: "Welcome", group: "start", isEntry: true, description: "The first thing people see." },
    { key: "sign-in", title: "Sign in", group: "start" },
    { key: "home", title: "Home", group: "main", kind: "tab" },
    { key: "details", title: "Details", group: "main" },
    { key: "settings", title: "Settings", group: "main", kind: "modal" },
  ],
  connections: [
    { from: "welcome", to: "sign-in", trigger: "Tap Sign in", hotspots: { iphone: { x: 0.1, y: 0.7, w: 0.8, h: 0.1 } } },
    { from: "sign-in", to: "home", trigger: "Tap Continue", kind: "replace" },
    { from: "home", to: "details", trigger: "Tap an item" },
    { from: "home", to: "settings", trigger: "Tap the gear", kind: "modal" },
    { from: "details", to: "home", trigger: "Tap back", kind: "back" },
  ],
};

/** The project a test works on, through the same API the interface and agents use. */
export class App {
  constructor(
    readonly page: Page,
    readonly url: string,
    readonly slug: string,
  ) {}

  async api<Result>(method: string, path: string, body?: unknown): Promise<Result> {
    const isFile = body instanceof Buffer;
    const response = await fetch(`${this.url}/api${path}`, {
      method,
      headers: { "Content-Type": isFile ? "image/png" : "application/json" },
      body: body === undefined ? undefined : isFile ? new Uint8Array(body) : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return (text ? JSON.parse(text) : undefined) as Result;
  }
  map = () => this.api<ProjectMap>("GET", `/projects/${this.slug}`);
  async screen(key: string): Promise<Screen> {
    const screen = (await this.map()).screens.find((item) => item.key === key);
    if (!screen) throw new Error(`There is no screen ${key}`);
    return screen;
  }
  /** What an agent sends after reading the app's code. */
  sync = (change: (input: typeof flow) => void = () => undefined) => {
    const input = structuredClone(flow);
    change(input);
    return this.api("POST", `/projects/${this.slug}/sync`, input);
  };
  upload = (screen: string, image: Buffer, target = "iphone", state = "default") =>
    this.api<Shot>("PUT", `/projects/${this.slug}/shots?screen=${screen}&target=${target}&state=${state}`, image);

  /** Opens the flow, and waits until the screens are in place. */
  async open({ view = "flow", ...params }: { view?: "flow" | "map" | "compare"; screen?: string; target?: string } = {}) {
    const query = new URLSearchParams(params as Record<string, string>).toString();
    await this.page.goto(`${this.url}/p/${this.slug}/${view}${query ? `?${query}` : ""}`);
    if (view === "flow") await expect(this.page.locator(".react-flow__node-screen").first()).toBeVisible();
  }
  /** A screen on the canvas. */
  node = async (key: string) => this.page.locator(`.react-flow__node[data-id="${(await this.screen(key)).id}"]`);
  sidebar = () => this.page.getByRole("navigation", { name: "Screens" });
  /** The name of a row can be followed by its kind and what needs attention. */
  row = (title: string) =>
    this.sidebar().getByRole("listitem").getByRole("button", { name: new RegExp(`^${title}\\b`) });
  inspector = (title: string) => this.page.getByRole("complementary", { name: `Details of ${title}` });
  toast = (text: string | RegExp) => this.page.locator("[data-sonner-toast]").filter({ hasText: text });
}

export const test = base.extend<{ app: App; problems: string[] }, { server: Server }>({
  server: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      const server = await startServer();
      await provide(server);
      await server.stop();
    },
    { scope: "worker" },
  ],
  /** Anything the browser complains about fails the test. A test can clear the list when it causes errors on purpose. */
  problems: [
    async ({ page }, provide) => {
      const problems: string[] = [];
      page.on("pageerror", ({ message }) => {
        // A notice that sizes are reported one frame later, not a fault.
        if (!message.startsWith("ResizeObserver loop")) problems.push(message);
      });
      page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
      await provide(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
  app: async ({ page, server }, provide) => {
    const setup = new App(page, server.url, "");
    const project = await setup.api<Project>("POST", "/projects", { name: "Sample app" });
    const app = new App(page, server.url, project.slug);
    await app.sync();
    for (const [index, { key }] of flow.screens.slice(0, 4).entries()) await app.upload(key, png(60 * index, 120, 200));
    await provide(app);
  },
});

/** Waits until the camera has stopped, by comparing two frames in a row. */
export async function settled(node: Locator) {
  await expect(async () => {
    const before = await node.boundingBox();
    await node.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await node.boundingBox()).toEqual(before);
  }).toPass();
  return (await node.boundingBox())!;
}

export { expect };
