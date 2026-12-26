# Connecting agents

The window "Connect an agent" shows the steps for a few agents, from `ui/src/features/connect/agent-setup.ts`. These change over time, so check them against the agent's own documentation before you edit them, and before a release:

| Agent | How | Documentation |
|---|---|---|
| Claude Code | `claude mcp add` | https://code.claude.com/docs/en/mcp |
| Codex | `codex mcp add` | https://developers.openai.com/codex/mcp |
| Cursor | `~/.cursor/mcp.json` | https://cursor.com/docs/mcp |
| VS Code and Copilot CLI | `~/.copilot/mcp-config.json` | https://code.visualstudio.com/docs/copilot/reference/mcp-configuration |
| OpenCode | `opencode mcp add` | https://opencode.ai/docs/mcp-servers/ |
| Pi | `pi mcp add` | https://pi.dev/docs/latest/mcp |
| Gemini CLI | `gemini mcp add` | https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md |

Last checked in December 2026. Claude Code, OpenCode and Pi were really connected; the others only follow their documentation. `code --add-mcp` is not used for VS Code: it writes to a configuration that goes away in February 2027.

Keep the list short. Every other agent is covered by "Other", and the prompt names no agent.
