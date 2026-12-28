# Working on Screen Mapper

Instructions for coding agents and people. `CLAUDE.md` points here; keep this the only copy.

Screen Mapper shows a mobile app's screens as real screenshots on a zoomable canvas, joined by arrows for navigation. A coding agent fills the map over MCP; people can edit everything by hand. **The purpose is readability**: an app with 40+ screens must stay easy to follow. Judge every feature by that.

Read next: [docs/architecture.md](docs/architecture.md), [docs/api.md](docs/api.md), [docs/decisions/](docs/decisions/) (why things are the way they are) and [docs/roadmap.md](docs/roadmap.md) (what is done and what is next).

## Layout

| Path | What it is |
|---|---|
| `crates/core` | Data model, SQLite storage, sync. No HTTP and no UI |
| `crates/server` | HTTP API, MCP server, serves the built UI. Library plus the `screen-mapper` program |
| `apps/desktop` | Tauri app. A thin shell that runs `crates/server` in-process |
| `agents` | The steps to connect each coding agent, one file each. See `docs/agents.md` |
| `compatibility` | What earlier versions made, for tests to open. See its README |
| `ui` | React and TypeScript interface |
| `ui/src/api/generated` | TypeScript types generated from `crates/core/src/model.rs`. Never edit by hand |

## Commands

Needs Rust (stable) and Node with pnpm. Always use pnpm.

```sh
pnpm install
pnpm dev            # server on :4757 and UI with hot reload on :4758
pnpm demo           # fill the development server with a 48-screen sample app
pnpm check          # everything CI runs: format, lint, types, tests
pnpm e2e            # interface tests in Chromium and WebKit
pnpm demo:build     # build the online demo into ui/dist-demo, see docs/demo.md
pnpm types          # regenerate TypeScript types after changing model.rs
pnpm keep-version   # keep what this version makes, before a release
pnpm build          # UI, then the single server program in target/release
pnpm desktop        # run the desktop app as "Screen Mapper Dev"
pnpm desktop:build  # build Screen Mapper.app into target/release/bundle/macos
```

Development keeps its maps in `data/` in this folder and uses its own ports, so it never touches the maps of an installed Screen Mapper. Keep it that way: never start a development build on the real data folder.

## Rules that must hold

1. **People win over agents.** A sync never changes a field listed in `lockedFields`, a locked connection, notes, or a screen's position.
2. **A sync never deletes.** Missing items become `lifecycle: removed` for a person to decide.
3. **Screens are matched by `key`,** never by title.
4. **One shared flow per project.** Targets differ through `hiddenTargetIds`, a connection's `targetIds`, and their own screenshots. Never copy the flow per target.
5. **Logic lives in `crates/core`.** The HTTP API and MCP tools are thin wrappers, so both behave the same.
6. **Images never travel through MCP messages.** Agents upload files over HTTP.
7. **Safe by default.** The server binds to 127.0.0.1 and checks the Host and Origin headers. Listening on any other address requires a token.
8. **Every edit can be undone.** Change items only through `Store::edit`, which records history. Do not delete screenshot files yourself; history does it.
9. **An update breaks nothing.** Data, exported projects and tool calls of every released version keep working.

Rules 1 to 3 and 8 have tests in `crates/core/src/tests.rs`. Rule 9 is tested with the files in `compatibility`. If one fails, fix the code, not the test or the files.

## Changing things

- `model.rs` is the contract. After changing it, run `pnpm types` and commit the result.
- A new field in `model.rs` needs `#[serde(default)]`, or older data does not open. MCP tools can get new optional arguments, but keep the old ones.
- Database changes: add a new migration at the end of `MIGRATIONS` in `store.rs`. Never edit an old one.
- Behaviour changes update the matching doc in the same pull request. A choice that closes off alternatives gets a file in `docs/decisions/`.
- Changes to MCP tools also update `crates/server/src/guide.md`, which is what agents *using* Screen Mapper read.
- Add what users will notice to `CHANGELOG.md`, under Unreleased. Releases follow [docs/releasing.md](docs/releasing.md).
- Run `pnpm check` before you say something is done. For UI changes, also run `pnpm e2e` (once before that: `pnpm --filter ui exec playwright install chromium webkit`) and look at it with the demo data, in light and dark.

## Style

- Plain words in the interface: "screen", "group", "target", "connection". Sentence case.
- Rust: `cargo fmt`, no clippy warnings, no `unwrap` outside tests.
- UI: a control that changes something gets `{...appOnly}`, so that the online demo shows it disabled.
- UI: components in `ui/src/components/ui` come from shadcn; build from them. Colours come from the tokens in `ui/src/tokens.css`.
