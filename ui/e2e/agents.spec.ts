import type { Page } from "@playwright/test";
import type { Agent } from "../src/api/types";
import { expect, test } from "./fixture";

const minutes = (ago: number) => new Date(Date.now() - ago * 60_000).toISOString();
const agent = (name: string, title: string, ago: number): Agent => ({
  name,
  title,
  version: "1.0",
  connectedAt: minutes(ago),
  lastSeenAt: minutes(ago),
});

/** The server is shared between tests, so which agents it knows is made up here. */
async function known(page: Page, ...agents: Agent[]) {
  await page.route("**/api/agents", (route) => route.fulfill({ json: agents }));
  return agents;
}

test("the steps say when the first agent has connected", async ({ app, page }) => {
  const agents = await known(page);
  await page.goto(app.url);
  await page.getByRole("button", { name: "Connect an agent" }).click();
  const dialog = page.getByRole("dialog", { name: "Connect an agent" });
  await expect(dialog.getByRole("status")).toContainText("Waiting for your agent to connect…");
  agents.push(agent("claude-code", "Claude Code", 0));
  await expect(dialog.getByRole("status")).toHaveText("Claude Code is connected");
  await expect(dialog.getByText("Ask it, in your app's folder")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Agents. Active now: Claude Code" })).toBeVisible();
});

test("known agents are listed, and another can be connected", async ({ app, page }) => {
  const agents = await known(page, agent("claude-code", "Claude Code", 0), agent("codex-mcp-client", "Codex", 180));
  await app.open();
  await page.getByRole("button", { name: "Agents. Active now: Claude Code" }).click();
  const dialog = page.getByRole("dialog", { name: "Agents" });
  const rows = dialog.getByRole("list", { name: "Agents" }).getByRole("listitem");
  await expect(rows).toHaveText([/Claude Code.*Active now/, /Codex.*Last active 3 hours ago/]);

  await dialog.getByRole("button", { name: "Connect another agent" }).click();
  // The one that is at work already is not the new one.
  await expect(dialog.getByRole("status")).toContainText("Waiting for your agent to connect…");
  agents[1] = agent("codex-mcp-client", "Codex", 0);
  await expect(dialog.getByRole("status")).toHaveText("Codex is connected");
});

test("an agent that really connects is listed", async ({ app, page }) => {
  const params = { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test-agent", version: "1" } };
  await fetch(`${app.url}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params }),
  });
  await page.goto(app.url);
  await page.getByRole("button", { name: "Agents. Active now: Test Agent" }).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveText(/Test Agent.*Active now/);
});

test("the steps fit the chosen agent, and the prompt can keep the map up to date", async ({ app, page }) => {
  await known(page);
  await page.goto(app.url);
  await page.getByRole("button", { name: "Connect an agent" }).click();
  const dialog = page.getByRole("dialog", { name: "Connect an agent" });
  const picker = dialog.getByRole("combobox", { name: "Your agent" });
  await expect(dialog.getByText(/^claude mcp add/)).toBeVisible();
  await picker.click();
  await page.getByPlaceholder("Search agents…").fill("jetbrains");
  await expect(page.getByRole("option")).toHaveText(["Junie", "Another agent"]);
  await page.getByPlaceholder("Search agents…").fill("codex");
  await page.keyboard.press("Enter");
  await expect(dialog.getByText(`codex mcp add screen-mapper --url ${app.url}/mcp`)).toBeVisible();
  await expect(dialog.getByText(/^claude mcp add/)).toHaveCount(0);

  const asked = dialog.getByText(/^Map every screen/);
  await expect(asked).not.toContainText("AGENTS.md");
  await dialog.getByRole("checkbox", { name: "Keep the map up to date" }).click();
  await expect(asked).toContainText("such as AGENTS.md");

  // Both are remembered.
  await page.reload();
  await page.getByRole("button", { name: "Connect an agent" }).click();
  await expect(picker).toHaveText("Codex");
  await expect(dialog.getByRole("checkbox")).toBeChecked();

  await picker.click();
  await page.getByPlaceholder("Search agents…").fill("something new");
  await page.getByRole("option", { name: "Another agent" }).click();
  await expect(dialog.getByText(`${app.url}/mcp`, { exact: true })).toBeVisible();
});
