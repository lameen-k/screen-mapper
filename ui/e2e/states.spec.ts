import { type App, expect, test } from "./fixture";
import { png } from "./image";

/** The welcome screen has a tour inside it. Its order is not alphabetical. */
async function addTour(app: App) {
  await app.sync((input) => {
    Object.assign(input.screens[0], {
      states: [
        { key: "loans", title: "Your loans", trigger: "Tap Next" },
        { key: "books", title: "Your books", trigger: "Tap Next" },
      ],
    });
  });
  await app.upload("welcome", png(20, 90, 160), "iphone", "books");
  await app.upload("welcome", png(160, 90, 20), "iphone", "loans");
}

test("the map says how many states are inside a screen", async ({ app }) => {
  await addTour(app);
  await app.open();
  await expect((await app.node("welcome")).getByTitle("3 states inside this screen")).toBeVisible();
  await expect((await app.node("home")).getByTitle(/states inside/)).toHaveCount(0);
});

test("play steps through the states of a screen in order", async ({ app, page }) => {
  await addTour(app);
  await app.open();
  await page.getByRole("button", { name: "Play the app" }).click();
  const play = page.getByRole("dialog");
  const area = play.getByRole("button", { name: "Tap Sign in, to Sign in" });
  await expect(play).toContainText("1 of 3");
  await expect(area).toBeVisible();

  await play.getByRole("button", { name: "Next state" }).click();
  await expect(play.getByRole("img", { name: "Welcome, Your loans" })).toBeVisible();
  // Play mode is dark inside a light page, so a button under the pointer needs light text as well.
  await expect(play.getByRole("button", { name: "Next state" })).toHaveCSS("color", await play.evaluate((element) => getComputedStyle(element).color));
  // The area was marked on the default screenshot. The way on is in the list instead.
  await expect(area).toHaveCount(0);
  await expect(play.getByRole("button", { name: "Back" })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(play.getByRole("img", { name: "Welcome, Your books" })).toBeVisible();
  await expect(play.getByRole("button", { name: "Next state" })).toBeDisabled();

  await play.getByRole("button", { name: /Tap Sign in/ }).click();
  await expect(play.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  await expect(play.getByRole("button", { name: "Next state" })).toHaveCount(0);
  await play.getByRole("button", { name: "Back" }).click();
  await expect(play).toContainText("3 of 3");
  await play.getByRole("group", { name: "States" }).getByRole("button", { name: "Default" }).click();
  await expect(area).toBeVisible();
});

test("the details show the states, and only the default one has tappable areas", async ({ app }) => {
  await addTour(app);
  await app.open({ screen: "welcome" });
  const details = app.inspector("Welcome");
  const states = details.getByRole("group", { name: "States" }).getByRole("button");
  await expect(states).toHaveText(["Default", "Your loans", "Your books"]);
  const area = details.getByTitle("Tap Sign in → Sign in");
  await expect(area).toBeVisible();
  await states.nth(1).click();
  await expect(details.getByRole("img", { name: "Welcome on iPhone, loans" })).toBeVisible();
  await expect(area).toHaveCount(0);
});
