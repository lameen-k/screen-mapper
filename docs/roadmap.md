# Roadmap

Update this file together with the change that alters the status of something.

## Done

- Core: projects, targets, groups, screens, connections, screenshots with states
- States: what happens inside a screen, in order, on the map and in play mode
- Sync that keeps people's edits, flags removed screens and finds outdated screenshots
- HTTP API, live updates and MCP server
- Interface: flow canvas, site map, comparison, path finder, play mode, editing
- Desktop app that keeps the server running in the menu bar
- Undo and redo, and a history that shows on the map what an agent changed
- A simplified flow with only the main screens, beside the detailed one
- Only the main arrows until a screen is selected, or all of them
- Sharing a map as an image, an offline web page or JSON
- Interface tests in Chromium and WebKit
- Exporting a project to one file, and importing it
- Settings, with where the data is, and another data folder in the desktop app
- A list of the agents that have connected, and a sign that connecting one worked
- A notice about new versions, and a Mac app that updates itself
- Access token for hosted use
- A sample app that opens from the first page

## Next

- First release, following [releasing.md](releasing.md). The whole workflow has not run yet
- Homebrew: a cask for the Mac app in `lameen-k/homebrew-tap`, once there is a release to point at
- Zooming in with 100 screens: a few frames in WebKit still take up to 60 ms

## Later

- Separate accounts and per-project access for teams

## Not planned

- Drawing or designing screens. Screen Mapper shows apps that exist.
- Reading an app's source code itself. The agent does that, which is why any language works.
