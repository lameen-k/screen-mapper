import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixture";

const nasty = `</script><img src=x onerror="document.title='broken'">`;

async function share(page: Page, choice: RegExp) {
  await page.getByRole("button", { name: "Share" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: choice }).click()]);
  return { name: file.suggestedFilename(), path: await file.path() };
}

test("the shared page works on its own, and text in it is only text", async ({ app, page, context }) => {
  await app.sync((input) => {
    input.screens[0].title = nasty;
    input.connections[0].trigger = nasty;
  });
  await app.api("PATCH", `/screens/${(await app.screen("home")).id}`, { notes: "Private note", route: "/private-route" });
  await app.open();
  const file = await share(page, /^Web page/);
  expect(file.name).toBe(`${app.slug}-iphone.html`);
  const html = await readFile(file.path, "utf8");
  expect(html).not.toContain("Private note");
  expect(html).not.toContain("private-route");

  const shared = await context.newPage();
  const requests: string[] = [];
  const errors: string[] = [];
  shared.on("request", (request) => !request.url().startsWith("data:") && requests.push(request.url()));
  shared.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await context.setOffline(true);
  await shared.setContent(html);
  await expect(shared).toHaveTitle("Sample app");
  await shared.getByRole("button", { name: nasty, exact: true }).click();
  const details = shared.getByRole("complementary", { name: "Selected screen" });
  await expect(details.getByRole("heading", { name: nasty })).toBeVisible();
  await expect(details.getByRole("img")).toHaveCount(0);
  await details.getByRole("button", { name: /^Sign in/ }).click();
  await expect(details.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await shared.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await expect(shared).toHaveTitle("Sample app");
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test("the image shows the screenshots", async ({ app, page }) => {
  await app.open();
  const file = await share(page, /^Image/);
  expect(file.name).toBe(`${app.slug}-iphone.png`);
  const data = (await readFile(file.path)).toString("base64");
  // The first screenshot is one colour that nothing else in the picture has.
  const found = await page.evaluate(async (source) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (Math.abs(pixels[i]) < 12 && Math.abs(pixels[i + 1] - 120) < 12 && Math.abs(pixels[i + 2] - 200) < 12) count += 1;
    }
    return { count, width: canvas.width };
  }, data);
  expect(found.width).toBeGreaterThan(1000);
  expect(found.count).toBeGreaterThan(50_000);
});

test("the map can be saved as JSON", async ({ app, page }) => {
  await app.open();
  const file = await share(page, /^Map as JSON/);
  expect(file.name).toBe(`${app.slug}.json`);
  expect(JSON.parse(await readFile(file.path, "utf8")).screens).toHaveLength(5);
});
