// Renders the Trailhead screens, and writes the map that goes with them, to crates/core/sample. Only needed after changing the sample app.
// Usage: node scripts/demo/render.mjs   (needs `pnpm exec playwright install chromium` once)
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { missing, screens as list, targets, variants } from "./data.mjs";
import { sample } from "./map.mjs";
import { icon, to } from "./parts.mjs";
import { screens } from "./screens.mjs";

const assets = new URL("../../crates/core/sample/", import.meta.url);
const css = await readFile(new URL("./style.css", import.meta.url), "utf8");
const tabs = [
  ["Explore", "compass", "explore.home"],
  ["Map", "map", "map.home"],
  ["Record", "circle-dot", "record.start"],
  ["Community", "users", "community.feed"],
  ["Profile", "user", "profile.home"],
];

function html(key, state, target) {
  const { content, sheet, tab, dark, red } = screens[key](state);
  const body = `${content}${sheet ? `<div class="scrim"></div><div class="sheet"><h2>${sheet.title}</h2>${sheet.content}</div>` : ""}`;
  const bar = tab === undefined ? "" : `<nav class="tabs">${tabs.map(([name, glyph, link], i) => `<div class="${i === tab ? "on" : ""}" ${i === tab ? "" : to(link)}>${icon(glyph, 25)}${name}</div>`).join("")}</nav>`;
  const bleed = /^\s*<div class="(cover|hero|full|splash|sospage)/.test(content);
  const classes = ["app", dark && "dark", bleed && "bleed", bleed && !/class="(hero|full)/.test(content) && "light-status", key.startsWith("onboarding") && "narrow"];
  const dark_ = dark || red ? "color:#fff" : "color:#1d2620";
  return `<!doctype html><style>${css}</style><body class="${target.key === "android-phone" ? "android" : target.key}"><div class="${classes.filter(Boolean).join(" ")}">
    <div class="status"><b>9:41</b><span>${icon("signal", 17)}${icon("wifi", 17)}${icon("battery-full", 22)}</span></div><main>${body}</main>${bar}<div class="home" style="${dark_}"></div></div>`;
}

/** Boxes of everything tappable, as fractions of the screen. */
const readHotspots = (page) =>
  page.evaluate(() => {
    const scope = document.querySelector(".sheet") ?? document;
    return [...scope.querySelectorAll("[data-to]")].map((element) => {
      const box = element.getBoundingClientRect();
      const grow = box.height < 40 ? 8 : 0;
      const x = Math.max(0, box.x - grow) / innerWidth;
      const y = Math.max(0, box.y - grow) / innerHeight;
      const w = Math.min(1 - x, (box.width + grow * 2) / innerWidth);
      const h = Math.min(1 - y, (box.height + grow * 2) / innerHeight);
      return [element.dataset.to, Object.fromEntries(Object.entries({ x, y, w, h }).map(([k, v]) => [k, Number(v.toFixed(4))]))];
    });
  });

const browser = await chromium.launch();
const converter = await browser.newPage();
const toWebp = (png) =>
  converter.evaluate(async (source) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.72).split(",")[1];
  }, `data:image/png;base64,${png.toString("base64")}`);

const hotspots = {};
for (const target of targets) {
  await rm(new URL(`${target.key}/`, assets), { recursive: true, force: true });
  await mkdir(new URL(`${target.key}/`, assets), { recursive: true });
  const page = await browser.newPage({
    viewport: { width: target.width, height: target.height },
    deviceScaleFactor: target.formFactor === "phone" ? 2 : 1.4,
  });
  for (const { key, hiddenOn } of list) {
    if (missing.includes(key) || hiddenOn?.includes(target.key)) continue;
    for (const state of ["default", ...variants.filter((v) => v.screen === key).map((v) => v.state)]) {
      await page.setContent(html(key, state, target));
      if (state === "default") {
        for (const [link, box] of await readHotspots(page)) (hotspots[`${key}>${link}`] ??= {})[target.key] ??= box;
      }
      const name = state === "default" ? key : `${key}.${state}`;
      await writeFile(new URL(`${target.key}/${name}.webp`, assets), await toWebp(await page.screenshot()), "base64");
    }
  }
}
await writeFile(new URL("sample.json", assets), `${JSON.stringify(sample(hotspots), null, 1)}\n`);
await browser.close();
