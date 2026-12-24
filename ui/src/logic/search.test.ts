import { expect, it } from "vitest";
import { searchScore } from "./search";

it("does not match letters that are merely scattered through the text", () => {
  expect(searchScore("offline", ["Reset password", "Sends a reset link by email. Of fine lines"])).toBe(0);
});

it("puts matches in the title before matches elsewhere", () => {
  const title = searchScore("offline", ["Offline maps", ""]);
  const middle = searchScore("maps", ["Offline maps", ""]);
  const description = searchScore("offline", ["Download region", "Save for offline use"]);
  expect(title).toBeGreaterThan(middle);
  expect(middle).toBeGreaterThan(description);
  expect(description).toBeGreaterThan(0);
});

it("needs every word, in any order", () => {
  expect(searchScore("maps off", ["Offline maps"])).toBeGreaterThan(0);
  expect(searchScore("maps tab", ["Offline maps"])).toBe(0);
});
