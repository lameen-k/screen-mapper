# 013: Later versions are tested with what earlier ones really made

**Choice.** Each release adds a folder to `compatibility/`: a small data folder, an exported project and the descriptions of its MCP tools, all made by that version. The tests open, import and compare every one of them. Nothing that a released version made or was told may stop working: new fields get a default, new tables a migration, and tools only get new optional arguments.

**Why.** The Mac app updates itself, so a mistake here would reach people's maps before anyone saw it. A test that imitates old data with today's code misses what we did not think of. Agents keep tool descriptions for a whole session, and people write them into their own instructions.

**Cost.** About 200 KB for each release, and old arguments that have to be kept. Only the way tools are called is checked by itself, not the text they answer with. The HTTP API can still change, with a line in the changelog. Going back to an older version is not supported: it refuses newer data, and the backup made before the change is the way back.
