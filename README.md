# Screen Mapper

[![Check](https://github.com/lameen-k/screen-mapper/actions/workflows/check.yml/badge.svg)](https://github.com/lameen-k/screen-mapper/actions/workflows/check.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

See your whole mobile app on one map: every screen as a real screenshot, joined by arrows that show how people get from one to the next.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow-dark.webp">
  <img src="docs/images/flow-light.webp" alt="The flow of a sample hiking app, with its screens grouped by feature">
</picture>

Your coding agent builds the map from your code and keeps it current. You look around, tidy up and add notes. It works for any mobile app, whatever it is written in, because the agent does the reading.

## What it does

- **Stays readable with dozens of screens.** The simplified flow shows the main screens and tucks sheets and dialogs into the screen they belong to. Select a screen to see everything that leads to it and away from it.
- **One flow, many devices.** Compare the same screen on iPhone, Android and tablet.
- **Knows what is out of date.** Screenshots are flagged when a screen's code changes.
- **Your edits are safe.** An agent's sync never overwrites or deletes your work.
- **Shows what changed.** The history points out on the map what an agent added, changed or removed, and any step can be undone.
- **Answers questions.** Find the path between two screens, or click through the app like a prototype.
- **Easy to share.** Save the map as an image, or as one web page that works offline.
- **Private.** It runs on your computer, keeps everything in one folder and never sends your projects anywhere. Once a day it asks GitHub whether there is a new version. That request says nothing about you or your projects.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screen-dark.webp">
  <img src="docs/images/screen-light.webp" alt="One selected screen with its connections, and its details at the side">
</picture>

## Install

> [!NOTE]
> The first release is on its way, so the downloads below do not work yet. Until then, [build it from source](CONTRIBUTING.md#build-it-yourself).

**Mac**, with [Homebrew](https://brew.sh):

```sh
brew install --cask lameen-k/tap/screen-mapper
```

Or download [Screen-Mapper.dmg](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper.dmg). Closing the window leaves the app in the menu bar, so that your agent can still connect; choose Quit there to stop it.

**Linux**: this downloads one program that needs nothing else. On an ARM computer, use `arm64` instead of `x64`.

```sh
curl -L https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper-linux-x64.tar.gz | tar xz
./screen-mapper/screen-mapper
```

Then open http://127.0.0.1:4747 in your browser. Press Ctrl+C in the terminal to stop it.

**Windows**: download [Screen-Mapper-windows-x64.zip](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper-windows-x64.zip), unpack it, run `screen-mapper.exe` and open http://127.0.0.1:4747 in your browser. Windows may warn that the program is not signed; choose "More info", then "Run anyway".

**On a server**, with Docker:

```sh
docker run -p 4747:4747 -e SCREEN_MAPPER_TOKEN=choose-a-long-secret -v screen-mapper:/data ghcr.io/lameen-k/screen-mapper
```

Put it behind HTTPS before you open it to the internet. Everyone who has the token can see and change everything.

**Just looking?** Choose "Open a sample app" on the first page to get the app from the pictures.

## Connect your agent

Screen Mapper works with any coding agent that supports MCP over HTTP, and with several at once. Choose "Connect an agent" at the top of the app: it has the steps for Claude Code, Codex, Cursor, VS Code, OpenCode and many others, and says when yours has connected. Is yours missing? [Adding it](docs/agents.md) takes one small file.

For any other agent, add an HTTP MCP server with the address `http://127.0.0.1:4747/mcp`. In a JSON file it usually looks like this:

```json
{ "mcpServers": { "screen-mapper": { "type": "http", "url": "http://127.0.0.1:4747/mcp" } } }
```

If your server has a token, also send the header `Authorization: Bearer <token>`.

**To keep the map up to date,** ask your agent this once, in your app's folder:

> Add this rule to the instructions file that coding agents read in this project, such as AGENTS.md: at the end of a task that changed screens or navigation, update the map and its screenshots in Screen Mapper.

If you use several agents in one project, keep your rules in `AGENTS.md` and let the files of the others, such as `CLAUDE.md`, only point to it.

## What to ask your agent

Ask in your app's folder. The agent gets its instructions from Screen Mapper itself, so a sentence is enough:

| To | Ask |
|---|---|
| Map an app | Map every screen of this app in Screen Mapper, with screenshots. |
| Update the map after a change | I changed the checkout. Update its screens and screenshots in Screen Mapper. |
| Replace old screenshots | Which screenshots in Screen Mapper are outdated? Take those again. |
| Add empty and error views | Add the empty and error states of the main screens to Screen Mapper. |
| Understand an app | Using Screen Mapper, explain how someone gets from sign-in to paying. |
| Review the design | Get the Onboarding screenshots from Screen Mapper and tell me what looks inconsistent. |
| Use the images | Get the five most important screens from Screen Mapper for our store page. |

To take screenshots, the agent must be able to run your app, for example in a simulator.

When an agent updates the map, it never deletes screens, overwrites your edits or changes your notes. A screen that is gone from the app is marked as removed, and you decide what happens to it.

## Good to know

- **To back up or move a project,** choose "Export project" in its menu on the first page. "Import project" adds the file as a new project, on the same computer or another one.
- **Your data** is in `~/Library/Application Support/screen-mapper` on a Mac, `~/.local/share/screen-mapper` on Linux and `%APPDATA%\screen-mapper` on Windows. Settings shows the exact folder. To back up everything at once, quit Screen Mapper and copy that folder.
- **Settings** are environment variables: `SCREEN_MAPPER_DATA` (folder; the Mac app also has a setting for it), `SCREEN_MAPPER_PORT`, `SCREEN_MAPPER_HOST`, `SCREEN_MAPPER_TOKEN` and `SCREEN_MAPPER_UPDATES` (`off` never checks for new versions).
- **New versions** show as a line above your projects. The Mac app updates itself when you say so. On Linux and Windows, download the program again and replace the old one. With Docker, pull the image and start the container again with the same volume. Your data stays, and is backed up first when its format changes.
- **Other tools** can use the [HTTP API](docs/api.md).
- **It is young.** Expect rough edges, and please [report them](https://github.com/lameen-k/screen-mapper/issues). See the [roadmap](docs/roadmap.md) for what is next.

## Contribute

Contributions are welcome, from people and their agents. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Agents find what they need in [AGENTS.md](AGENTS.md), and [docs](docs/architecture.md) explains how it works.

[MIT license](LICENSE)
