import { expect, settled, test } from "./fixture";

test("clicking an arrow goes to where it leads", async ({ app, page }) => {
  await app.open();
  await settled(await app.node("home"));
  const { connections, screens } = await app.map();
  const id = (key: string) => screens.find((screen) => screen.key === key)!.id;
  const link = connections.find((item) => item.fromId === id("home") && item.toId === id("details"))!;
  const spot = await page.locator(`.react-flow__edge[data-id="${link.id}"] .edge-line`).evaluate((line) => {
    const path = line as SVGPathElement;
    const middle = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
    return { x: middle.x, y: middle.y };
  });
  await page.mouse.click(spot.x, spot.y);
  await expect(page).toHaveURL(/screen=details/);
  await expect(app.inspector("Details")).toBeVisible();
});

test("a dragged screen stays where it was put, until it is tidied up", async ({ app, page }) => {
  await app.open();
  const node = await app.node("details");
  const start = await settled(node);
  await page.mouse.move(start.x + 20, start.y + 60);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y + 90, { steps: 4 });
  await page.mouse.move(start.x + 120, start.y + 160, { steps: 4 });
  const held = await node.boundingBox();
  await page.mouse.up();
  await expect.poll(async () => (await app.screen("details")).x).not.toBeNull();
  const dropped = await settled(node);
  expect(Math.abs(dropped.x - held!.x)).toBeLessThan(2);
  expect(dropped.x).toBeGreaterThan(start.x + 60);

  await page.getByRole("button", { name: "Tidy up" }).click();
  await page.getByRole("menuitem", { name: "All 1 moved screens" }).click();
  await expect.poll(async () => (await app.screen("details")).x).toBeNull();
  await expect.poll(async () => Math.round((await node.boundingBox())!.x)).toBe(Math.round(start.x));
});

test("a connection can be drawn from one screen to another", async ({ app, page }) => {
  await app.open();
  const from = await app.node("details");
  const to = await settled(await app.node("settings"));
  await from.hover({ position: { x: 20, y: 60 } });
  const handle = (await from.locator(".connect-source").boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x - 10, to.y + 80, { steps: 4 });
  await page.mouse.move(to.x + 30, to.y + 80, { steps: 4 });
  await page.mouse.up();
  const trigger = app.inspector("Details").getByLabel("Trigger");
  await expect(trigger).toBeFocused();
  await trigger.fill("Tap More");
  await trigger.press("Enter");
  await expect.poll(async () => (await app.map()).connections.some((item) => item.trigger === "Tap More")).toBe(true);
});

test("a path is numbered step by step, and says so when there is none", async ({ app, page }) => {
  await app.open();
  const finder = page.getByRole("region", { name: "Find a path" });
  await page.getByRole("button", { name: "Find a path" }).click();
  await finder.getByRole("combobox", { name: "To" }).click();
  await page.getByRole("option", { name: "Details" }).click();
  await expect(finder.getByRole("listitem")).toHaveText([/1Sign inTap Sign in/, /2HomeTap Continue/, /3DetailsTap an item/]);
  await finder.getByRole("button", { name: "Swap" }).click();
  await expect(finder).toContainText("There is no way from Details to Welcome on iPhone");
});

test("a tablet opens on its screens, and the small map covers none of them", async ({ app, page }) => {
  await app.open({ target: "ipad" });
  await settled(await app.node("home"));
  await expect(page.locator(".flow")).not.toHaveAttribute("data-level", "far");
  const canvas = (await page.locator(".flow").boundingBox())!;
  const smallMap = (await page.getByRole("img", { name: "Overview of the whole map" }).boundingBox())!;
  expect(smallMap.x + smallMap.width).toBeLessThanOrEqual(canvas.x);
});

test("search finds a screen and goes there", async ({ app, page }) => {
  await app.open();
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search screens/).fill("first thing");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(app.inspector("Welcome")).toBeVisible();
});

