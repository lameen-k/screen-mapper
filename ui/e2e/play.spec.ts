import { expect, test } from "./fixture";

test("play follows taps, goes back and starts again", async ({ app, page }) => {
  await app.open();
  await page.getByRole("button", { name: "Play the app" }).click();
  const play = page.getByRole("dialog");
  const at = (title: string) => expect(play.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await at("Welcome");
  await expect(play.getByRole("button", { name: "Back" })).toBeDisabled();
  await play.getByRole("button", { name: "Tap Sign in, to Sign in" }).click();
  await at("Sign in");
  await play.getByRole("button", { name: /Tap Continue/ }).click();
  await at("Home");
  await play.getByRole("button", { name: "Back" }).click();
  await at("Sign in");
  await play.getByRole("button", { name: /Tap Continue/ }).click();
  await play.getByRole("button", { name: "Restart" }).click();
  await at("Welcome");
  await play.getByRole("button", { name: "Tap Sign in, to Sign in" }).click();
  await page.keyboard.press("Escape");
  await expect(play).toHaveCount(0);
  await expect(app.inspector("Sign in")).toBeVisible();
});
