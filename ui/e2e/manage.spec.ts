import { expect, test } from "./fixture";

test("targets can be added, edited, deleted and brought back", async ({ app, page }) => {
  await app.open();
  const dialog = page.getByRole("dialog");
  const switcher = (name: string) => page.getByRole("banner").getByRole("button", { name, exact: true });
  await switcher("iPhone").click();
  await page.getByRole("menuitem", { name: "Add a target" }).click();
  await dialog.getByLabel("Name").fill("Fold");
  await dialog.getByRole("button", { name: "Add target" }).click();
  await expect(page).toHaveURL(/target=fold/);

  await switcher("Fold").click();
  await page.getByRole("menuitem", { name: "Edit Fold" }).click();
  await dialog.getByLabel("Name").fill("Flip");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(switcher("Flip")).toBeVisible();

  await switcher("Flip").click();
  await page.getByRole("menuitem", { name: "Delete Flip" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("You can undo this");
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete target" }).click();
  await expect(switcher("iPhone")).toBeVisible();
  expect((await app.map()).targets).toHaveLength(2);
  await app.toast("You deleted the target Flip").getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await app.map()).targets.map((target) => target.name)).toContain("Flip");
});

test("groups can be added, edited, deleted and brought back", async ({ app, page }) => {
  await app.open();
  const sidebar = app.sidebar();
  const dialog = page.getByRole("dialog");
  await sidebar.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: "Add a group" }).click();
  await dialog.getByLabel("Name").fill("Extras");
  await dialog.getByRole("button", { name: "Add group" }).click();
  await expect(sidebar.getByRole("button", { name: /^Extras/ })).toBeVisible();

  const options = async (group: string, action: string) => {
    await sidebar.getByRole("button", { name: `Options for ${group}` }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("menuitem", { name: action }).click();
  };
  await options("Main", "Edit group");
  await dialog.getByLabel("Name").fill("Core");
  // The radio button itself is only there for the keyboard and screen readers.
  await dialog.locator("label").filter({ has: page.getByRole("radio", { name: "blue" }) }).click();
  await expect(dialog.getByRole("radio", { name: "blue" })).toBeChecked();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(sidebar.getByRole("button", { name: /^Core/ })).toBeVisible();
  expect((await app.map()).groups.find((group) => group.name === "Core")?.color).toBe("blue");

  await options("Core", "Delete group");
  await expect(sidebar.getByRole("button", { name: /^No group/ })).toBeVisible();
  await app.toast("You deleted the group Core").getByRole("button", { name: "Undo" }).click();
  await expect(sidebar.getByRole("button", { name: /^Core/ })).toBeVisible();
  await expect(sidebar.getByRole("button", { name: /^No group/ })).toHaveCount(0);
});

test("projects can be created, renamed and deleted", async ({ app, page }) => {
  await page.goto(app.url);
  const name = `Made in ${test.info().project.name}`;
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("No screens yet")).toBeVisible();

  await page.getByRole("button", { name: "All projects" }).click();
  await page.getByRole("button", { name: `Options for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill(`${name} too`);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: `Options for ${name} too` }).click();
  await page.getByRole("menuitem", { name: "Delete project" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("cannot be undone");
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page.getByRole("button", { name: `Options for ${name} too` })).toHaveCount(0);
});
