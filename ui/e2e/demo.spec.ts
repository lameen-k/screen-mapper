import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, settled, test as base } from "./fixture";

const folder = path.resolve(import.meta.dirname, "../dist-demo");
const types: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2",
};

/** A plain web host, with the demo in a folder of the site. `pnpm demo:build` makes the demo. */
const test = base.extend<{ demo: string }, { host: Server }>({
  host: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      const host = createServer((request, response) => {
        const { pathname } = new URL(request.url ?? "/", "http://localhost");
        const file = pathname === "/demo/" ? "index.html" : pathname.replace(/^\/demo\//, "");
        readFile(path.join(folder, file)).then(
          (content) => response.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "" }).end(content),
          () => response.writeHead(404).end(),
        );
      });
      await new Promise<void>((resolve) => host.listen(0, "127.0.0.1", resolve));
      await provide(host);
      host.closeAllConnections();
      host.close();
    },
    { scope: "worker" },
  ],
  demo: async ({ host }, provide) => provide(`http://127.0.0.1:${(host.address() as AddressInfo).port}/demo/`),
});

const screens = (page: Page) => page.locator(".react-flow__node-screen");
const about = (page: Page) => page.getByRole("complementary", { name: "About Screen Mapper" });
const installButton = (page: Page) => page.getByRole("button", { name: "Install", exact: true });
const row = (page: Page, title: string) =>
  page.getByRole("navigation", { name: "Screens" }).getByRole("button", { name: new RegExp(`^${title}\\b`) });

test("the demo opens the sample app, without a server", async ({ page, demo }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(demo) && !/^(blob|data):/.test(url)) outside.push(url);
  });
  await page.goto(demo);
  await expect(screens(page).first()).toBeVisible();
  await expect(page.locator(".react-flow__node-screen img").first()).toHaveJSProperty("complete", true);

  await page.getByRole("tab", { name: "Compare" }).click();
  await expect(page.getByRole("region", { name: "iPhone" }).getByRole("img")).not.toHaveJSProperty("naturalWidth", 0);
  await page.getByRole("button", { name: "Play the app" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(outside).toEqual([]);
});

test("on a laptop the open panel takes the place of the list of screens", async ({ page, demo }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(demo);
  const list = page.getByRole("navigation", { name: "Screens" });
  await expect(about(page)).toBeVisible();
  await expect(list).toBeHidden();
  await installButton(page).click();
  await expect(list).toBeVisible();
});

test("a link to a screen of the demo opens it, and going back works", async ({ page, demo }) => {
  await page.goto(`${demo}#/p/trailhead/flow?screen=explore.trail`);
  const details = page.getByRole("complementary", { name: "Details of Trail details" });
  await expect(details).toBeVisible();
  await row(page, "Trail conditions").click();
  await expect(page).toHaveURL(/#\/p\/trailhead\/flow\?.*screen=explore\.conditions/);
  await page.goBack();
  await expect(details).toBeVisible();
});

test("the demo shows the details of a screen but does not let you change them", async ({ page, demo }) => {
  await page.goto(`${demo}#/p/trailhead/flow?screen=explore.trail`);
  const details = page.getByRole("complementary", { name: "Details of Trail details" });
  await expect(details.getByLabel("Notes")).toHaveValue(/parking spot/);
  await expect(details.getByLabel("Notes")).toBeDisabled();
  await expect(details.getByLabel("Title")).not.toBeEditable();
  for (const name of ["Delete screen", "Add a connection", "Replace screenshot", "Delete screenshot", "Add a state", "Undo", "Redo"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeDisabled();
  }
  await expect(details.getByRole("button", { name: "Edit connection" }).first()).toBeDisabled();
  await page.getByRole("button", { name: "iPhone" }).click();
  for (const name of ["Add a target", "Edit iPhone", "Delete iPhone"]) {
    await expect(page.getByRole("menuitem", { name })).toBeDisabled();
  }
});

test("the demo has the projects and the settings, with changes disabled", async ({ page, demo }) => {
  await page.goto(demo);
  await page.getByRole("button", { name: "All projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(about(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "New project" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Import project" })).toBeDisabled();
  await page.getByRole("button", { name: "Options for Trailhead" }).click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeDisabled();
  await expect(page.getByRole("menuitem", { name: "Delete project" })).toBeDisabled();
  const file = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export project" }).click();
  expect((await file).suggestedFilename()).toBe("trailhead.screenmapper");
  expect(await (await file).failure()).toBeNull();

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText("/Users/you/Library")).toBeVisible();
  for (const name of ["Open data folder", "Change data folder…", "Check now"]) {
    await expect(page.getByRole("button", { name })).toBeDisabled();
  }
  const report = await page.getByRole("region", { name: "About" }).getByRole("link", { name: "Report a problem" }).getAttribute("href");
  expect(new URL(report!).searchParams.get("where")).toMatch(/^\d+\.\d+\.\d+, online demo$/);
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("link", { name: /Trailhead/ }).click();
  await expect(screens(page).first()).toBeVisible();
});

