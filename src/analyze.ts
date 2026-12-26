import { divider, findGuides, type Guide } from "./guides";
import { bounds, heightOf, widthOf, neighbors, type Box, type Region, type Gap } from "./geometry";
import { groupRegions, labelGaps, type Grouping } from "./groups";
import { findSurfaces, type Surface } from "./surfaces";

export type Layout = Grouping & {
  width: number;
  height: number;
  focus?: Box;
  regions: Region[];
  boxes: Surface[];
  labelGaps: ReturnType<typeof labelGaps>;
  guides: Guide[];
  gaps: Gap[];
};

// Weight the perimeter so a grid of large filled cards doesn't become the background.
function background(view: DataView, width: number, height: number) {
  const samples = new Map<number, number>();
  let bg = 0,
    peak = 0;
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 50000)));
  const shortSide = Math.min(width, height);
  const inset = Math.min(2, Math.floor((shortSide - 1) / 2));
  const marginWeight = 1 + shortSide / (8 * stride);
  for (let y = inset; y < height - inset; y += stride) {
    for (let x = inset; x < width - inset; x += stride) {
      const color = view.getUint32(4 * (y * width + x)) >>> 8;
      const margin = Math.min(x, width - 1 - x, y, height - 1 - y) <= inset + stride;
      const count = (samples.get(color) ?? 0) + (margin ? marginWeight : 1);
      samples.set(color, count);
      if (count > peak) {
        bg = color;
        peak = count;
      }
    }
  }
  return { red: bg >> 16, green: (bg >> 8) & 255, blue: bg & 255 };
}

function foreground(data: Uint8Array | Uint8ClampedArray, width: number, height: number) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const { red, green, blue } = background(view, width, height);
  const contrast = new Uint8Array(width * height);
  const ink = new Uint8Array(contrast.length);
  for (let i = 0; i < contrast.length; i++) {
    contrast[i] = Math.max(
      Math.abs(view.getUint8(i * 4) - red),
      Math.abs(view.getUint8(i * 4 + 1) - green),
      Math.abs(view.getUint8(i * 4 + 2) - blue),
    );
  }
  // Follow thin outlines through antialiased corners. A single border can pass
  // above and below the normal foreground threshold as it rounds a corner.
  for (let i = 0; i < contrast.length; i++) {
    const delta = contrast[i] ?? 0;
    if (delta >= 64) ink[i] = 1;
    if (
      delta >= 20 &&
      delta < 128 &&
      i >= width &&
      i + width < contrast.length &&
      i % width > 0 &&
      i % width < width - 1
    ) {
      const a = contrast[i - 1] ?? 0,
        b = contrast[i + 1] ?? 0,
        c = contrast[i - width] ?? 0,
        d = contrast[i + width] ?? 0;
      if (Math.min(a, b, c, d) < 8 && Math.max(a, b, c, d) < 128) ink[i] = 2;
    }
  }
  const adjacent = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];
  for (let i = 0; i < ink.length; i++) {
    if (ink[i] !== 2) continue;
    const component = [i];
    ink[i] = 0;
    for (const p of component) {
      for (const offset of adjacent) {
        const next = p + offset;
        if (ink[next] !== 2) continue;
        ink[next] = 0;
        component.push(next);
      }
    }
    for (const p of component) {
      if (component.length >= 32 || (contrast[p] ?? 0) >= 64) ink[p] = 1;
    }
  }
  return ink;
}

