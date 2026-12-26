# What earlier versions made

One folder for each version, with what that version really made. The tests of every later version use them, so that an update never costs people their maps or stops their agents.

| In the folder | What the tests do with it |
|---|---|
| `data/` | Open it as an update would, and compare everything in it with `expected.json`. Then undo, redo, sync and add a screenshot |
| `project.screenmapper` | Import it, and compare it with the project in `data/` |
| `tools.json` | Check that agents can still call every tool in the way it was described to them |

`early` is from before the first release, with an older database format. It has no project file and no tools.

**When a test here fails,** change the code, not these files: people have data like this. A new field needs a default, a new table needs a migration, and a tool can get new optional arguments but must keep the old ones.

**For a new version,** `pnpm keep-version` makes the folder. It refuses to touch a version that is released. Until then, run it again if you changed something on purpose. See [docs/releasing.md](../docs/releasing.md).