test("the demo says why a control is disabled", async ({ page, demo }) => {
  await page.goto(`${demo}#/`);
  await expect(page.getByRole("button", { name: "New project" })).toHaveAttribute("title", "Only in the app");
  await expect(page.getByRole("button", { name: "New project" })).toHaveCSS("cursor", "not-allowed");
  await page.goto(`${demo}#/p/trailhead/flow`);
  await page.getByRole("button", { name: "Undo", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText("Only in the app");
});

test("the demo shows how to connect an agent to the app", async ({ page, demo }) => {
  await page.goto(demo);
  await page.getByRole("button", { name: "Connect an agent" }).click();
  const dialog = page.getByRole("dialog", { name: "Connect an agent" });
  await expect(dialog.getByText(/127\.0\.0\.1:4747\/mcp/)).toBeVisible();
  await expect(dialog.getByText(/not to this demo/)).toBeVisible();
  await dialog.getByRole("combobox", { name: "Your agent" }).click();
  await page.getByRole("option", { name: "Cursor" }).click();
  await expect(dialog.getByRole("combobox", { name: "Your agent" })).toHaveText("Cursor");
});

test("on a tablet the names in the header are not cut off", async ({ page, demo }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto(demo);
  for (const name of ["Trailhead", "iPhone"]) {
    const text = page.getByRole("banner").getByRole("button", { name }).locator("span");
    await expect(text).toBeVisible();
    expect(await text.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
});

test("on a phone the map has the room", async ({ page, demo }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(demo);
  await expect(page.locator(".react-flow__node-area").first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Screens" })).toBeHidden();
  const map = (await page.locator(".flow").boundingBox())!;
  expect(map.width).toBe(390);
  expect((await about(page).boundingBox())!.y).toBe(map.y + map.height);
  await about(page).getByRole("button", { name: "Close" }).click();
  await expect.poll(async () => (await page.locator(".flow").boundingBox())!.height).toBeGreaterThan(map.height);
});

test("on a phone either a screen or the panel is open", async ({ page, demo }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${demo}#/p/trailhead/flow?screen=explore.trail`);
  const details = page.getByRole("complementary", { name: "Details of Trail details" });
  await expect(details).toBeVisible();
  await expect(about(page)).toBeHidden();
  await installButton(page).click();
  await expect(about(page)).toBeVisible();
  await expect(details).toBeHidden();
});

test("the panel about Screen Mapper opens and closes, and stays as it was left", async ({ page, demo }) => {
  await page.goto(demo);
  await expect(about(page).getByRole("heading", { name: "Install" })).toBeVisible();
  await expect(installButton(page)).toHaveAttribute("aria-expanded", "true");
  await settled(screens(page).first());
  const place = (await installButton(page).boundingBox())!;

  await about(page).getByRole("button", { name: "Close" }).click();
  await expect(about(page)).toBeHidden();
  await expect(installButton(page)).toBeFocused();
  expect((await installButton(page).boundingBox())!).toEqual(place);
  await page.reload();
  await expect(screens(page).first()).toBeVisible();
  await expect(about(page)).toBeHidden();

  await installButton(page).click();
  await about(page).getByRole("tab", { name: "Docker" }).click();
  await expect(about(page).getByText(/^docker run/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(about(page)).toBeHidden();
  await installButton(page).click();
  await installButton(page).click();
  await expect(about(page)).toBeHidden();
});

test("the whole map stays in view when the panel closes and opens, unless it was moved", async ({ page, demo }) => {
  await page.goto(demo);
  const last = page.locator(".react-flow__node-area").last();
  const viewport = page.locator(".react-flow__viewport");
  await settled(last);
  const withPanel = await viewport.getAttribute("style");
  await installButton(page).click();
  await settled(last);
  expect(await viewport.getAttribute("style")).not.toBe(withPanel);
  await installButton(page).click();
  await settled(last);
  expect(await viewport.getAttribute("style")).toBe(withPanel);

  await page.getByRole("button", { name: "Zoom in" }).click();
  await settled(last);
  const moved = await viewport.getAttribute("style");
  await installButton(page).click();
  await expect(about(page)).toBeHidden();
  await settled(last);
  expect(await viewport.getAttribute("style")).toBe(moved);
});

test("the history of the demo shows what an agent changed", async ({ page, demo }) => {
  await page.goto(demo);
  await expect(screens(page).first()).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  const changes = page.getByRole("region", { name: "History" }).getByRole("listitem");
  await expect(changes).toHaveCount(2);
  await changes.last().getByRole("button").first().click();
  await expect(page.getByRole("region", { name: "Shown change" })).toBeVisible();
});

test("a moved screen stays where it was put, until the demo is opened again", async ({ page, demo }) => {
  await page.goto(`${demo}#/p/trailhead/flow?screen=explore.trail`);
  const tidy = page.getByRole("button", { name: "Tidy up" });
  await expect(tidy).toBeDisabled();
  const node = page.locator(".react-flow__node-screen").filter({ has: page.locator("[data-selected]") });
  const box = await settled(node);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  await expect(tidy).toBeEnabled();
  await page.reload();
  await expect(node).toBeVisible();
  await expect(tidy).toBeDisabled();
});