// Split at empty rows, then at column gutters. A tall illustration can span many text rows.
function segment(mask: Uint8Array, width: number, height: number) {
  const boxes: Box[] = [];
  const controls = new Set<Box>();
  function isControl(box: Box) {
    if (widthOf(box) <= 2 && heightOf(box) >= 24) return true;
    if (widthOf(box) < Math.max(8, heightOf(box))) return false;
    // Bold letters can have high coverage but rarely have four continuous edges.
    const straight = (x: number, y: number, step: number, span: number) => {
      let run = 0;
      for (let i = 0; i < span; i++) {
        run = mask[y * width + x + step * i] ? run + 1 : 0;
        if (run > span * 0.6) return true;
      }
      return false;
    };
    if (
      straight(box.left, box.top, 1, widthOf(box)) &&
      straight(box.left, box.bottom - 1, 1, widthOf(box)) &&
      straight(box.left, box.top, width, heightOf(box)) &&
      straight(box.right - 1, box.top, width, heightOf(box))
    )
      return true;
    let holes = 0;
    const limit = widthOf(box) * heightOf(box) * 0.16;
    for (let y = box.top; y < box.bottom; y++) {
      for (let x = box.left; x < box.right; x++) {
        if (mask[y * width + x] !== 1 && ++holes > limit) return false;
      }
    }
    return true;
  }
  function rows(left: number, top: number, right: number, bottom: number) {
    let start = top;
    for (let y = top; y <= bottom; y++) {
      let x = left;
      if (y < bottom) {
        while (x < right && mask[y * width + x] !== 1) x++;
        if (x < right) continue;
      }
      if (y > start) columns(left, start, right, y);
      start = y + 1;
    }
  }
  function columns(left: number, top: number, right: number, bottom: number) {
    const parts: Box[] = [];
    let run: Box | undefined;
    for (let x = left; x < right; x++) {
      let first = top,
        last = bottom;
      while (first < bottom && mask[first * width + x] !== 1) first++;
      if (first === bottom) {
        run = undefined;
        continue;
      }
      while (last > first && mask[(last - 1) * width + x] !== 1) last--;
      if (run) {
        run.top = Math.min(run.top, first);
        run.bottom = Math.max(run.bottom, last);
        run.right = x + 1;
      } else {
        run = { left: x, right: x + 1, top: first, bottom: last };
        parts.push(run);
      }
    }
    const groups: Box[] = [];
    for (const part of parts) {
      const prev = groups.at(-1);
      const lineHeight = Math.max(heightOf(part), prev ? heightOf(prev) : 0);
      const gutter = Math.min(48, Math.max(16, lineHeight * 0.65));
      if (isControl(part)) controls.add(part);
      if (prev && !controls.has(part) && !controls.has(prev) && part.left - prev.right < gutter) {
        prev.top = Math.min(prev.top, part.top);
        prev.bottom = Math.max(prev.bottom, part.bottom);
        prev.right = part.right;
      } else {
        groups.push(part);
      }
    }
    for (const box of groups) {
      if (heightOf(box) === 1 && (box.top === 0 || box.bottom === height)) continue;
      if (widthOf(box) * heightOf(box) < 20) continue;
      if (groups.length > 1 && heightOf(box) > 2) {
        rows(box.left, box.top, box.right, box.bottom);
      } else {
        boxes.push(box);
      }
    }
  }
  rows(0, 0, width, height);
  boxes.sort((a, b) => a.top - b.top || a.left - b.left);
  return groupLines(boxes, controls);
}

function groupLines(boxes: Box[], controls: Set<Box>): Region[] {
  const blocks: Box[][] = [];
  const rules = boxes.filter(divider);
  for (const box of boxes) {
    const match =
      !controls.has(box) &&
      blocks.findLast(lines => {
        const prev = lines.at(-1);
        if (!prev || controls.has(prev) || prev.bottom > box.top) return false;
        const h = Math.max(heightOf(box), heightOf(prev));
        return (
          Math.min(heightOf(box), heightOf(prev)) >= h * 0.65 &&
          Math.min(widthOf(box), widthOf(prev)) > h * 1.2 &&
          Math.abs(box.left - prev.left) <= Math.max(3, h * 0.15) &&
          box.top - prev.bottom <= h * 0.85 &&
          !rules.some(
            rule =>
              rule.top >= prev.bottom &&
              rule.bottom <= box.top &&
              rule.left < Math.min(prev.right, box.right) &&
              rule.right > Math.max(prev.left, box.left),
          )
        );
      });
    if (match) match.push(box);
    else blocks.push([box]);
  }
  return blocks.map((lines, index) => ({
    id: index + 1,
    ...bounds(lines),
    ...(lines.length > 1 ? { lines } : {}),
  }));
}

function cropRgba(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  { left, top, right, bottom }: Box,
) {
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

export function analyze(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  groups?: string[],
  focus?: Box,
): Layout {
  const pixels = focus ? cropRgba(data, width, height, focus) : data;
  const scanWidth = focus ? widthOf(focus) : width;
  const scanHeight = focus ? heightOf(focus) : height;
  const regions = segment(foreground(pixels, scanWidth, scanHeight), scanWidth, scanHeight);
  const boxes = findSurfaces(pixels, scanWidth, scanHeight, regions);
  if (focus) {
    const restoreCoordinates = (box: Box) => {
      box.left += focus.left;
      box.right += focus.left;
      box.top += focus.top;
      box.bottom += focus.top;
    };
    for (const region of regions) {
      restoreCoordinates(region);
      region.lines?.forEach(restoreCoordinates);
    }
    boxes.forEach(restoreCoordinates);
  }
  const gaps = neighbors(regions);
  return {
    width,
    height,
    ...(focus ? { focus } : {}),
    regions,
    boxes,
    labelGaps: labelGaps(regions, boxes),
    guides: findGuides(regions),
    gaps,
    ...groupRegions(regions, gaps, groups),
  };
}
