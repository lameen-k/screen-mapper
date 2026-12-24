# Screen Mapper

See your whole mobile app on one map: every screen as a real screenshot, joined by arrows that show how people get from one to the next.

![The flow of a sample hiking app, with its screens grouped by feature](docs/images/flow.png)

Your coding agent builds the map and keeps it true to the code. You look around, tidy up and add notes. It works for any app, whatever it is written in.

- **Zoomable canvas** that stays readable with dozens of screens: feature groups, focus on one screen, and a path finder between any two.
- **One flow, many devices.** Compare the same screen on iPhone, Android and tablet.
- **Knows what is out of date.** Screenshots are flagged when a screen's code changes.
- **Your edits are safe.** An agent's sync never overwrites or deletes your work.
- **See what changed.** History shows on the map what an agent added, changed or removed, and any step can be undone.
- **Easy to share.** Save the map as an image or as one web page that works offline.
- **Yours.** Runs on your computer, keeps data in one folder and sends nothing anywhere.

## Run it

There are no downloads yet, so build it from source. You need [Rust](https://rustup.rs) and [Node](https://nodejs.org) 22 or newer with [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm desktop                        # the desktop app
```

Or without the desktop app:

```sh
pnpm build
./target/release/screen-mapper        # then open http://127.0.0.1:4747
```

To look around with a sample app, run `pnpm demo` while it is running.

### On a server, with Docker

```sh
docker build -t screen-mapper .
docker run -p 4747:4747 -e SCREEN_MAPPER_TOKEN=choose-a-long-secret -v screen-mapper:/data screen-mapper
```

Put it behind HTTPS before you open it to the internet. Everyone who has the token can see and change everything.

## Connect your agent

Any agent that supports MCP over HTTP can connect to `http://127.0.0.1:4747/mcp`. For Claude Code:

```sh
claude mcp add --transport http --scope user screen-mapper http://127.0.0.1:4747/mcp
```

Then, in your app's folder, ask it:

> Map this app in Screen Mapper, with screenshots.

To keep the map current, add a line to the instructions your agent reads in that project, such as `AGENTS.md`: "After changing screens or navigation, update the map in Screen Mapper."

## Contribute

Contributions are welcome, from people and their agents. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Agents find what they need in [AGENTS.md](AGENTS.md).

[MIT license](LICENSE)
