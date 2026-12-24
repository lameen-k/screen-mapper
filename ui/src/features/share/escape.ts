/** Characters that are not allowed in XML at all, even escaped. */
// eslint-disable-next-line no-control-regex
const forbidden = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Makes text from people and agents safe inside HTML and SVG, in elements and in quoted attributes. */
export function escapeText(text: string): string {
  return text.toWellFormed().replace(forbidden, "").replace(/[&<>"']/g, (character) => entities[character]);
}

/** JSON that cannot end the script element it is written in. */
export function escapeJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
