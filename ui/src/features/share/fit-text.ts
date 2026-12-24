/** Rough width of a character compared to the font size. Nothing can be measured without a page. */
function characterWidth(character: string): number {
  if (/[ilIjtfr.,:;'!|()[\] ]/.test(character)) return 0.34;
  if (/[mwMW@%]/.test(character)) return 0.88;
  if (/[A-Z0-9]/.test(character)) return 0.66;
  // Chinese, Japanese, Korean and emoji are about as wide as they are high.
  return character.codePointAt(0)! > 0x2e80 ? 1.05 : 0.56;
}

export function textWidth(text: string, size: number): number {
  return [...text].reduce((sum, character) => sum + characterWidth(character), 0) * size;
}

/** Breaks text into lines that fit, and ends with "…" when there is more than fits. */
export function fitText(text: string, size: number, width: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const [index, word] of words.entries()) {
    const longer = line ? `${line} ${word}` : word;
    if (textWidth(longer, size) <= width || (!line && lines.length + 1 < maxLines)) {
      line = longer;
      continue;
    }
    if (lines.length + 1 === maxLines) return [...lines, shorten([line, ...words.slice(index)].filter(Boolean).join(" "), size, width)];
    lines.push(line);
    line = word;
  }
  if (line) lines.push(line);
  return lines.map((item) => (textWidth(item, size) <= width ? item : shorten(item, size, width)));
}

function shorten(text: string, size: number, width: number): string {
  const characters = [...text];
  while (characters.length > 1 && textWidth(`${characters.join("")}…`, size) > width) characters.pop();
  return `${characters.join("").trimEnd()}…`;
}
