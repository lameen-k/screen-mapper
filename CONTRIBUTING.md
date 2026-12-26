# Contributing

## Set up

You need:

- [Rust](https://rustup.rs), the current stable version
- [Node](https://nodejs.org) 22 or newer
- [pnpm](https://pnpm.io). If you only have npm, which comes with Node, run `npm install --global pnpm` once. Please do not install the project itself with npm: it does not read our workspace or lockfile, so parts would be missing.
- A C compiler, for the database: `xcode-select --install` on a Mac, `build-essential` or `gcc` on Linux. On Windows, the Rust installer offers the Visual Studio build tools.

```sh
pnpm install
pnpm dev     # then open http://127.0.0.1:4758; changes to the interface show at once
pnpm demo    # in another terminal: adds a sample app
```

Development is separate from an installed Screen Mapper, so both can run at once and your own maps are never touched. `pnpm dev` and `pnpm desktop` keep their maps in `data/` in this folder; delete it to start fresh. To let an agent talk to the development server:

```sh
claude mcp add --transport http screen-mapper-dev http://127.0.0.1:4757/mcp
```

The Mac app is developed on macOS. On Linux, `pnpm check` needs the [libraries Tauri uses](https://tauri.app/start/prerequisites/); without them, check your change with `cargo test -p screenmapper-core -p screenmapper-server` and `pnpm check:ui`.

## Build it yourself

```sh
git clone https://github.com/lameen-k/screen-mapper.git
cd screen-mapper
pnpm install
```

- **Mac app:** `pnpm desktop:build`, then `open "target/release/bundle/macos/Screen Mapper.app"`. Drag it to Applications to keep it.
- **Program for any system:** `pnpm build`, then run `target/release/screen-mapper` and open http://127.0.0.1:4747.
- **Docker image:** `docker build -t screen-mapper .`

## Add a coding agent

A good first change: the steps to connect an agent are one small file in `agents/`. See [docs/agents.md](docs/agents.md).

## Send a change

1. Read [AGENTS.md](AGENTS.md). It covers the layout, commands and the rules that must hold, for people as well as agents.
2. Look at the [roadmap](docs/roadmap.md) and the [decisions](docs/decisions/). For anything large, open an issue first.
3. Make one change per pull request, with a test for new behaviour.
4. Update the docs in the same pull request if behaviour changed.
5. Run `pnpm check`. For interface changes, also run `pnpm e2e`.

Working with a coding agent is fine. You are responsible for what you submit, so read it and try it first.

Found a security problem? See [SECURITY.md](SECURITY.md). Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
