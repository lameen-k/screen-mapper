import { expect, test } from "./fixture";

const links = { project: "https://example.com", releases: "https://example.com/releases", reportProblem: "https://example.com/new", licenses: null };

test("the settings show where the data is, and change the theme", async ({ app, page }) => {
  await page.goto(app.url);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page).toHaveURL(`${app.url}/settings`);

  const data = page.getByRole("region", { name: "Your data" });
  await expect(data.getByText(/screen-mapper-e2e-/)).toBeVisible();
  // Only the desktop app can open a folder.
  await expect(data.getByRole("button", { name: "Open data folder" })).toHaveCount(0);

  await expect(page.getByRole("button", { name: "Change data folder…" })).toHaveCount(0);
  await expect(page.getByText("SCREEN_MAPPER_DATA")).toBeVisible();

  await page.getByRole("combobox", { name: "Theme" }).click();
  await page.getByRole("option", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();

  // From inside a project, back returns to it.
  await app.open({ view: "map" });
  const project = page.url();
  await page.getByRole("banner").getByRole("button", { name: (await app.map()).project.name }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL(`${app.url}/settings`);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(project);

  // Opened from a link, there is nothing to go back to.
  await page.goto("about:blank");
  await page.goto(`${app.url}/settings`);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(`${app.url}/`);
});

test("the desktop app changes the data folder", async ({ app, page }) => {
  let folder = "/maps";
  let answer: string | null = null;
  await page.route("**/api/settings", (route) =>
    route.fulfill({ json: { dataFolder: folder, canOpenDataFolder: true, canChangeDataFolder: true, links } }),
  );
  await page.route("**/api/data-folder/change", (route) => {
    if (answer) folder = "/disk/maps";
    return route.fulfill({ json: { previous: answer } });
  });
  await page.goto(`${app.url}/settings`);
  const change = page.getByRole("button", { name: "Change data folder…" });
  // Cancelled: nothing to tell.
  await change.click();
  await expect(change).toBeEnabled();
  await expect(app.toast("The data folder was changed")).toHaveCount(0);

  answer = "/maps";
  await change.click();
  await expect(app.toast("left as it is: /maps")).toBeVisible();
  await expect(page.getByText("/disk/maps", { exact: true })).toBeVisible();
});

test("the desktop app's button opens the data folder", async ({ app, page }) => {
  await page.route("**/api/settings", (route) => route.fulfill({ json: { dataFolder: "/maps", canOpenDataFolder: true, canChangeDataFolder: false, links } }));
  let opened = 0;
  await page.route("**/api/data-folder/open", (route) => {
    opened += 1;
    return route.fulfill({ status: 204 });
  });
  await page.goto(`${app.url}/settings`);
  await page.getByRole("button", { name: "Open data folder" }).click();
  await expect.poll(() => opened).toBe(1);
});

test("the project can be found from the settings, in a new window", async ({ app, page, context }) => {
  // Nothing is asked of GitHub while testing.
  await context.route("https://github.com/**", (route) => route.fulfill({ body: "GitHub" }));
  await page.goto(`${app.url}/settings`);
  const about = page.getByRole("region", { name: "About" });
  await expect(about.getByText(/^Screen Mapper \d+\.\d+\.\d+/)).toBeVisible();
  await expect(about.getByRole("link", { name: "What's new" })).toHaveAttribute("href", /\/screen-mapper\/releases$/);

  const opened = context.waitForEvent("page");
  await about.getByRole("link", { name: "Report a problem" }).click();
  const issue = new URL((await opened).url());
  expect(issue.pathname).toMatch(/\/issues\/new$/);
  expect(issue.searchParams.get("where")).toMatch(/^\d+\.\d+\.\d+, program on /);
  await expect(page).toHaveURL(`${app.url}/settings`);
});
