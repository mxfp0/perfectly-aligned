import type { Box } from "./geometry";

export type RgbaData = Uint8Array | Uint8ClampedArray;
export type ColorAt = (index: number) => number;

export function colorReader(data: RgbaData): ColorAt {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return index => view.getUint32(index * 4) >>> 8;
}

export function channelDiff(a: number, b: number): number {
  return Math.max(
    Math.abs((a >> 16) - (b >> 16)),
    Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)),
    Math.abs((a & 255) - (b & 255)),
  );
}

export function quantizeRgb(color: number, shift = 2): number {
  const r = (color >> 16) >> shift;
  const g = ((color >> 8) & 255) >> shift;
  const b = (color & 255) >> shift;
  return (r << 16) | (g << 8) | b;
}

export function flattenAlpha(data: Uint8Array): void {
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] ?? 255;
    if (alpha === 255) continue;
    for (let j = i; j < i + 3; j++) {
      data[j] = Math.round(255 + (((data[j] ?? 0) - 255) * alpha) / 255);
    }
    data[i + 3] = 255;
  }
}

export function cropRgba(data: RgbaData, width: number, height: number, { left, top, right, bottom }: Box): Uint8Array {
  if (
    ![left, top, right, bottom].every(Number.isInteger) ||
    left < 0 ||
    top < 0 ||
    right > width ||
    bottom > height ||
    left >= right ||
    top >= bottom
  ) {
    throw new RangeError("Focus must be a non-empty rectangle with integer bounds inside the screenshot.");
  }
  const stride = (right - left) * 4;
  const pixels = new Uint8Array(stride * (bottom - top));
  for (let y = top; y < bottom; y++) {
    const start = (y * width + left) * 4;
    pixels.set(data.subarray(start, start + stride), (y - top) * stride);
  }
  return pixels;
}
