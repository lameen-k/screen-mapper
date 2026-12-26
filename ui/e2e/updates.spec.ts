import type { Page } from "@playwright/test";
import type { UpdateStatus } from "../src/api/types";
import { expect, test } from "./fixture";

/** Answers for the server, so that no test asks GitHub. */
async function updates(page: Page, first: Partial<UpdateStatus>) {
  const status: UpdateStatus = {
    current: "0.1.0",
    canCheck: true,
    daily: true,
    available: "0.2.0",
    how: "install",
    download: "https://example.com/Screen-Mapper.dmg",
    image: null,
    stage: "idle",
    percent: 0,
    problem: null,
    ...first,
  };
  const asked: string[] = [];
  await page.route("**/api/updates**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/install")) Object.assign(status, { stage: "downloading", percent: 45, problem: null });
    if (route.request().method() === "PATCH") Object.assign(status, route.request().postDataJSON());
    if (route.request().method() !== "GET") asked.push(path);
    await route.fulfill(path.endsWith("/restart") ? { status: 204 } : { json: status });
  });
  return { status, asked };
}

test("the Mac app updates itself from the notice", async ({ app, page }) => {
  const { status, asked } = await updates(page, {});
  await page.goto(app.url);
  const notice = page.getByRole("region", { name: "New version" });
  await expect(notice.getByText("Version 0.2.0 is available")).toBeVisible();
  await notice.getByRole("button", { name: "Update" }).click();
  await expect(notice.getByText("Downloading version 0.2.0… 45%")).toBeVisible();
  await expect(notice.getByRole("button")).toHaveCount(0);

  Object.assign(status, { stage: "idle", problem: "The connection was lost" });
  await expect(notice.getByText("The update did not work: The connection was lost")).toBeVisible();
  await notice.getByRole("button", { name: "Try again" }).click();
  Object.assign(status, { stage: "ready" });
  await expect(notice.getByText("Version 0.2.0 is ready")).toBeVisible();
  await notice.getByRole("button", { name: "Restart now" }).click();
  await expect.poll(() => asked.at(-1)).toBe("/api/updates/restart");
});

test("a closed notice comes back with the next version", async ({ app, page }) => {
  const { status } = await updates(page, {});
  await app.open();
  const home = page.getByRole("button", { name: "All projects. A new version is available" });
  await home.click();
  const notice = page.getByRole("region", { name: "New version" });
  await notice.getByRole("button", { name: "Hide until the next version" }).click();
  await expect(notice).toHaveCount(0);
  await app.open();
  await expect(page.getByRole("button", { name: "All projects", exact: true })).toBeVisible();

  // Still in the settings, and noticed again when there is something newer.
  await page.goto(`${app.url}/settings`);
  await expect(page.getByRole("region", { name: "About" }).getByRole("button", { name: "Update" })).toBeVisible();
  status.available = "0.3.0";
  await page.goto(app.url);
  await expect(notice.getByText("Version 0.3.0 is available")).toBeVisible();
});

test("other systems get a download, and Docker the command", async ({ app, page }) => {
  const { status } = await updates(page, { how: "download" });
  await page.goto(app.url);
  const notice = page.getByRole("region", { name: "New version" });
  await expect(notice.getByRole("link", { name: "Download" })).toHaveAttribute("href", status.download);

  Object.assign(status, { how: "docker", image: "ghcr.io/example/app" });
  await page.reload();
  await notice.getByRole("button", { name: "How to update" }).click();
  await expect(page.getByRole("dialog").getByText("docker pull ghcr.io/example/app")).toBeVisible();
});

test("the settings check for a new version, and turn the daily check off", async ({ app, page }) => {
  const { status, asked } = await updates(page, { available: null });
  await page.goto(`${app.url}/settings`);
  const about = page.getByRole("region", { name: "About" });
  await about.getByRole("button", { name: "Check now" }).click();
  await expect(about.getByText("You are up to date")).toBeVisible();
  expect(asked).toEqual(["/api/updates/check"]);
  await about.getByRole("switch", { name: "Check once a day" }).click();
  await expect(about.getByRole("switch")).not.toBeChecked();
  expect(status.daily).toBe(false);
});

test("a build for development does not check", async ({ app, page }) => {
  await page.goto(`${app.url}/settings`);
  const about = page.getByRole("region", { name: "About" });
  await expect(about.getByRole("link", { name: "GitHub" })).toBeVisible();
  await expect(about.getByRole("switch")).toHaveCount(0);
});
