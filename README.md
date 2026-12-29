# Screen Mapper

[![Check](https://github.com/lameen-k/screen-mapper/actions/workflows/check.yml/badge.svg)](https://github.com/lameen-k/screen-mapper/actions/workflows/check.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

See your whole mobile app on one map: every screen as a real screenshot, joined by arrows that show how people get from one to the next.

[Online demo](https://screenmapper.lameen.co) · [Install](#install) · [Connect your agent](#connect-your-agent) · [Use it](#use-it)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow-dark.webp">
  <img src="docs/images/flow-light.webp" alt="The flow of a sample hiking app, with its screens grouped by feature">
</picture>

Your coding agent builds the map from your code and keeps it current. You look around, tidy up and add notes. It works for any mobile app, whatever it is written in, because the agent does the reading.

## What it does

- **Stays readable with dozens of screens.** The simplified flow shows only the main screens. Select one to see what leads to it and away from it.
- **Compares devices.** See the same screen on iPhone, Android and tablet.
- **Knows what is out of date.** Screenshots are flagged when a screen's code changes.
- **Keeps your edits.** An agent never deletes a screen or overwrites your work. When a screen is gone from the app, it is marked and you decide. The history shows what it changed, and any step can be undone.
- **Lets you follow the flow.** Find the path between two screens, or click through the app like a prototype.
- **Shares the map** as an image, or as one web page that works offline.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screen-dark.webp">
  <img src="docs/images/screen-light.webp" alt="One selected screen with its connections, and its details at the side">
</picture>

## Install

On a Mac, with [Homebrew](https://brew.sh):

```sh
brew install --cask lameen-k/tap/screen-mapper
```

Or download [Screen-Mapper.dmg](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper.dmg). For other systems:

| System | Get | |
|---|---|---|
| Windows | [Screen-Mapper-windows-x64.zip](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper-windows-x64.zip) | [How to start it](docs/install.md#windows) |
| Linux | [x64](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper-linux-x64.tar.gz) or [arm64](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper-linux-arm64.tar.gz) | [How to start it](docs/install.md#linux) |
| A server | Docker image | [How to run it](docs/install.md#docker) |

To look around first, choose "Open a sample app" on the first page.

## Connect your agent

Choose "Connect an agent" at the top of the app. It has the steps for Claude Code, Codex, Cursor, VS Code, OpenCode and many others, and says when yours has connected.

Any other agent that supports MCP over HTTP works too, with the address `http://127.0.0.1:4747/mcp`. See [connecting an agent by hand](docs/install.md#connect-an-agent-by-hand).

## Use it

Ask your agent in your app's folder. It gets its instructions from Screen Mapper, so a sentence is enough:

| To | Ask |
|---|---|
| Map an app | Map every screen of this app in Screen Mapper, with screenshots. |
| Update the map after a change | I changed the checkout. Update its screens and screenshots in Screen Mapper. |
| Replace old screenshots | Which screenshots in Screen Mapper are outdated? Take those again. |
| Understand an app | Using Screen Mapper, explain how someone gets from sign-in to paying. |

It can also add empty and error states, review the design, or pick screenshots for a store page. To take screenshots, the agent must be able to run your app, for example in a simulator.

To keep the map up to date, ask this once:

> Add this rule to the instructions file that coding agents read in this project, such as AGENTS.md: at the end of a task that changed screens or navigation, update the map and its screenshots in Screen Mapper.

## Your data

Screen Mapper runs on your computer, keeps everything in one folder and never sends your projects anywhere. Once a day it asks GitHub whether there is a new version, which says nothing about you or your projects and [can be turned off](docs/settings.md#environment-variables). See also [where your data is and how to back it up](docs/settings.md#your-data).

## Contribute

Screen Mapper is young. Expect rough edges, and please [report them](https://github.com/lameen-k/screen-mapper/issues). The [roadmap](docs/roadmap.md) says what is next.

Contributions are welcome, from people and their agents. Start with [CONTRIBUTING.md](CONTRIBUTING.md), or [AGENTS.md](AGENTS.md) for agents. The docs explain [how it works](docs/architecture.md) and the [HTTP API](docs/api.md) for other tools.

[MIT license](LICENSE)
