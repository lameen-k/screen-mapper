import type { ProjectMap, Target } from "@/api/types";
import { connectionKinds } from "@/lib/labels";
import tokens from "@/tokens.css?raw";
import { escapeJson, escapeText } from "./escape";
import type { Scene, SharedPart } from "./scene";
import { sceneCss, sceneSvg } from "./scene-svg";
import viewerCss from "./viewer.css?raw";
import viewerScript from "./viewer.js?raw";

interface PageInput {
  map: ProjectMap;
  target: Target;
  part: SharedPart;
  scene: Scene;
  /** Screenshots as data URIs, by screen. */
  images: ReadonlyMap<string, string>;
  /** Random text that only this page's own script and styles carry, so that nothing else can run. */
  nonce: string;
}

/**
 * A single web page with the whole flow, that works without a network.
 * Notes, source files, routes and keys are left out, because they may be private.
 */
export function sharePage({ map, target, part, scene, images, nonce }: PageInput): string {
  const place = new Map(scene.screens.map(({ id, x, y }) => [id, { x, y }]));
  const data = {
    bounds: scene.bounds,
    frame: scene.frame,
    screens: part.screens.map(({ id, title, description }) => ({ id, title, description, ...place.get(id)! })),
    links: part.connections.map(({ fromId, toId, trigger, kind }) => ({ from: fromId, to: toId, about: trigger || connectionKinds[kind] })),
  };
  const policy = `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeText(map.project.name)}</title>
<style>${tokens}${sceneCss}${viewerCss}</style>
</head>
<body>
<svg id="canvas" role="group" aria-label="Map of the app"><g id="scene">
${sceneSvg(scene, images)}
</g></svg>
<div id="name" class="box"><b>${escapeText(map.project.name)}</b><span>${escapeText(target.name)}, ${part.screens.length} ${part.screens.length === 1 ? "screen" : "screens"}</span></div>
<div id="tools" class="box">
<button data-do="out" aria-label="Zoom out">−</button><button id="percent" data-do="fit" title="Fit everything">100%</button><button data-do="in" aria-label="Zoom in">+</button><button data-do="fit">Fit</button><button data-do="theme" aria-label="Switch between light and dark">◐</button>
</div>
<aside id="details" class="box" aria-label="Selected screen" aria-live="polite" hidden></aside>
<script type="application/json" id="data">${escapeJson(data)}</script>
<script nonce="${nonce}">{${viewerScript}}</script>
</body>
</html>
`;
}
