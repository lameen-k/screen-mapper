import { ApiError } from "@/api/client";

/** Answers in place of the server, with the files that `scripts/build-demo.mjs` saved from a real one. */
export async function answer(method: string, path: string): Promise<unknown> {
  // Moved screens are already on the canvas, and stay there until the page is loaded again.
  if (method === "PUT" && path.endsWith("/positions")) return undefined;
  if (method !== "GET") throw new ApiError("This is a demo to look around in. You can change everything in the app.", 403);
  const response = await fetch(`data${path}.json`).catch(() => null);
  if (!response) throw new ApiError("Could not load the demo. Are you online?", 0);
  if (!response.ok) throw new ApiError("The demo does not have this.", response.status);
  return response.json();
}

export const demoShotUrl = (id: string, size: "full" | "thumb") =>
  `data/shots/${id}.${size === "full" ? "webp" : "jpg"}`;

export const demoFileUrl = (project: string) => `data/projects/${project}.screenmapper`;
