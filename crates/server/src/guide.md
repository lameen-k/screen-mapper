# Mapping an app in Screen Mapper

Screen Mapper shows an app's screens as real screenshots, joined by arrows for navigation. You keep the map true to the code. People look at it and edit it.

## First time

1. `list_projects`. If the app is not there, `create_project` with its name and targets (the devices it runs on, such as `iphone` and `android-phone`).
2. Read the app's navigation code and find every screen: routes, tabs, modals and sheets. Look at the whole app before you send anything.
3. `sync_map` with `mode: "full"`, every screen and every connection. Try `dryRun: true` first if you are unsure.
4. Upload a screenshot of each screen and of each of its states (see below).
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
- **What happens inside a screen is a state, not a screen.** See the next section.
- **Same flow on every device.** Use `hiddenOn` for screens a target lacks and `onlyOn` for connections only some targets have.
- **`hotspots`** is the button's place on the screenshot for each target, as fractions from 0 to 1: `{"iphone": {"x": 0.05, "y": 0.85, "w": 0.9, "h": 0.06}}`. Add it when you know it; it makes play mode tappable.

## Screen or state?

Some things happen without leaving a screen: the steps of a tour, tips and coach marks, a small sheet or menu that opens and closes again, a filled in form, empty, loading and error views. List them in the screen's `states`, in the order people meet them:

    {"key": "app-tour", "title": "App tour", "kind": "modal", "parent": "home", "states": [
      {"key": "default", "title": "Welcome"},
      {"key": "books", "title": "Books", "trigger": "Tap Next"},
      {"key": "loans", "title": "Loans", "trigger": "Tap Next"},
      {"key": "skipped", "title": "Skipped", "trigger": "Tap Skip"}
    ]}

The map shows one screen with a count, and people step through its states in play mode. Seven almost equal screens in a row would only make the map harder to read.

To decide, ask these in order:

1. Does it lead to other screens of its own, or can it be opened from several screens? Then it is a **screen**, with `kind` `sheet` or `modal` if it is one.
2. Is it a real step of a journey, such as a paywall, a camera or a checkout? Then it is a **screen**.
3. Does it close back to the same screen, or only change what that screen shows? Then it is a **state**.

- `default` is how the screen first looks. It always exists and comes first; list it only to give it a title.
- Upload one screenshot for each state, with `state=` set to its key. States without one are in `missingScreenshots` as `screen/target/state`.
- `unlistedStates` names screenshots whose state is not in the list. Add them, or people see them in alphabetical order.
- `states` replaces the whole list, so send all of them. Leave the field out to keep the list as it is. Screenshots are never deleted by this.
- Do not draw connections between states. A connection starts from the screen, and its `hotspots` belong to the `default` screenshot; leave them out for a button that only another state shows.
- If a map already has separate screens that should be states, tell the person before you change it. Then add the states, upload their screenshots, and flag the old screens with `mark_removed`.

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

The commands from `screenshot_status` and `get_screenshots` are for a Unix-style shell. Adapt them if yours is different.

To take one: `xcrun simctl io booted screenshot home.png` on an iOS simulator, `adb exec-out screencap -p > home.png` on Android. Use sample data, not real people's details.

## Using the screenshots

The screenshots on the map are there for you too: to see a screen before you change it, to check a design across the app, or for a store page, a README or release notes. `get_screenshots` finds them and gives one command that downloads exactly those:

- One screen: `screens: ["book.detail"]`. Several: more keys. An area of the app: `groups: ["Onboarding"]`. Everything: neither.
- `targets: ["iphone"]` for one device, `states: ["default"]` to leave out the other states.
- `small: true` gives images 480 pixels wide at most. Use it to look around, and the originals to publish or to compare details.

The files arrive as `screenshots/book.detail/iphone/default.png`. Run the command in a temporary folder, so that they do not end up in the app's code, and open only the ones you need. `outdated: true` means that the screen's code changed after the screenshot was taken.

Uploading replaces a screenshot. To compare before and after, download the old one first.

## People's edits

A sync never overwrites what a person changed and never brings back what a person deleted. That covers screens, connections, groups and targets. The reply lists these in `keptUserEdits`. Do not try to get around it. If the code and an edit disagree, tell the person.
