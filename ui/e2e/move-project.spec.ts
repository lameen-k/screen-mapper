import { expect, test } from "./fixture";
import { startServer } from "./server";

test("a project can be exported and imported on another computer", async ({ app, page, problems }) => {
  await app.api("PATCH", `/screens/${(await app.screen("home")).id}`, { notes: "Ask Ana" });
  await app.open();
  await page.getByRole("button", { name: "Share" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: /^Project file/ }).click()]);
  expect(file.suggestedFilename()).toBe(`${app.slug}.screenmapper`);
  const path = await file.path();

  const other = await startServer();
  try {
    await page.goto(other.url);
    await page.getByLabel("Project file").setInputFiles({ name: "holiday.screenmapper", mimeType: "", buffer: Buffer.from("not a project") });
    await expect(app.toast("This is not a Screen Mapper project")).toBeVisible();
    // The browser reports the refused file as an error.
    problems.length = 0;

    await page.getByLabel("Project file").setInputFiles(path);
    await expect(page).toHaveURL(/\/p\/sample-app\/flow/);
    await expect(page.locator(".react-flow__node-screen").first()).toBeVisible();
    const map = await (await fetch(`${other.url}/api/projects/sample-app`)).json();
    expect(map.screens).toHaveLength(5);
    expect(map.shots).toHaveLength(4);
    expect(map.screens.find((screen: { key: string }) => screen.key === "home").notes).toBe("Ask Ana");

    await page.getByRole("button", { name: "All projects" }).click();
    await page.getByRole("button", { name: "Options for Sample app" }).click();
    const [again] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Export project" }).click()]);
    expect(again.suggestedFilename()).toBe("sample-app.screenmapper");
  } finally {
    await page.close();
    await other.stop();
  }
});
