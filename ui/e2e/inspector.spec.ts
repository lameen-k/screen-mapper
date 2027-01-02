import { expect, settled, test } from "./fixture";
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

test("a wider panel shows a larger screenshot, and stays that wide", async ({ app, page }) => {
  await app.open({ screen: "home" });
  const panel = app.inspector("Home");
  const shot = panel.getByRole("img", { name: "Home on iPhone" });
  const edge = page.getByRole("separator", { name: "Resize panel" });
  const widthOf = async (item: typeof panel) => Math.round((await item.boundingBox())!.width);
  const dragBy = async (x: number) => {
    const box = (await edge.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, 400);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + x, 400, { steps: 5 });
    await page.mouse.up();
  };
  await expect(shot).toBeVisible();
  const before = await widthOf(shot);
  expect(await widthOf(panel)).toBe(340);

  await dragBy(-200);
  expect(await widthOf(panel)).toBe(540);
  expect(Math.abs((await widthOf(shot)) - before - 200)).toBeLessThanOrEqual(1);
  // The selected screen is still in view beside it.
  const node = await settled(await app.node("home"));
  expect(node.x + node.width).toBeLessThanOrEqual((await panel.boundingBox())!.x);

  await page.reload();
  await expect(shot).toBeVisible();
  expect(await widthOf(panel)).toBe(540);

  // The map keeps some room, also when the window gets smaller.
  await dragBy(-1000);
  expect(await widthOf(page.locator(".flow"))).toBe(320);
  await page.setViewportSize({ width: 1100, height: 900 });
  await expect.poll(() => widthOf(page.locator(".flow"))).toBe(320);

  await edge.dblclick();
  expect(await widthOf(panel)).toBe(340);
});

test("the panel can be resized with the keyboard, and the history has the same width", async ({ app, page }) => {
  await app.open({ screen: "home" });
  const edge = page.getByRole("separator", { name: "Resize panel" });
  await edge.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(edge).toHaveAttribute("aria-valuenow", "380");
  await expect(app.inspector("Home")).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  expect((await page.getByRole("region", { name: "History" }).boundingBox())!.width).toBe(380);
  await edge.focus();
  await page.keyboard.press("Home");
  await expect(edge).toHaveAttribute("aria-valuenow", "340");
});
