/** How each agent is told about this server. Checked against its documentation; see `docs/agents.md`. */
export interface Setup {
  label: string;
  value: string;
  /** What to know about it, when the text alone is not enough. */
  hint?: string;
}

interface AgentKind {
  id: string;
  name: string;
  setup: (url: string, secured: boolean) => Setup;
}

const NAME = "screen-mapper";
const AUTHORIZATION = "Bearer <token>";
const RUN = "Run this in a terminal";

const servers = (server: object) =>
  JSON.stringify({ mcpServers: { [NAME]: server } }, null, 2).replace(/\[\s+"\*"\s+\]/, '["*"]');
const headers = (secured: boolean) => (secured ? { headers: { Authorization: AUTHORIZATION } } : {});
const flag = (secured: boolean) => (secured ? ` --header "Authorization: ${AUTHORIZATION}"` : "");
const MERGE = "If the file has servers already, add only the part inside mcpServers.";

export const agentKinds: AgentKind[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    setup: (url, secured) => ({
      label: RUN,
      value: `claude mcp add --transport http --scope user ${NAME} ${url}${flag(secured)}`,
    }),
  },
  {
    id: "codex",
    name: "Codex",
    setup: (url, secured) => ({
      label: RUN,
      value: `codex mcp add ${NAME} --url ${url}${secured ? " --bearer-token-env-var SCREEN_MAPPER_TOKEN" : ""}`,
      hint: secured ? "Codex reads the access token from the environment variable SCREEN_MAPPER_TOKEN." : undefined,
    }),
  },
  {
    id: "cursor",
    name: "Cursor",
    setup: (url, secured) => ({
      label: "Add this to ~/.cursor/mcp.json",
      value: servers({ url, ...headers(secured) }),
      hint: MERGE,
    }),
  },
  {
    id: "vscode",
    name: "VS Code",
    setup: (url, secured) => ({
      label: "Add this to ~/.copilot/mcp-config.json",
      value: servers({ type: "http", url, ...headers(secured), tools: ["*"] }),
      hint: `${MERGE} Copilot CLI uses this file too.`,
    }),
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    setup: (url, secured) => ({
      label: RUN,
      value: `gemini mcp add --transport http --scope user${flag(secured)} ${NAME} ${url}`,
    }),
  },
  {
    id: "opencode",
    name: "OpenCode",
    setup: (url, secured) => ({
      label: RUN,
      value: `opencode mcp add ${NAME} --global --url ${url}${secured ? ` --header "Authorization=${AUTHORIZATION}"` : ""}`,
    }),
  },
  {
    id: "pi",
    name: "Pi",
    setup: (url, secured) => ({
      label: RUN,
      value: `pi mcp add ${NAME} --url ${url}${secured ? ` --header "Authorization=${AUTHORIZATION}"` : ""}`,
    }),
  },
  {
    id: "other",
    name: "Other",
    setup: (url) => ({
      label: "The address of this MCP server",
      value: url,
      hint: "Any agent that supports MCP over HTTP can connect. Its documentation says where to add a server.",
    }),
  },
];

const MAP = "Map every screen of this app in Screen Mapper, with screenshots.";
const RULE =
  "Then add this rule to the instructions file that coding agents read in this project, such as AGENTS.md: " +
  "at the end of a task that changed screens or navigation, update the map and its screenshots in Screen Mapper.";

export const prompt = (keepCurrent: boolean) => (keepCurrent ? `${MAP} ${RULE}` : MAP);
