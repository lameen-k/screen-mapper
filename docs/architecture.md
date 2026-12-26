# Architecture

```
coding agent ───MCP──▶ ┌────────────────────┐
curl, scripts ──HTTP─▶ │  crates/server     │──▶ crates/core ──▶ SQLite + images/
browser or Tauri ────▶ │  API, /mcp, web UI │
        ▲              └─────────┬──────────┘
        └── server-sent events ──┘ after every change
```

The same server runs in three places: the `screen-mapper` program, Docker, and inside the desktop app. The UI always talks to it over HTTP, so there is one code path to test.

## Data

A **project** is one app. It has **targets** (iPhone, Android tablet), **groups** (Onboarding, Settings), **screens** and **connections**. A **shot** is one screenshot: a screen, on a target, in a state such as `default` or `empty`. A screen lists its **states** in the order people meet them, each with a title and what leads to it. Screenshots in a state that is not listed still show, after the others.

Everything is in one folder: `screen-mapper.db` and `images/`. The default is `~/Library/Application Support/screen-mapper` on a Mac, `~/.local/share/screen-mapper` on Linux and `%APPDATA%\screen-mapper` on Windows; set `SCREEN_MAPPER_DATA` to change it. Copy the folder to back it up. The Settings page shows where it is. Only the desktop app can open or change it (`crates/server/src/desktop.rs`), because any other server may be on another computer. A folder chosen there is kept in `settings.json` in the app's configuration folder.

To move one project, **export** it (`crates/core/src/archive.rs`). The file is a zip with `project.json` and the original screenshots. An import checks everything in it, gives every item a new id and adds it as a new project.

The **sample app** is part of the program: a map and its screenshots in `crates/core/sample`. After changing `scripts/demo`, make them again with `node scripts/demo/render.mjs`.

## Agents

Agents do not stay connected: MCP runs without sessions, so that they survive a restart of the server. `crates/core/src/agents.rs` keeps the name an agent gives when it connects and the time of its last request. The files in `agents/` give the names for people. Many agents give no name with later requests, so those are matched by their `User-Agent`, and only when one known agent has it. The interface says "Active now" for two minutes after a request.

## Updates

`crates/server/src/updates.rs` finds out about new versions and keeps track of an update, so the interface and the Mac menu always say the same. The desktop app installs it with Tauri's updater. When a new version changes the format of the database, `Store::open` first keeps a copy in `backups/`.

## Sync

The agent sends the screens and connections it found. The core compares them with what is stored, by key:

- New items are added and changed fields are updated, except those a person edited.
- Screens, connections, groups and targets that a person deleted stay deleted, and the report says so.
- With `mode: full`, items that were not sent are flagged as removed. With `partial`, nothing is.
- An item that was flagged and is sent again is restored.
- The report lists what changed, which screenshots are missing, and which are outdated.

**Outdated screenshots.** The server cannot see the app's code, and in Docker it never could. So the agent sends a `sourceHash` for each screen, and each shot remembers the hash it was taken with. When they differ, the shot is stale.

## History

Every edit compares the project before and after and stores the items that differ (`crates/core/src/history.rs`). That one record serves undo, redo and showing what an agent changed. It covers the project's own name and description too. Undo puts back only the fields that edit changed, so a later sync of other fields survives, and it refuses if the result would point at something that is gone.

An agent's uploads within ten minutes of each other are one step. Files of replaced and deleted screenshots stay until the last change that needs them is forgotten. Deleting a whole project cannot be undone.

## Canvas

React Flow draws, ELK lays out. Screens with a stored position stay there; the rest are laid out by group. Zoom decides detail: groups, then thumbnails, then full screenshots with labels.

The **simplified flow** leaves out details, such as sheets and confirmations (`ui/src/logic/simplify.ts`). Where a path runs through hidden screens, one arrow stands for it. A screen's `level` overrides the automatic choice, and each flow has its own positions. Switching between them keeps the zoom, and the screen being looked at stays in place.

By default only **main arrows** are drawn: one into each screen, from its parent or else along the shortest way from the start (`ui/src/logic/main-arrows.ts`). Selecting a screen shows its other arrows. The Display menu can show all of them.

WebKit draws a layer with `will-change: transform` once at normal size and stretches it. That makes moving around fast but blurs anything enlarged, so the canvas is only a layer up to 100% zoom.
