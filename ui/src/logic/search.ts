/**
 * How well a screen matches what was typed, 0 when it does not. Every word has to appear somewhere.
 * `fields` starts with the title, which counts most.
 */
export function searchScore(query: string, fields: string[]): number {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const [title = "", ...others] = fields.map((field) => field.toLowerCase());
  const scores = words.map((word) => {
    if (title.startsWith(word)) return 1;
    if (title.includes(word)) return 0.8;
    return others.some((field) => field.includes(word)) ? 0.4 : 0;
  });
  return scores.length === 0 ? 1 : scores.includes(0) ? 0 : Math.max(...scores);
}
