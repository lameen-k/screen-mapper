import { expect, test } from "./fixture";
import { startServer } from "./server";

test("a server with a token asks for it", async ({ page, problems }) => {
  const server = await startServer({ SCREEN_MAPPER_TOKEN: "a-secret-for-this-test" });
  try {
    await page.goto(server.url);
    const token = page.getByLabel("Access token");
    await token.fill("wrong");
    await token.press("Enter");
    await expect(page.getByText("That token is not correct")).toBeVisible();
    // The browser reports the refused sign-in as an error.
    problems.length = 0;
    await token.fill("a-secret-for-this-test");
    await token.press("Enter");
    await expect(page.getByRole("heading", { name: "See your whole app on one map" })).toBeVisible();
  } finally {
    await page.close();
    await server.stop();
  }
});
