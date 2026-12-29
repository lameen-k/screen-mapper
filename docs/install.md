# Installing Screen Mapper

## Mac

With [Homebrew](https://brew.sh):

```sh
brew install --cask lameen-k/tap/screen-mapper
```

Or download [Screen-Mapper.dmg](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper.dmg).

Closing the window leaves the app in the menu bar, so that your agent can still connect. Choose Quit there to stop it.

## Windows

1. Download [Screen-Mapper-windows-x64.zip](https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper-windows-x64.zip) and unpack it.
2. Run `screen-mapper.exe`. Windows may warn that the program is not signed; choose "More info", then "Run anyway".
3. Open http://127.0.0.1:4747 in your browser.

## Linux

This downloads one program that needs nothing else. On an ARM computer, use `arm64` instead of `x64`.

```sh
curl -L https://github.com/lameen-k/screen-mapper/releases/latest/download/Screen-Mapper-linux-x64.tar.gz | tar xz
./screen-mapper/screen-mapper
```

Then open http://127.0.0.1:4747 in your browser. Press Ctrl+C in the terminal to stop it.

## Docker

For a server:

```sh
docker run -p 4747:4747 -e SCREEN_MAPPER_TOKEN=choose-a-long-secret -v screen-mapper:/data ghcr.io/lameen-k/screen-mapper
```

Put it behind HTTPS before you open it to the internet. Everyone who has the token can see and change everything.

## Update

A new version shows as a line above your projects. Your data stays, and is backed up first when its format changes.

- **Mac:** the app updates itself when you say so.
- **Windows and Linux:** download the program again and replace the old one.
- **Docker:** pull the image and start the container again with the same volume.

## Connect an agent by hand

"Connect an agent" at the top of the app has the steps for many agents. For any other one, add an HTTP MCP server with the address `http://127.0.0.1:4747/mcp`. In a JSON file it usually looks like this:

```json
{ "mcpServers": { "screen-mapper": { "type": "http", "url": "http://127.0.0.1:4747/mcp" } } }
```

If your server has a token, also send the header `Authorization: Bearer <token>`.

Several agents can be connected at once. If you use more than one in a project, keep your rules in `AGENTS.md` and let the files of the others, such as `CLAUDE.md`, only point to it.

To put a missing agent in the list for everyone, see [adding an agent](agents.md). It takes one small file.
