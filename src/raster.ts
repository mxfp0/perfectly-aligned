import { inflateSync } from "node:zlib";
import { advance, alphabet, cellHeight, maskScale } from "./labels";
import { cyan, ink, type Plot } from "./plot";

declare const LABEL_ALPHA: string;
const mask = inflateSync(Buffer.from(LABEL_ALPHA, "base64"));
const stride = advance * alphabet.length * maskScale;

type Bitmap = { data: Uint8Array; width: number; height: number };
const rgb = (color: string) => Number.parseInt(color.slice(1), 16);

export function rasterize({ data, width, height }: Bitmap, { u, marks }: Plot): void {
  const dark = rgb(ink);
  const darkR = dark >> 16;
  const darkG = (dark >> 8) & 255;
  const darkB = dark & 255;

  function paint(x: number, y: number, color: number, opacity: number) {
    const i = 4 * (y * width + x);
    const inv = 1 - opacity;
    data[i] = Math.round((data[i] ?? 0) * inv + (color >> 16) * opacity);
    data[i + 1] = Math.round((data[i + 1] ?? 0) * inv + ((color >> 8) & 255) * opacity);
    data[i + 2] = Math.round((data[i + 2] ?? 0) * inv + (color & 255) * opacity);
  }

  function paintHaloAndCore(x: number, y: number, d: number, color: number, alpha: number, core: boolean, thickness: number) {
    const reach = 1.25 * thickness + 0.5;
    if (d >= reach) return;
    const halo = Math.min(1, reach - d) * 0.45 * alpha;
    const i = 4 * (y * width + x);
    const inv = 1 - halo;
    let r = Math.round((data[i] ?? 0) * inv + darkR * halo);
    let g = Math.round((data[i + 1] ?? 0) * inv + darkG * halo);
    let b = Math.round((data[i + 2] ?? 0) * inv + darkB * halo);
    if (core && d < thickness / 2 + 0.5) {
      const ca = Math.min(1, thickness / 2 + 0.5 - d) * alpha;
      const cinv = 1 - ca;
      r = Math.round(r * cinv + (color >> 16) * ca);
      g = Math.round(g * cinv + ((color >> 8) & 255) * ca);
      b = Math.round(b * cinv + (color & 255) * ca);
    }
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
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
    const reach = 1.25 * thickness + 0.5;
    const dashPeriod = 7 * u;
    const dashOn = 4 * u;

    // Fast path for horizontal lines.
    if (y === y2) {
      const xMin = Math.min(x, x2);
      const xMax = Math.max(x, x2);
      if (xMax === xMin) return;
      const top = Math.max(0, Math.floor(y - reach));
      const bottom = Math.min(height, Math.ceil(y + reach));
      const left = Math.max(0, Math.floor(xMin));
      const right = Math.min(width, Math.ceil(xMax));
      for (let j = top; j < bottom; j++) {
        const d = Math.abs(j + 0.5 - y);
        if (d >= reach) continue;
        for (let i = left; i < right; i++) {
          const along = i + 0.5 - xMin;
          if (along < 0 || along > xMax - xMin) continue;
          paintHaloAndCore(i, j, d, color, alpha, !dash || along % dashPeriod < dashOn, thickness);
        }
      }
      return;
    }

    // Fast path for vertical lines.
    if (x === x2) {
      const yMin = Math.min(y, y2);
      const yMax = Math.max(y, y2);
      if (yMax === yMin) return;
      const left = Math.max(0, Math.floor(x - reach));
      const right = Math.min(width, Math.ceil(x + reach));
      const top = Math.max(0, Math.floor(yMin));
      const bottom = Math.min(height, Math.ceil(yMax));
      for (let j = top; j < bottom; j++) {
        const along = j + 0.5 - yMin;
        if (along < 0 || along > yMax - yMin) continue;
        const on = !dash || along % dashPeriod < dashOn;
        for (let i = left; i < right; i++) {
          const d = Math.abs(i + 0.5 - x);
          if (d >= reach) continue;
          paintHaloAndCore(i, j, d, color, alpha, on, thickness);
        }
      }
      return;
    }

    const dx = x2 - x;
    const dy = y2 - y;
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const top = Math.max(0, Math.floor(Math.min(y, y2) - reach));
    const bottom = Math.min(height, Math.ceil(Math.max(y, y2) + reach));
    const left = Math.max(0, Math.floor(Math.min(x, x2) - reach));
    const right = Math.min(width, Math.ceil(Math.max(x, x2) + reach));
    for (let j = top; j < bottom; j++) {
      for (let i = left; i < right; i++) {
        const px = i + 0.5 - x;
        const py = j + 0.5 - y;
        const along = (px * dx + py * dy) / length;
        if (along < 0 || along > length) continue;
        const d = Math.abs(px * dy - py * dx) / length;
        if (d >= reach) continue;
        paintHaloAndCore(i, j, d, color, alpha, !dash || along % dashPeriod < dashOn, thickness);
      }
    }
  }

  // Paint a regular grid without double-blending at intersections.
  function gridLayer(size: number, alpha: number, thickness: number) {
    const color = rgb(cyan);
    const reach = 1.25 * thickness + 0.5;
    const half = Math.ceil(reach);
    const maxGX = Math.floor((width - 1) / size) * size;
    const maxGY = Math.floor((height - 1) / size) * size;
    const denseX = size < 2 * reach;
    const nearestLine = (coord: number, maxLine: number) => {
      if (maxLine < size) return Infinity;
      const line = Math.min(maxLine, Math.max(size, Math.round(coord / size) * size));
      return Math.abs(coord - line);
    };
    for (let y = 0; y < height; y++) {
      const dy = nearestLine(y + 0.5, maxGY);
      if (dy < reach || denseX) {
        for (let x = 0; x < width; x++) {
          const d = Math.min(dy, nearestLine(x + 0.5, maxGX));
          if (d < reach) paintHaloAndCore(x, y, d, color, alpha, true, thickness);
        }
      } else {
        for (let gx = size; gx <= maxGX; gx += size) {
          const left = Math.max(0, gx - half);
          const right = Math.min(width, gx + half + 1);
          for (let x = left; x < right; x++) {
            const dx = Math.abs(x + 0.5 - gx);
            if (dx < reach) paintHaloAndCore(x, y, dx, color, alpha, true, thickness);
          }
        }
      }
    }
  }

  // Paint a box outline without double-blending its corners or thin edges.
  function outlineBox(l: number, t: number, r: number, b: number, color: number, opacity: number) {
    rect(l, t, r - l, b - t, color, opacity * 0.08);
    const reach = 1.25 * u + 0.5;
    const top = Math.max(0, Math.floor(t - reach));
    const bottom = Math.min(height, Math.ceil(b + reach));
    const left = Math.max(0, Math.floor(l - reach));
    const right = Math.min(width, Math.ceil(r + reach));
    const thinHorizontal = r - l < 2 * reach;
    for (let j = top; j < bottom; j++) {
      const py = j + 0.5;
      const onHorizontal = Math.min(Math.abs(py - t), Math.abs(py - b)) < reach;
      if (onHorizontal || thinHorizontal) {
        for (let i = left; i < right; i++) {
          const px = i + 0.5;
          const dTop = px >= l && px <= r ? Math.abs(py - t) : Infinity;
          const dBottom = px >= l && px <= r ? Math.abs(py - b) : Infinity;
          const dLeft = py >= t && py <= b ? Math.abs(px - l) : Infinity;
          const dRight = py >= t && py <= b ? Math.abs(px - r) : Infinity;
          const d = Math.min(dTop, dBottom, dLeft, dRight);
          if (d < reach) paintHaloAndCore(i, j, d, color, opacity, true, u);
        }
      } else if (py >= t && py <= b) {
        for (const edgeX of [l, r]) {
          const eLeft = Math.max(0, Math.floor(edgeX - reach));
          const eRight = Math.min(width, Math.ceil(edgeX + reach));
          for (let i = eLeft; i < eRight; i++) {
            const d = Math.abs(i + 0.5 - edgeX);
            if (d < reach) paintHaloAndCore(i, j, d, color, opacity, true, u);
          }
        }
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
        const y0 = Math.round(j * scale);
        const y1 = Math.min(cellHeight * maskScale, Math.round((j + 1) * scale));
        if (top + j < 0 || top + j >= height || y1 <= y0) continue;
        for (let i = 0; i < Math.round(cell); i++) {
          const x0 = Math.round(i * scale);
          const x1 = Math.min(advance * maskScale, Math.round((i + 1) * scale));
          if (left + i < 0 || left + i >= width || x1 <= x0) continue;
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
      case "grid":
        gridLayer(mark.size, mark.alpha, mark.stroke);
        break;
      case "line":
        stroke(mark.x, mark.y, mark.x2, mark.y2, rgb(mark.color), 1, mark.dashed);
        break;
      case "outline":
        outlineBox(mark.box.left, mark.box.top, mark.box.right, mark.box.bottom, rgb(mark.color), mark.opacity);
        break;
      case "tag": {
        const { x, y, tw, text, color } = mark;
        rect(x - tw / 2 - u / 2, y - 10.5 * u, tw + u, 21 * u, dark, 1, 4.5 * u);
        rect(x - tw / 2 + u / 2, y - 9.5 * u, tw - u, 19 * u, rgb(color), 1, 3.5 * u);
        label(text, x, y);
        break;
      }
    }
  }
}
