# 005: Items stored as JSON documents in SQLite

**Choice.** Each target, group, screen, connection and screenshot is one row holding JSON, next to its id, project and kind. A project's whole map is loaded to read or change it.

**Why.** A map is small (hundreds of items) and always shown whole. The rules work on a complete map in memory, which keeps them easy to test. Adding an optional field needs no migration.

**Cost.** No SQL queries on individual fields. Reconsider if a project ever has many thousands of screens.
