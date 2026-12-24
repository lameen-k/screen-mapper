import { screenKinds } from "@/lib/labels";
import { COLUMN_GAP } from "@/logic/layout";
import { escapeText } from "./escape";
import { fitText, textWidth } from "./fit-text";
import type { Scene, SceneArrow, SceneScreen } from "./scene";

const TITLE = 28;
const SMALL = 17;
const LABEL = 15;

/** Everything inside the `<svg>`: groups, arrows, screens and labels. All text is escaped. */
export function sceneSvg(scene: Scene, images: ReadonlyMap<string, string>): string {
  const { width, height, radius } = scene.frame;
  return [
    `<defs><clipPath id="frame"><rect width="${width}" height="${height}" rx="${radius}"/></clipPath></defs>`,
    ...scene.groups.map(drawGroup),
    ...scene.arrows.map(drawArrow),
    ...scene.screens.map((screen) => drawScreen(screen, scene.frame, images.get(screen.id))),
    ...scene.arrows.filter((arrow) => arrow.trigger).map(drawLabel),
  ].join("\n");
}

function drawGroup({ x, y, width, height, name, color }: Scene["groups"][number]): string {
  const size = Math.min(52, Math.floor((width - 80) / Math.max(1, textWidth(name, 1))));
  return (
    `<g class="group" style="--group:${escapeText(color)}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="36"/>` +
    `<text x="${x + 54}" y="${y + 68}" style="font-size:${Math.max(16, size)}px">${escapeText(name)}</text></g>`
  );
}

function drawScreen({ id, x, y, title, kind, isEntry }: SceneScreen, { width, height, radius }: Scene["frame"], image?: string): string {
  const lines = fitText(title, TITLE, width + 40, 2);
  const titles = lines.map((line, index) => `<text class="title" x="2" y="${-16 - (lines.length - 1 - index) * TITLE * 1.05}">${escapeText(line)}</text>`);
  const about = [isEntry && "Start", kind !== "screen" && screenKinds[kind]].filter(Boolean).join(" · ");
  const above = about ? `<text class="about" x="2" y="${-18 - lines.length * TITLE * 1.05}">${about}</text>` : "";
  const picture = image
    ? `<image href="${escapeText(image)}" width="${width}" height="${height}" preserveAspectRatio="xMidYMin slice" clip-path="url(#frame)"/>`
    : `<text class="empty" x="${width / 2}" y="${height / 2}">No screenshot</text>`;
  return (
    `<g class="screen" data-id="${escapeText(id)}" tabindex="0" role="button" aria-label="${escapeText(title)}" transform="translate(${x} ${y})">` +
    `${above}${titles.join("")}<rect class="bezel" x="-4" y="-4" width="${width + 8}" height="${height + 8}" rx="${radius + 4}"/>` +
    `<rect class="blank" width="${width}" height="${height}" rx="${radius}"/>${picture}</g>`
  );
}

const ends = ({ from, to }: SceneArrow) => `data-from="${escapeText(from)}" data-to="${escapeText(to)}"`;

function drawArrow(arrow: SceneArrow): string {
  const { d, head } = arrow.path;
  return (
    `<g class="arrow" data-kind="${arrow.kind}" ${ends(arrow)}${arrow.crossesGroups ? ' data-crossing=""' : ""}${arrow.extra ? ' data-extra=""' : ""}><path d="${d}"/>` +
    `<g transform="translate(${head.x} ${head.y}) rotate(${head.angle})"><path class="head" d="M-11,-6L0,0L-11,6Z"/></g></g>`
  );
}

function drawLabel(arrow: SceneArrow): string {
  const [text] = fitText(arrow.trigger, LABEL, COLUMN_GAP * 1.35, 1);
  if (!text) return "";
  const width = Math.round(textWidth(text, LABEL) + 20);
  const { x, y } = arrow.path.label;
  return (
    `<g class="label" ${ends(arrow)}${arrow.crossesGroups ? ' data-crossing=""' : ""}${arrow.extra ? ' data-extra=""' : ""} transform="translate(${x} ${y})">` +
    `<rect x="${-width / 2}" y="-13" width="${width}" height="26" rx="13"/><text class="trigger" y="5">${escapeText(text)}</text></g>`
  );
}

/** Styles of the drawing. Colours are the tokens of the interface. */
export const sceneCss = `
svg { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; --scale: 1; }
.group rect { fill: color-mix(in oklab, var(--group) 8%, var(--canvas)); stroke: color-mix(in oklab, var(--group) 26%, var(--canvas)); stroke-width: calc(1.5px * var(--scale)); }
.group text { font-weight: 650; fill: color-mix(in oklab, var(--group) 82%, var(--foreground)); }
.title { font-size: ${TITLE}px; font-weight: 600; letter-spacing: -0.01em; fill: var(--foreground); }
.about { font-size: ${SMALL}px; fill: var(--muted-foreground); }
.empty { font-size: ${SMALL}px; text-anchor: middle; fill: var(--muted-foreground); }
.bezel { fill: oklch(0.24 0.006 270); stroke: oklch(0.42 0.006 270); }
.blank { fill: var(--muted); }
.arrow path { fill: none; stroke: var(--edge); stroke-width: calc(2px * var(--scale)); }
.arrow .head { fill: var(--edge); stroke: none; scale: var(--scale); }
[data-extra] { display: none; }
.arrow[data-crossing] { opacity: 0.45; }
.arrow[data-kind="modal"] path:not(.head) { stroke-dasharray: 9 7; }
.arrow:is([data-kind="back"], [data-kind="tab"], [data-kind="deep_link"], [data-kind="external"]) path:not(.head) { stroke-dasharray: 2 8; stroke-linecap: round; }
.label rect { fill: var(--background); stroke: var(--border); }
.trigger { font-size: ${LABEL}px; font-weight: 500; text-anchor: middle; fill: var(--muted-foreground); }
.label[data-crossing] { display: none; }
`;
