/** Steps to connect each agent, from the files in `agents/` at the top of the project. See `docs/agents.md`. */
export interface AgentFile {
  name: string;
  /** Other names to find it by. */
  alsoKnownAs?: string[];
  /** What it calls itself when it connects. */
  reportsAs?: string[];
  documentation: string;
  /** The month someone last compared this with the documentation. */
  checked: string;
  /** Whether someone really connected it. */
  tested: boolean;
  /** Shown below the steps. */
  note?: string;
  /** Either a command to run, with what to add to it when the server has a token… */
  command?: string;
  tokenOption?: string;
  tokenNote?: string;
  /** …or a file, with what goes in it. Lines for anything other than JSON. */
  file?: string;
  content?: object | string[];
}

export interface AgentKind extends AgentFile {
  id: string;
}

const files = import.meta.glob<AgentFile>("../../../../agents/*.json", { eager: true, import: "default" });

export const agentKinds: AgentKind[] = Object.entries(files)
  .map(([path, file]) => ({ ...file, id: path.split("/").at(-1)!.replace(".json", "") }))
  .sort((a, b) => a.name.localeCompare(b.name));

export interface Setup {
  label: string;
  value: string;
  notes: string[];
}

const REPLACE = "Replace <token> with the access token of this server.";

/** What to do for an agent, or for one that is not in the list. `secured` when the server has a token. */
export function setup(kind: AgentKind | undefined, url: string, secured: boolean): Setup {
  if (!kind) {
    const notes = ["Any agent that supports MCP over HTTP can connect. Its documentation says where to add a server."];
    if (secured) notes.push("Also send the header “Authorization: Bearer <token>”, with the access token of this server.");
    return { label: "Address of the MCP server", value: url, notes };
  }
  const template = kind.command
    ? kind.command + (secured ? (kind.tokenOption ?? "") : "")
    : contentOf(kind.content ?? {}, secured);
  const notes = [
    kind.file && "If the file exists already, add this to what is in it.",
    kind.note,
    secured && kind.tokenNote,
    template.includes("<token>") && REPLACE,
  ].filter((note) => typeof note === "string");
  return {
    label: kind.file ? `Add this to ${kind.file}` : "Run this in a terminal",
    value: template.replaceAll("{url}", url),
    notes,
  };
}

/** The files show how to send a token. Without one, that part is left out. */
function contentOf(content: object | string[], secured: boolean) {
  if (Array.isArray(content)) return content.filter((line) => secured || !line.includes("<token>")).join("\n");
  const text = JSON.stringify(content, (key, value: unknown) => (key === "headers" && !secured ? undefined : value), 2);
  // Short lists on one line, as people write them.
  return text.replace(/\[\s+("[^"]*")\s+\]/g, "[$1]");
}

const MAP = "Map every screen of this app in Screen Mapper, with screenshots.";
const RULE =
  "Then add this rule to the instructions file that coding agents read in this project, such as AGENTS.md: " +
  "at the end of a task that changed screens or navigation, update the map and its screenshots in Screen Mapper.";

export const prompt = (keepCurrent: boolean) => (keepCurrent ? `${MAP} ${RULE}` : MAP);
