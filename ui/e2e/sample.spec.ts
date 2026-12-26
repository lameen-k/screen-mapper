import { expect, test } from "./fixture";
import { startServer } from "./server";

test("the first page opens a sample app", async ({ page }) => {
  const server = await startServer();
  try {
    await page.goto(server.url);
    await page.getByRole("button", { name: "Open a sample app" }).click();
    await expect(page).toHaveURL(/\/p\/trailhead\/flow/, { timeout: 20_000 });
    await expect(page.locator(".react-flow__node-screen").first()).toBeVisible();
    await page.getByRole("button", { name: "All projects" }).click();
    await expect(page.getByText("48 screens · 3 targets")).toBeVisible();
  } finally {
    await page.close();
    await server.stop();
  }
});