test("nothing flies across the canvas when the person prefers reduced motion", async ({ app, page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await app.open();
  await settled(await app.node("home"));
  await page.evaluate(() => {
    const viewport = document.querySelector<HTMLElement>(".react-flow__viewport")!;
    const places = new Set<string>();
    new MutationObserver(() => places.add(viewport.style.transform)).observe(viewport, { attributeFilter: ["style"] });
    Object.assign(window, { places });
  });
  await app.row("Details").click();
  await expect(app.inspector("Details")).toBeVisible();
  await settled(await app.node("details"));
  expect(await page.evaluate(() => (window as unknown as { places: Set<string> }).places.size)).toBe(1);
});

test("the simplified flow tucks details into their screen, and opens them on request", async ({ app, page }) => {
  await app.sync((input) => {
    Object.assign(input.screens.find((screen) => screen.key === "settings")!, { parent: "home" });
  });
  await app.open();
  const settings = page.locator(".screen-node", { hasText: "Settings" });
  await expect(settings).toBeVisible();
  await page.getByRole("button", { name: "Simplified" }).click();
  await expect(page.locator(".screen-node", { hasText: "Details" })).toBeVisible();
  await expect(settings).toHaveCount(0);

  await page.getByRole("button", { name: "Show 1 detail of Home" }).click();
  await expect(settings).toBeVisible();
  await page.getByRole("button", { name: "Hide 1 detail of Home" }).click();
  await expect(settings).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("button", { name: "Simplified" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Detailed" }).click();
  await expect(settings).toBeVisible();
});

test("only main arrows show until a screen is selected, unless all are asked for", async ({ app, page }) => {
  await app.sync((input) => {
    input.connections.push({ from: "settings", to: "details", trigger: "Tap a recent item" });
  });
  await app.open();
  const { connections, screens } = await app.map();
  const id = (key: string) => screens.find((screen) => screen.key === key)!.id;
  const arrow = (from: string, to: string) => {
    const link = connections.find((item) => item.fromId === id(from) && item.toId === id(to))!;
    return page.locator(`.react-flow__edge[data-id="${link.id}"] .screen-edge`);
  };
  const extra = arrow("settings", "details");
  await expect(arrow("home", "details")).toHaveCSS("display", "inline");
  await expect(extra).toHaveCSS("display", "none");

  await (await app.node("settings")).click();
  await expect(extra).toHaveCSS("display", "inline");
  await page.keyboard.press("Escape");
  await expect(extra).toHaveCSS("display", "none");

  await page.getByRole("button", { name: "Display" }).click();
  await page.getByRole("menuitemradio", { name: "All arrows" }).click();
  await expect(extra).toHaveCSS("display", "inline");
});

test("switching between the simplified and the detailed flow keeps the zoom and the place", async ({ app, page }) => {
  await app.sync((input) => {
    Object.assign(input.screens.find((screen) => screen.key === "settings")!, { parent: "home" });
  });
  const home = await app.screen("home");
  // Far from where the simplified flow has it.
  await app.api("PUT", `/projects/${app.slug}/positions`, [{ screenId: home.id, x: 2400, y: 1700 }]);
  await app.open({ screen: "home" });
  const node = await app.node("home");
  const settings = page.locator(".screen-node", { hasText: "Settings" });
  await settled(node);
  await page.keyboard.press("Escape");
  await expect(app.inspector("Home")).toHaveCount(0);
  const before = await settled(node);

  const stays = async () => {
    const after = await settled(node);
    for (const side of ["x", "y", "width", "height"] as const) expect(Math.abs(after[side] - before[side])).toBeLessThan(1.5);
  };
  await page.getByRole("button", { name: "Simplified" }).click();
  await expect(settings).toHaveCount(0);
  await expect(stays).toPass({ timeout: 4000 });
  // The arrangement arrives in steps, so it still has to hold when all of them are done.
  await page.waitForTimeout(600);
  await stays();
  await page.getByRole("button", { name: "Detailed" }).click();
  await expect(settings).toHaveCount(1);
  await page.waitForTimeout(600);
  await stays();
});
