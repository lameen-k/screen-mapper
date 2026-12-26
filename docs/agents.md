# Adding an agent

The window "Connect an agent" offers one agent for each file in [`agents/`](../agents). To add one, copy a file that is similar, name it after the agent, and change it. Nothing else is needed: the list, the search and the tests pick it up.

An agent that is set up with a command, such as `agents/codex.json`:

```json
{
  "name": "My Agent",
  "documentation": "https://example.com/docs/mcp",
  "checked": "2026-12",
  "tested": true,
  "reportsAs": ["my-agent"],
  "command": "my-agent mcp add screen-mapper --url {url}",
  "tokenOption": " --header \"Authorization: Bearer <token>\""
}
```

An agent that is set up in a file has `file` and `content` in place of the last two, as in `agents/cursor.json`.

| Field | |
|---|---|
| `name` | As its makers write it |
| `documentation` | The official page that these steps come from |
| `checked` | The month you compared them with that page |
| `tested` | `true` only if you really connected it. Following the documentation is fine too, but then say `false` |
| `command` | One line for a terminal. It should add Screen Mapper for all projects, not only the current folder |
| `tokenOption` | Added to the end of the command when the server has a token |
| `file`, `content` | Where to add it, and what. JSON as it is, anything else as a list of lines |
| `reportsAs` | Optional. What it calls itself when it connects: the `name` in `GET /api/agents`. The list of agents then shows `name` |
| `alsoKnownAs` | Optional. Other names to find it by |
| `note`, `tokenNote` | Optional. One sentence below the steps, and one only for servers with a token |

`{url}` becomes the address of the server. People replace `<token>` themselves. In `content`, `headers` and lines with `<token>` are left out when the server has no token.

Run `pnpm check:ui`, which checks every file, and look at it with `pnpm dev`.

Steps change over time. Before a release, compare the ones with the oldest `checked` with their documentation.
