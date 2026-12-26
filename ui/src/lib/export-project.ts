import { api } from "@/api/client";

/** Saves the whole project as one file. The browser fetches it itself, because it can be too large for a page to hold. */
export function exportProject(slug: string) {
  const link = document.createElement("a");
  link.href = api.projectFileUrl(slug);
  link.download = `${slug}.screenmapper`;
  link.click();
}
