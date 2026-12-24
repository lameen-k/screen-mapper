# Mapping an app in Screen Mapper

Screen Mapper shows an app's screens as real screenshots, joined by arrows for navigation. You keep the map true to the code. People look at it and edit it.

## First time

1. `list_projects`. If the app is not there, `create_project` with its name and targets (the devices it runs on, such as `iphone` and `android-phone`).
2. Read the app's navigation code and find every screen: routes, tabs, modals and sheets. Look at the whole app before you send anything.
3. `sync_map` with `mode: "full"`, every screen and every connection. Try `dryRun: true` first if you are unsure.
4. Upload a screenshot of each screen (see below).
5. `screenshot_status` shows what is still missing.

## When the app changes

Call `sync_map` with `mode: "partial"` and only what is new or different. Include a new `sourceHash` for each screen whose code changed. The reply lists outdated ones in `staleScreenshots`: take those again. If you deleted a screen from the app, call `mark_removed`.

## Good maps

- **Keys are permanent.** Use dotted lowercase names from the code: `auth.sign-in`, `settings.profile`. Never change a key because a title changed.
- **Groups** are what a person would call the areas of the app: Onboarding, Trips, Settings. A typical app has 4 to 10; a small one has fewer.
- **`parent`** builds the site map: what contains what. Tab screens have no parent.
- **The simplified flow** shows only main screens, so that a large app can be understood at a glance. It works by itself when `kind` and `parent` are right: a `sheet` or `modal` with a parent is a detail and is tucked into that parent, unless a main screen lives inside it. Everything else is a main screen. So give every sheet, dialog, picker and confirmation its true kind and the screen it opens from as `parent`.
- **`level`** corrects that choice; leave it out otherwise. Use `main` for a sheet or modal that is a real step of a journey, such as a paywall, a camera or a checkout. Use `detail` for a full screen that hardly matters to the flow, such as a licence list. Test: would a person name it when explaining the app in two minutes?
- **Main arrows.** The map draws one arrow into each screen until someone selects a screen: the one from its `parent`, or else the shortest way from the `isEntry` screen. So set `parent` to the screen people normally come from, and mark the entry screen.
- **Connections** are what people do. Write `trigger` as an action: "Tap Sign in", "Swipe a row", "After payment". One connection per action.
- **Kinds.** `push` is ordinary navigation, `modal` opens a modal or a sheet, `replace` cannot be undone (after signing in), `tab` switches tabs. Leave out ordinary back and close buttons. Do list an action that closes more than one screen, such as confirming a delete that returns to the list.
- **Set `isEntry`** on the first screen people see.
- **States are not screens.** Upload empty, loading and error versions as states of the same screen.
- **Same flow on every device.** Use `hiddenOn` for screens a target lacks and `onlyOn` for connections only some targets have.
- **`hotspots`** is the button's place on the screenshot for each target, as fractions from 0 to 1: `{"iphone": {"x": 0.05, "y": 0.85, "w": 0.9, "h": 0.06}}`. Add it when you know it; it makes play mode tappable.

## Outdated screenshots

Send `sourceFiles` and a `sourceHash` for each screen. The hash can be anything that changes when those files do, for example:

    cat src/Home.tsx src/TrailCard.tsx | git hash-object --stdin

Each screenshot remembers the hash it was taken with, so Screen Mapper can tell when it is old. Sync the new hash before you upload.

If you are mapping from a description and have no code, leave out `route`, `sourceFiles` and `sourceHash`.

## Uploading screenshots

Images are uploaded over HTTP, never through MCP. `screenshot_status` gives the exact command for this server, with the right address and, if one is needed, the token header. It looks like this:

    curl -sf -X PUT --data-binary @home.png \
      "http://127.0.0.1:4747/api/projects/my-app/shots?screen=home&target=iphone&state=default"

PNG, JPEG and WebP work, up to 25 MB. Uploading again replaces the old one. If the command includes a token header and `SCREEN_MAPPER_TOKEN` is not set, ask the person to set it; do not ask them to paste the token.

To take one: `xcrun simctl io booted screenshot home.png` on an iOS simulator, `adb exec-out screencap -p > home.png` on Android. Use sample data, not real people's details.

## People's edits

A sync never overwrites what a person changed and never brings back what a person deleted. The reply lists these in `keptUserEdits`. Do not try to get around it. If the code and an edit disagree, tell the person.
