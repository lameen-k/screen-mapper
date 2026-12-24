import type { Locator } from "@playwright/test";
import { expect, test } from "./fixture";

test("sidebar, canvas and inspector work with the keyboard alone", async ({ app, page, browserName }) => {
  // Safari on a Mac only stops at buttons when Option is held.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  const tabTo = async (target: Locator, most = 60) => {
    for (let i = 0; i < most; i += 1) {
      await page.keyboard.press(tab);
      if (await target.evaluate((element) => element === document.activeElement).catch(() => false)) return;
    }
    throw new Error(`Could not reach ${target} with the keyboard`);
  };
  await app.open();

  await tabTo(app.row("Welcome"));
  await expect(app.row("Welcome")).toHaveCSS("outline-style", /solid|auto/);
  await page.keyboard.press("Enter");
  await expect(app.inspector("Welcome")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(app.inspector("Sign in")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(app.inspector("Home")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(app.inspector("Sign in")).toBeVisible();
  await expect(await app.node("sign-in")).toBeInViewport({ ratio: 1 });

  const description = app.inspector("Sign in").getByLabel("Description");
  await tabTo(description);
  await page.keyboard.type("With email");
  await page.keyboard.press(tab);
  await expect.poll(async () => (await app.screen("sign-in")).description).toBe("With email");

  // In a field, Escape only gives up what was typed. Anywhere else it closes the inspector.
  await app.row("Sign in").focus();
  await page.keyboard.press("Escape");
  await expect(app.inspector("Sign in")).toHaveCount(0);
});
