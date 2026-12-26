import { describe, expect, test } from "vitest";
import { agentKinds, prompt, setup } from "./agent-setup";

const url = "http://127.0.0.1:4747/mcp";
const known = [
  "name", "alsoKnownAs", "reportsAs", "documentation", "checked", "tested", "note",
  "command", "tokenOption", "tokenNote", "file", "content",
];

// Everything that can go wrong in a new file, so that adding an agent needs no other test.
describe.each(agentKinds.map((kind) => [`agents/${kind.id}.json`, kind] as const))("%s", (_, kind) => {
  test("has what it needs, and nothing else", () => {
    expect(kind.id).toMatch(/^[a-z0-9-]+$/);
    expect(kind.name, "name").toBeTruthy();
    expect(kind.documentation, "documentation").toMatch(/^https:\/\//);
    expect(kind.checked, "checked, as year-month").toMatch(/^\d{4}-\d{2}$/);
    expect(typeof kind.tested, "tested").toBe("boolean");
    expect(Object.keys(kind).filter((key) => key !== "id" && !known.includes(key))).toEqual([]);
  });

  test("is either a command or a file", () => {
    const parts = [kind.command, kind.tokenOption, kind.file, kind.content].map((part) => part !== undefined);
    expect([[true, true, false, false], [false, false, true, true]]).toContainEqual(parts);
  });

  test("has the address, and the token only when the server has one", () => {
    const open = setup(kind, url, false);
    const secured = setup(kind, url, true);
    expect(open.value).toContain(url);
    expect(JSON.stringify(open)).not.toMatch(/token|authorization/i);
    expect(secured.value).toContain(url);
    expect(secured.value).toMatch(/<token>|SCREEN_MAPPER_TOKEN/);
    expect(open.value + secured.value).not.toMatch(/\{url\}/);
  });
});

test("no name is used twice", () => {
  for (const names of [agentKinds.map((kind) => kind.name), agentKinds.flatMap((kind) => kind.reportsAs ?? [])]) {
    expect(names).toEqual([...new Set(names)]);
  }
});

test("an agent that is not in the list gets the address", () => {
  expect(setup(undefined, url, false)).toMatchObject({ value: url });
  expect(setup(undefined, url, true).notes.join()).toContain("Authorization");
});

test("the prompt asks for a rule only when wanted", () => {
  expect(prompt(false)).not.toContain("AGENTS.md");
  expect(prompt(true)).toContain("AGENTS.md");
});
