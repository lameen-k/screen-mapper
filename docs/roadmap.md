# Roadmap

Update this file in the pull request that changes the status of something.

## Done

- Core: projects, targets, groups, screens, connections, screenshots with states
- Sync that keeps people's edits, flags removed screens and finds outdated screenshots
- HTTP API, live updates and MCP server
- Interface: flow canvas, site map, comparison, path finder, play mode, editing
- Desktop app that keeps the server running in the menu bar
- Undo and redo, and a history that shows on the map what an agent changed
- A simplified flow with only the main screens, beside the detailed one
- Only the main arrows until a screen is selected, or all of them
- Sharing a map as an image, an offline web page or JSON
- Interface tests in Chromium and WebKit
- Access token for hosted use

## Next

- Try the Dockerfile: it is written, but has not been built yet
- Zooming in with 100 screens: a few frames in WebKit still take up to 60 ms
- First release. The workflow is written but has never run: it builds the Mac app and the Docker image from a tag. Signing needs Apple secrets
- Homebrew: a tap with a formula for the server program and a cask for the Mac app, once there is a release to point at

## Later

- Separate accounts and per-project access for teams

## Not planned

- Drawing or designing screens. Screen Mapper shows apps that exist.
- Reading an app's source code itself. The agent does that, which is why any language works.
