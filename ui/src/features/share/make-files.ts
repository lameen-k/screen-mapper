import type { ProjectMap, Target } from "@/api/types";
import { drawShot } from "@/lib/draw-shot";
import { shotUrl } from "@/logic/shots";
import type { DisplayOptions } from "@/logic/view";
import tokens from "@/tokens.css?raw";
import { computeLayout } from "../flow/auto-layout";
import { imageScale } from "./image-size";
import { sharePage } from "./page";
import { buildScene, type Scene, sceneLayoutInput, sharedPart } from "./scene";
import { sceneCss, sceneSvg } from "./scene-svg";

interface Input {
  map: ProjectMap;
  target: Target;
  display: DisplayOptions;
}

async function prepare({ map, target, display }: Input) {
  const part = sharedPart(map, target);
  const layout = await computeLayout(sceneLayoutInput(part, target));
  return { part, scene: buildScene(map, target, part, layout, display) };
}

/** Loads the small version of every screenshot. */
async function loadShots(scene: Scene): Promise<Map<string, Blob>> {
  const loaded = scene.screens.map(async ({ id, shot }): Promise<[string, Blob][]> => {
    if (!shot) return [];
    const response = await fetch(shotUrl(shot, "thumb"));
    if (!response.ok) throw new Error("A screenshot could not be loaded");
    return [[id, await response.blob()]];
  });
  return new Map((await Promise.all(loaded)).flat());
}

function readDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("A screenshot could not be read"));
    reader.readAsDataURL(blob);
  });
}

export async function makePage(input: Input): Promise<Blob> {
  const { part, scene } = await prepare(input);
  const shots = await loadShots(scene);
  const images = new Map(await Promise.all([...shots].map(async ([id, blob]) => [id, await readDataUri(blob)] as const)));
  const page = sharePage({ ...input, part, scene, images, nonce: crypto.randomUUID() });
  return new Blob([page], { type: "text/html" });
}

export async function makeImage(input: Input & { dark: boolean }): Promise<Blob> {
  const { scene } = await prepare(input);
  const shots = await loadShots(scene);
  const { x, y, width, height } = scene.bounds;
  let scale = imageScale(width, height);
  const drawing = await loadImage(new Blob([imageSvg(scene, input.dark, scale)], { type: "image/svg+xml" }));
  // Browsers give up on canvases above a size that differs from device to device. Smaller is better than nothing.
  for (let attempt = 0; attempt < 3; attempt += 1, scale /= 2) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) continue;
    context.drawImage(drawing, 0, 0, canvas.width, canvas.height);
    context.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    await drawShots(context, scene, shots);
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (image) return image;
  }
  throw new Error("This map is too large for one image");
}

/** The scene without screenshots. WebKit draws an SVG before the images inside it are ready, so those come after. */
function imageSvg(scene: Scene, dark: boolean, scale: number): string {
  const { x, y, width, height } = scene.bounds;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="${dark ? "dark" : ""}" viewBox="${x} ${y} ${width} ${height}" width="${width * scale}" height="${height * scale}">` +
    `<style>${tokens}${sceneCss}.backdrop { fill: var(--canvas); }</style>` +
    `<rect class="backdrop" x="${x}" y="${y}" width="${width}" height="${height}"/>${sceneSvg(scene, new Map())}</svg>`
  );
}

async function drawShots(context: CanvasRenderingContext2D, { screens, frame }: Scene, shots: ReadonlyMap<string, Blob>) {
  context.imageSmoothingQuality = "high";
  for (const { id, x, y } of screens) {
    const blob = shots.get(id);
    if (!blob) continue;
    drawShot(context, await loadImage(blob), { x, y, ...frame });
  }
}

async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  // The download may start a little later. Until then the address has to stay valid.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
