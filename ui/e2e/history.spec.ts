import { App, expect, test } from "./fixture";

const syncChanges = (app: App) =>
  app.sync((input) => {
    input.screens = input.screens.filter((screen) => screen.key !== "settings");
    input.connections = input.connections.filter((connection) => connection.to !== "settings");
    input.screens.find((screen) => screen.key === "details")!.title = "Item";
    input.screens.push({ key: "help", title: "Help", group: "main" });
    input.connections.push({ from: "home", to: "help", trigger: "Tap Help" });
  });

test("an agent's changes are announced, listed and pointed out", async ({ app, page }) => {
  await app.open();
  await expect(page.getByRole("button", { name: "History", exact: true })).toBeVisible();
  await syncChanges(app);

  const sentence = "Agent synced: 1 screen added, 1 changed, 1 removed, 1 connection added, 1 removed";
  await expect(page.getByRole("button", { name: "History, with new changes by an agent" })).toBeVisible();
  await app.toast(sentence).getByRole("button", { name: "Show changes" }).click();
  await expect(page.getByRole("button", { name: "History", exact: true })).toBeVisible();

  await expect(page.getByRole("region", { name: "Shown change" })).toContainText(sentence);
  for (const [key, label] of [["help", "Added"], ["details", "Changed"], ["settings", "Removed"]]) {
    await expect((await app.node(key)).getByLabel(label)).toBeVisible();
  }
  await expect((await app.node("welcome")).locator(".screen-mark")).toHaveCount(0);

  const history = page.getByRole("region", { name: "History" });
  await history.getByRole("button", { name: /^Changed Item/ }).click();
  await expect(app.inspector("Item").getByRole("region", { name: "In this change" })).toContainText("Title");

  // The details cover the history on the right. The list of screens stays on the left.
  await expect(history).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Screens" })).toBeVisible();
  await page.getByRole("button", { name: "Back to history" }).click();
  await expect(app.inspector("Item")).toHaveCount(0);
  await expect(history).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Shown change" })).toHaveCount(0);

  await history.getByRole("listitem").filter({ hasText: sentence }).getByRole("button", { name: "Undo this change" }).click();
  await expect(history.getByRole("button", { name: "Redo this change" })).toBeVisible();
  expect((await app.map()).screens.map((screen) => screen.title).sort()).toEqual(["Details", "Home", "Settings", "Sign in", "Welcome"]);
});

test("a burst of changes gives one toast, and the person's own edits none", async ({ app, page }) => {
  await app.open({ screen: "home" });
  const notes = app.inspector("Home").getByLabel("Notes");
  await notes.fill("Mine");
  await notes.blur();
  await expect.poll(async () => (await app.screen("home")).notes).toBe("Mine");
  await app.sync((input) => (input.screens[0].title = "One"));
  await app.sync((input) => (input.screens[0].title = "Two"));
  await expect(app.toast("Agent made 2 changes")).toBeVisible();
  await expect(app.toast("You")).toHaveCount(0);
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(1);
});

test("the history opens on the right, in place of the details of a screen", async ({ app, page }) => {
  await app.open({ screen: "home" });
  const button = page.getByRole("button", { name: "History", exact: true });
  const history = page.getByRole("region", { name: "History" });
  await expect(app.inspector("Home")).toBeVisible();
  await button.click();
  await expect(history).toBeVisible();
  await expect(app.inspector("Home")).toHaveCount(0);
  const canvas = (await page.locator(".flow").boundingBox())!;
  expect((await history.boundingBox())!.x).toBeGreaterThanOrEqual(canvas.x + canvas.width - 1);

  await page.getByRole("navigation", { name: "Screens" }).getByRole("button", { name: "Details" }).click();
  await expect(app.inspector("Details")).toBeVisible();
  await button.click();
  await expect(history).toBeVisible();
  await button.click();
  await expect(history).toHaveCount(0);
});
