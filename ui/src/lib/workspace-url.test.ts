import { expect, it } from "vitest";
import { parseWorkspaceUrl, workspaceHref } from "./workspace-url";

it("round-trips everything in the address", () => {
  const url = { project: "my app", view: "compare", target: "android-tablet", screen: "a.b/c?d" } as const;
  const [path, query] = workspaceHref(url).split("?");
  expect(parseWorkspaceUrl(path, new URLSearchParams(query))).toEqual(url);
});

it("opens the flow when no view is given", () => {
  expect(parseWorkspaceUrl("/p/trailhead", new URLSearchParams())?.view).toBe("flow");
  expect(parseWorkspaceUrl("/", new URLSearchParams())).toBeNull();
});
