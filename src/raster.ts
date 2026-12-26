import { inflateSync } from "node:zlib";
import { advance, alphabet, cellHeight, maskScale } from "./labels";
import { cyan, ink, type plot } from "./overlay";

declare const LABEL_ALPHA: string;
const mask = inflateSync(Buffer.from(LABEL_ALPHA, "base64"));
const stride = advance * alphabet.length * maskScale;

type Bitmap = { data: Uint8Array; width: number; height: number };
const rgb = (color: string) => Number.parseInt(color.slice(1), 16);

export function rasterize({ data, width, height }: Bitmap, { u, marks }: ReturnType<typeof plot>): void {
  const dark = rgb(ink);
  function paint(x: number, y: number, color: number, opacity: number) {
    const i = 4 * (y * width + x);
    data[i] = Math.round((data[i] ?? 0) * (1 - opacity) + (color >> 16) * opacity);
    data[i + 1] = Math.round((data[i + 1] ?? 0) * (1 - opacity) + ((color >> 8) & 255) * opacity);
    data[i + 2] = Math.round((data[i + 2] ?? 0) * (1 - opacity) + (color & 255) * opacity);
  }
  function rect(x: number, y: number, w: number, h: number, color: number, alpha = 1, radius = 0) {
    for (let j = Math.max(0, Math.round(y)); j < Math.min(height, Math.round(y + h)); j++) {
      const dy = Math.max(0, Math.abs(j + 0.5 - y - h / 2) - h / 2 + radius);
      const inset = dy ? radius - Math.sqrt(Math.max(0, radius * radius - dy * dy)) : 0;
      const right = Math.min(width, Math.round(x + w - inset));
      for (let i = Math.max(0, Math.round(x + inset)); i < right; i++) paint(i, j, color, alpha);
    }
  }
  function stroke(
    x: number,
    y: number,
    x2: number,
    y2: number,
    color: number,
    alpha = 1,
    dash = false,
    thickness = u,
  ) {
    const dx = x2 - x,
      dy = y2 - y;
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const reach = 1.25 * thickness + 0.5;
    const top = Math.max(0, Math.floor(Math.min(y, y2) - reach)),
      bottom = Math.min(height, Math.ceil(Math.max(y, y2) + reach));
    const left = Math.max(0, Math.floor(Math.min(x, x2) - reach)),
      right = Math.min(width, Math.ceil(Math.max(x, x2) + reach));
    for (let j = top; j < bottom; j++) {
      for (let i = left; i < right; i++) {
        const px = i + 0.5 - x,
          py = j + 0.5 - y;
        const along = (px * dx + py * dy) / length;
        if (along < 0 || along > length) continue;
        const d = Math.abs(px * dy - py * dx) / length;
        if (d >= reach) continue;
        paint(i, j, dark, Math.min(1, reach - d) * 0.45 * alpha);
        if (d < thickness / 2 + 0.5 && (!dash || along % (7 * u) < 4 * u))
          paint(i, j, color, Math.min(1, thickness / 2 + 0.5 - d) * alpha);
      }
    }
  }
  function label(text: string, x: number, y: number) {
    const cell = advance * u;
    const top = Math.round(y - (cellHeight * u) / 2);
    const scale = maskScale / u;
    for (let k = 0; k < text.length; k++) {
      const glyph = alphabet.indexOf(text.charAt(k));
      if (glyph < 0) continue;
      const start = glyph * advance * maskScale;
      const left = Math.round(x + (k - text.length / 2) * cell);
      for (let j = 0; j < Math.round(cellHeight * u); j++) {
        const y0 = Math.round(j * scale),
          y1 = Math.min(cellHeight * maskScale, Math.round((j + 1) * scale));
        if (top + j < 0 || top + j >= height) continue;
        for (let i = 0; i < Math.round(cell); i++) {
          const x0 = Math.round(i * scale),
            x1 = Math.min(advance * maskScale, Math.round((i + 1) * scale));
          if (left + i < 0 || left + i >= width) continue;
          let total = 0;
          for (let row = y0; row < y1; row++) {
            for (let col = x0; col < x1; col++) total += mask.readUInt8(row * stride + start + col);
          }
          if (total) paint(left + i, top + j, dark, total / (255 * (x1 - x0) * (y1 - y0)));
        }
      }
    }
  }
  for (const mark of marks) {
    switch (mark.kind) {
      case "grid": {
        const { size, alpha } = mark;
        const color = rgb(cyan);
        for (let x = size; x < width; x += size) stroke(x, 0, x, height, color, alpha, false, mark.stroke);
        for (let y = size; y < height; y += size) stroke(0, y, width, y, color, alpha, false, mark.stroke);
        break;
      }
      case "line": {
        const { x, y, x2, y2, color, dashed } = mark;
        stroke(x, y, x2, y2, rgb(color), 1, dashed);
        break;
      }
      case "outline": {
        const { left: l, top: t, right: r, bottom: b } = mark.box;
        const color = rgb(mark.color);
        rect(l, t, r - l, b - t, color, mark.opacity * 0.08);
        stroke(l, t, r, t, color, mark.opacity);
        stroke(r, t, r, b, color, mark.opacity);
        stroke(l, b, r, b, color, mark.opacity);
        stroke(l, t, l, b, color, mark.opacity);
        break;
      }
      case "tag": {
        const { x, y, tw, text, color } = mark;
        rect(x - tw / 2 - u / 2, y - 10.5 * u, tw + u, 21 * u, dark, 1, 4.5 * u);
        rect(x - tw / 2 + u / 2, y - 9.5 * u, tw - u, 19 * u, rgb(color), 1, 3.5 * u);
        label(text, x, y);
      }
    }
  }
}
