import font from "./fonts/dejavu-sans-mono-bold.json";

// DejaVu Sans Mono Bold 2.37, restricted to the measurement alphabet.
export const advance = 9;
export const cellHeight = 18;
export const maskScale = 5;
export const alphabet = Object.keys(font.glyphs).join("");
const paths: Record<string, string> = font.glyphs;

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function labelPaths(text: string, x: number, y: number, u: number): string {
  const left = x - (text.length * advance * u) / 2;
  const s = (advance * u) / font.advance;
  const body = Array.from(text, (c, i) => {
    if (c === " ") return "";
    const d = paths[c];
    return d ? `<path transform="translate(${i * font.advance})" d="${d}"/>` : "";
  }).join("");
  return `<g transform="translate(${left} ${y + font.midpoint * s}) scale(${s} ${-s})"><title>${escapeXml(text)}</title>${body}</g>`;
}
