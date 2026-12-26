# HTTP API

Base URL `http://127.0.0.1:4747`. JSON in and out, camelCase. Types are in `ui/src/api/generated`; the source is `crates/core/src/model.rs`.

`:project` accepts an id or a slug. Every other id is an id. In a `PATCH`, fields you leave out stay unchanged.

Errors: status 400, 401, 403, 404, 409 or 500 with `{"error": "message a person can read"}`.

If the server has a token, send `Authorization: Bearer <token>`. Browsers `POST /api/login` with `{"token"}` once and get a cookie. `GET /api/status` never needs a token and returns `{"version", "authRequired", "authenticated"}`.

| Method and path | Body | Returns |
|---|---|---|
| `GET /api/settings` | | `{"dataFolder", "canOpenDataFolder", "canChangeDataFolder", "links"}` |
| `POST /api/data-folder/open` | | 204. Shows the data folder on the computer the desktop app runs on. 409 from any other server |
| `POST /api/data-folder/change` | | `{"previous"}`: the folder used until now, or null if the person cancelled. Asks the person in windows of the desktop app and answers when they are done. 409 from any other server |
| `GET /api/agents` | | `Agent[]`: the coding agents that have connected, the latest first. At most 20 |
| `GET /api/updates` | | Whether there is a newer version. Asks GitHub first if that was more than a day ago |
| `POST /api/updates/check` | | The same, after asking GitHub now. 502 if that fails |
| `POST /api/updates/install`, `/restart` | | Desktop app only, otherwise 409. Takes no version or address |
| `GET /api/projects` | | `ProjectSummary[]`, most recently updated first |
| `POST /api/projects` | `ProjectInput` (`name` required) | `Project`. Starts with one iPhone target |
| `POST /api/sample` | | `Project`. Adds the sample app with its screenshots |
| `GET /api/projects/:project` | | `ProjectMap` |
| `PATCH /api/projects/:project` | `ProjectInput` | `Project` |
| `DELETE /api/projects/:project` | | 204 |
| `POST /api/projects/:project/targets` | `TargetInput` (`name` required) | `Target` |
| `PATCH`, `DELETE /api/targets/:id` | `TargetInput` | `Target`, 204. The last target cannot be deleted (409) |
| `POST /api/projects/:project/groups` | `GroupInput` (`name` required) | `Group` |
| `PATCH`, `DELETE /api/groups/:id` | `GroupInput` | `Group`, 204. Its screens become ungrouped |
| `POST /api/projects/:project/screens` | `ScreenInput` (`title` required) | `Screen`. `key` is made from the title if missing |
| `PATCH`, `DELETE /api/screens/:id` | `ScreenInput` | `Screen`, 204. Deleting removes its connections and screenshots |
| `PUT /api/projects/:project/positions` | `ScreenPosition[]`. `simplified: true` sets the place in the simplified flow | 204 |
| `POST /api/projects/:project/connections` | `ConnectionInput` (`fromId`, `toId` required) | `Connection` |
| `PATCH`, `DELETE /api/connections/:id` | `ConnectionInput` | `Connection`, 204 |
| `PUT /api/projects/:project/shots?screen=&target=&state=&sourceHash=&by=` | Raw PNG, JPEG or WebP bytes, up to 25 MB | `Shot`. Replaces the one for that screen, target and state. `screen` and `target` accept a key or an id. `state` defaults to `default`. `by` is `agent` unless the interface says `user` |
| `GET /api/projects/:project/shots?screen=&group=&target=&state=&size=full\|thumb` | | A tar archive with these screenshots as `screenshots/screen/target/state.png`. Each choice can be repeated, and leaving one out means all. `group` accepts a key or a name |
| `GET /api/shots/:id/image?size=full\|thumb` | | The image. `thumb` is 480 px wide at most |
| `DELETE /api/shots/:id` | | 204 |
| `POST /api/projects/:project/sync` | `SyncInput` | `SyncReport` |
| `GET /api/projects/:project/export` | | The map as JSON in the `SyncInput` format, sorted so diffs stay small. No images, positions or notes |
| `GET /api/projects/:project/file` | | The whole project as a `.screenmapper` file: data, notes, positions and original screenshots, without the history |
| `POST /api/import` | The bytes of such a file, up to 4 GB | `Project`, always a new one. 400 if the file is damaged or from a newer version |
| `GET /api/projects/:project/changes` | | `Change[]`, newest first. The last 300 are kept |
| `POST /api/projects/:project/undo`, `/redo` | `UndoInput` | The `Change`. Without `changeId`, the latest one a person made. 409 when there is nothing to undo, or later changes depend on it |
| `GET /api/events` | | Server-sent events named `change`, each a `ChangeEvent`. An empty `projectId` means that everything may be different |

Edits made here count as a person's: each field changed on a screen or a target is added to `lockedFields`, and a changed connection becomes `locked`. Edits made over MCP, and `/sync`, count as an agent's.

A connection's `hotspots` are kept by target id, because the same button sits in another place on a tablet. In a `PATCH`, targets you leave out stay unchanged and `null` clears one.

`/mcp` is the MCP endpoint (streamable HTTP).
