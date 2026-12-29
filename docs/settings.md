# Data and settings

## Your data

Everything is in one folder. Settings in the app shows exactly where:

| System | Folder |
|---|---|
| Mac | `~/Library/Application Support/screen-mapper` |
| Linux | `~/.local/share/screen-mapper` |
| Windows | `%APPDATA%\screen-mapper` |
| Docker | `/data`, which the command in [Installing](install.md#docker) keeps in the volume `screen-mapper` |

**To back up everything,** quit Screen Mapper and copy that folder.

**To back up or move one project,** choose "Export project" in its menu on the first page. "Import project" adds the file as a new project, on the same computer or another one.

## Environment variables

| Variable | What it sets |
|---|---|
| `SCREEN_MAPPER_DATA` | The data folder. The Mac app also has a setting for it |
| `SCREEN_MAPPER_PORT` | The port, 4747 unless you change it |
| `SCREEN_MAPPER_HOST` | The address to listen on, `127.0.0.1` unless you change it. Any other address needs a token |
| `SCREEN_MAPPER_TOKEN` | The secret that people and agents need to get in |
| `SCREEN_MAPPER_UPDATES` | `off` never checks for new versions |
