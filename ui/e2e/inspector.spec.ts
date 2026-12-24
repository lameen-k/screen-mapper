import { expect, test } from "./fixture";
import { png } from "./image";

test("what is being typed survives a change by an agent", async ({ app }) => {
  await app.open({ screen: "home" });
  const notes = app.inspector("Home").getByLabel("Notes");
  await notes.fill("Still typing");
  await app.sync((input) => (input.screens[1].title = "Log in"));
  await expect(app.row("Log in")).toBeVisible();
  await expect(notes).toHaveValue("Still typing");
  await expect(notes).toBeFocused();
  await notes.blur();
  await expect.poll(async () => (await app.screen("home")).notes).toBe("Still typing");
});

test("an edited field is locked, so a sync leaves it alone", async ({ app }) => {
  await app.open({ screen: "home" });
  const title = app.inspector("Home").getByLabel("Title");
  await title.fill("Mine");
  await title.press("Enter");
  await expect(app.inspector("Mine")).toContainText("syncs leave it alone: title");
  await app.sync();
  expect((await app.screen("home")).title).toBe("Mine");
});

test("a screenshot can be uploaded, and counts as the person's own change", async ({ app, page }) => {
  await app.open({ screen: "settings" });
  await app.inspector("Settings").locator("input[type=file]").first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png(200, 80, 80) });
  await expect(app.inspector("Settings").getByRole("button", { name: "Delete screenshot" })).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByRole("region", { name: "History" })).toContainText("You added the screenshot of Settings on iPhone");
});

test("an error from the server is shown", async ({ app, page, problems }) => {
  await app.open({ screen: "home" });
  await page.route("**/api/screens/*", (route) => route.fulfill({ status: 500, json: { error: "The disk is full" } }));
  const notes = app.inspector("Home").getByLabel("Notes");
  await notes.fill("Lost");
  await notes.blur();
  await expect(app.toast("The disk is full")).toBeVisible();
  problems.length = 0;
});
