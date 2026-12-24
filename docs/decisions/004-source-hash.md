# 004: Agents report source fingerprints

**Choice.** The agent sends a fingerprint of each screen's source files. The server only compares it with the one stored on the screenshot.

**Why.** The server may run in Docker or on another machine, with no access to the app's code.

**Cost.** Without fingerprints, a screenshot is never marked outdated. A change in a shared component is only noticed if the agent includes that file.
