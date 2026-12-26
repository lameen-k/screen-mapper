import { expect, test } from "vitest";
import { agentKinds, prompt } from "./agent-setup";

const url = "http://127.0.0.1:4747/mcp";

test("every agent gets the address, and a token only when the server has one", () => {
  for (const { setup, id } of agentKinds) {
    expect(setup(url, false).value).toContain(url);
    expect(JSON.stringify(setup(url, false))).not.toMatch(/token/i);
    if (id !== "other") expect(JSON.stringify(setup(url, true))).toMatch(/token/i);
  }
});

test("what goes into a file is valid JSON", () => {
  for (const id of ["cursor", "vscode"]) {
    const { value } = agentKinds.find((kind) => kind.id === id)!.setup(url, true);
    expect(JSON.parse(value).mcpServers["screen-mapper"]).toMatchObject({
      url,
      headers: { Authorization: "Bearer <token>" },
    });
  }
});

test("the prompt asks for a rule only when wanted", () => {
  expect(prompt(false)).not.toContain("AGENTS.md");
  expect(prompt(true)).toContain("AGENTS.md");
  expect(prompt(true).startsWith(prompt(false))).toBe(true);
});
