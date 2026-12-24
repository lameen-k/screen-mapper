import { describe, expect, it } from "vitest";
import { connection, projectMap, screen, target } from "@/logic/fixtures";
import { defaultDisplay } from "@/logic/view";
import { escapeJson, escapeText } from "./escape";
import { fitText, textWidth } from "./fit-text";
import { imageScale } from "./image-size";
import { sharePage } from "./page";
import { buildScene, sharedPart } from "./scene";

const nasty = `</script><img src=x onerror=alert(1)>"'&\u0000`;

function page(images = new Map<string, string>()) {
  const map = projectMap({
    project: { id: "p", slug: "p", name: nasty, description: "", createdAt: "", updatedAt: "" },
    targets: [target("phone", { name: nasty })],
    groups: [{ id: "g", key: "g", name: nasty, color: nasty, position: 0 }],
    screens: [
      screen("a", { title: nasty, description: nasty, groupId: "g", notes: "SECRET", route: "SECRET", sourceFiles: ["SECRET"], sourceHash: "SECRET", key: "SECRET" }),
      screen("b", { x: 900, y: 0 }),
      screen("old", { lifecycle: "removed", title: "GONE" }),
      screen("elsewhere", { hiddenTargetIds: ["phone"], title: "HIDDEN" }),
    ],
    connections: [connection("a", "b", { trigger: nasty }), connection("a", "old", { trigger: "GONE" })],
  });
  const part = sharedPart(map, map.targets[0]);
  const layout = { screens: new Map([["a", { x: 0, y: 0 }]]), routes: new Map() };
  const scene = buildScene(map, map.targets[0], part, layout, defaultDisplay);
  return { scene, html: sharePage({ map, target: map.targets[0], part, scene, images, nonce: "NONCE" }) };
}

describe("the shared page", () => {
  const { scene, html } = page();
  it("cannot be broken out of by text in the map", () => {
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("\u0000");
    // Only the two script elements of the page itself.
    expect(html.match(/<script/g)).toHaveLength(2);
    expect(html.match(/<\/script/g)).toHaveLength(2);
    const json = html.match(/id="data">(.*)<\/script>/)![1];
    expect(JSON.parse(json).screens[0].title).toBe(nasty);
  });
  it("leaves out what may be private, and what is not part of the app on this target", () => {
    for (const word of ["SECRET", "GONE", "HIDDEN"]) expect(html).not.toContain(word);
  });
  it("asks for nothing from the network", () => {
    expect(html).toContain("default-src 'none'");
    expect(html.replaceAll("http-equiv", "")).not.toMatch(/https?:|url\((?!#)|@import/);
  });
  it("draws every screen and arrow inside its bounds", () => {
    expect(scene.screens.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(scene.arrows).toHaveLength(1);
    for (const { x, y } of scene.screens) {
      expect(x).toBeGreaterThan(scene.bounds.x);
      expect(y + scene.frame.height).toBeLessThan(scene.bounds.y + scene.bounds.height);
    }
  });
});

it("escapes text for elements, attributes and scripts", () => {
  expect(escapeText(`<a b="c">&'`)).toBe("&lt;a b=&quot;c&quot;&gt;&amp;&#39;");
  expect(escapeText("a\ud800b\u0007")).toBe("a\ufffdb");
  expect(escapeJson({ a: "</script>" })).toBe('{"a":"\\u003c/script>"}');
});

it("breaks and shortens text to fit", () => {
  expect(fitText("Home", 20, 200, 2)).toEqual(["Home"]);
  const lines = fitText("A very long title that will certainly not fit on two lines", 20, 180, 2);
  expect(lines).toHaveLength(2);
  expect(lines[1].endsWith("…")).toBe(true);
  for (const line of lines) expect(textWidth(line, 20)).toBeLessThanOrEqual(180);
  expect(fitText("Donaudampfschifffahrtsgesellschaft", 20, 100, 2)).toHaveLength(1);
  expect(fitText("  ", 20, 100, 1)).toEqual([]);
});

it("keeps images within what browsers can draw", () => {
  expect(imageScale(1000, 800)).toBe(2);
  for (const [width, height] of [[20_000, 3000], [9000, 9000]]) {
    const scale = imageScale(width, height);
    expect(width * scale).toBeLessThanOrEqual(8192);
    expect(width * height * scale ** 2).toBeLessThanOrEqual(48_000_001);
  }
});
