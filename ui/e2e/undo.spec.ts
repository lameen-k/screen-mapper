import { expect, test } from "./fixture";

test("a deleted connection comes back from the toast", async ({ app, page }) => {
  await app.open({ screen: "home" });
  const inspector = app.inspector("Home");
  const row = inspector.getByRole("listitem").filter({ hasText: "Tap an item" });
  await row.hover();
  await row.getByRole("button", { name: "Edit connection" }).click();
  await inspector.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);
  await app.toast("You deleted the connection Home → Details").getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();
  await expect(app.toast("Undone")).toBeVisible();
  await expect(app.toast("Undone").getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("a deleted screenshot comes back from the toast", async ({ app }) => {
  await app.open({ screen: "home" });
  const inspector = app.inspector("Home");
  await inspector.getByRole("button", { name: "Delete screenshot" }).click();
  await expect(inspector.getByText("No screenshot")).toBeVisible();
  await app.toast("You deleted the screenshot of Home on iPhone").getByRole("button", { name: "Undo" }).click();
  await expect(inspector.getByRole("button", { name: "Delete screenshot" })).toBeVisible();
});

test("a deleted screen comes back with its connections and screenshot", async ({ app, page }) => {
  await app.open({ screen: "home" });
  await app.inspector("Home").getByRole("button", { name: "Delete screen", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toContainText("You can undo this");
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete screen", exact: true }).click();
  await expect(app.row("Home")).toHaveCount(0);
  await expect(page).not.toHaveURL(/screen=/);
  await app.toast("You deleted Home").getByRole("button", { name: "Undo" }).click();
  await expect(app.row("Home")).toBeVisible();
  const map = await app.map();
  expect(map.connections).toHaveLength(5);
  expect(map.shots).toHaveLength(4);
});

test("the keyboard undoes and redoes, but leaves typing to the browser", async ({ app, page }) => {
  await app.open({ screen: "home" });
  const title = app.inspector("Home").getByLabel("Title");
  await title.fill("Start page");
  await title.press("Enter");
  await expect(app.row("Start page")).toBeVisible();

  const notes = app.inspector("Start page").getByLabel("Notes");
  await notes.fill("Half a sentence");
  await notes.press("ControlOrMeta+z");
  await expect(app.row("Start page")).toBeVisible();
  await notes.press("Escape");
  await notes.evaluate((element) => element.blur());

  await page.keyboard.press("ControlOrMeta+z");
  await expect(app.row("Home")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(app.row("Start page")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(app.row("Home")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Redo", exact: true })).toBeEnabled();
});
