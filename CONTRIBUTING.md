# Contributing

## Set up

You need [Rust](https://rustup.rs) (stable), [Node](https://nodejs.org) 22 or newer, and [pnpm](https://pnpm.io). If you only have npm, run `npm install --global pnpm` once. Please do not install the project itself with npm: it does not read our workspace or lockfile, so parts would be missing.

```sh
pnpm install
pnpm dev     # server on :4747, interface with hot reload on :4748
pnpm demo    # in another terminal: adds a sample app
```

`pnpm dev` uses the same data folder and port as the installed app. Quit the app first, and set `SCREEN_MAPPER_DATA` to another folder to keep your own maps out of it.

The Mac app is developed on macOS. On Linux, `pnpm check` needs the [libraries Tauri uses](https://tauri.app/start/prerequisites/); without them, check your change with `cargo test -p screenmapper-core -p screenmapper-server` and `pnpm check:ui`.

## Send a change

1. Read [AGENTS.md](AGENTS.md). It covers the layout, commands and the rules that must hold, for people as well as agents.
2. Look at the [roadmap](docs/roadmap.md) and the [decisions](docs/decisions/). For anything large, open an issue first.
3. Make one change per pull request, with a test for new behaviour.
4. Update the docs in the same pull request if behaviour changed.
5. Run `pnpm check`. For interface changes, also run `pnpm e2e`.

Working with a coding agent is fine. You are responsible for what you submit, so read it and try it first.

Found a security problem? See [SECURITY.md](SECURITY.md). Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
