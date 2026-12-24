# 001: Rust core with a Tauri app

**Choice.** Rust for data, API and MCP. Tauri for the desktop app. React for the interface.

**Why.** The app should be small and need no setup: one app to install, or one program to run on a server. Electron ships a whole browser. TypeScript with Tauri would mean bundling Node, which loses the size benefit.

**Cost.** Contributors need Rust and Node. On a Mac the canvas runs in Safari's engine, so test there as well as in Chrome.
