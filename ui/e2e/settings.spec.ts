import { expect, test } from "./fixture";

test("the settings show where the data is, and change the theme", async ({ app, page }) => {
  await page.goto(app.url);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page).toHaveURL(`${app.url}/settings`);

  const data = page.getByRole("region", { name: "Your data" });
  await expect(data.getByText(/screen-mapper-e2e-/)).toBeVisible();
  // Only the desktop app can open a folder.
  await expect(data.getByRole("button", { name: "Open data folder" })).toHaveCount(0);

  await page.getByRole("combobox", { name: "Theme" }).click();
  await page.getByRole("option", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.getByRole("button", { name: "All projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
});

test("the desktop app's button opens the data folder", async ({ app, page }) => {
  await page.route("**/api/settings", (route) => route.fulfill({ json: { dataFolder: "/maps", canOpenDataFolder: true } }));
  let opened = 0;
  await page.route("**/api/data-folder/open", (route) => {
    opened += 1;
    return route.fulfill({ status: 204 });
  });
  await page.goto(`${app.url}/settings`);
  await page.getByRole("button", { name: "Open data folder" }).click();
  await expect.poll(() => opened).toBe(1);
});
