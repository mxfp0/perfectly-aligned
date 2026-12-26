import {
  bounds,
  centerXOf,
  heightOf,
  neighbors,
  offsetBox,
  widthOf,
  type Box,
  type Gap,
  type Region,
} from "./geometry";
import { groupRegions, labelGaps, type Grouping } from "./groups";
import { divider, findGuides, type Guide } from "./guides";
import { colorReader, cropRgba, quantizeRgb, type ColorAt, type RgbaData } from "./pixels";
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
// Bucket by 6-bit RGB so slight JPEG noise or subtle gradients aggregate instead of losing to a solid card,
// while still returning the dominant exact RGB inside the winning bucket.
function background(color: ColorAt, width: number, height: number) {
  if (width <= 0 || height <= 0) return { red: 255, green: 255, blue: 255 };
  const bucketWeight = new Map<number, number>();
  const bucketExact = new Map<number, Map<number, number>>();
  let bestBucket = 0;
  let peakBucket = 0;
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 50000)));
  const shortSide = Math.min(width, height);
  const inset = Math.min(2, Math.floor((shortSide - 1) / 2));
  const marginWeight = 1 + shortSide / (8 * stride);

  for (let y = inset; y < height - inset; y += stride) {
    for (let x = inset; x < width - inset; x += stride) {
      const rgb = color(y * width + x);
      const bucket = quantizeRgb(rgb, 2);
      const margin = Math.min(x, width - 1 - x, y, height - 1 - y) <= inset + stride;
      const weight = margin ? marginWeight : 1;
      const nextWeight = (bucketWeight.get(bucket) ?? 0) + weight;
      bucketWeight.set(bucket, nextWeight);
      let exact = bucketExact.get(bucket);
      if (!exact) {
        exact = new Map();
        bucketExact.set(bucket, exact);
      }
      exact.set(rgb, (exact.get(rgb) ?? 0) + weight);
      if (nextWeight > peakBucket) {
        bestBucket = bucket;
        peakBucket = nextWeight;
      }
    }
  }
  let bg = 0;
  let peakExact = 0;
  for (const [rgb, count] of bucketExact.get(bestBucket) ?? []) {
    if (count > peakExact) {
      bg = rgb;
      peakExact = count;
    }
  }
  return { red: bg >> 16, green: (bg >> 8) & 255, blue: bg & 255 };
}

function foreground(data: RgbaData, width: number, height: number): Uint8Array {
  const size = width * height;
  const ink = new Uint8Array(size);
  if (size === 0) return ink;
  const color = colorReader(data);
  const { red, green, blue } = background(color, width, height);
  const contrast = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const base = i * 4;
    contrast[i] = Math.max(
      Math.abs((data[base] ?? 0) - red),
      Math.abs((data[base + 1] ?? 0) - green),
      Math.abs((data[base + 2] ?? 0) - blue),
    );
  }
  // Follow thin outlines through antialiased corners and full-bleed rules.
  // A single border can pass above and below the normal foreground threshold as it rounds a corner.
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      const delta = contrast[i] ?? 0;
      if (delta >= 64) ink[i] = 1;
      if (delta >= 20 && delta < 128) {
        let minNeighbor = 255;
        let maxNeighbor = 0;
        let neighborCount = 0;
        if (x > 0) {
          const v = contrast[i - 1] ?? 0;
          if (v < minNeighbor) minNeighbor = v;
          if (v > maxNeighbor) maxNeighbor = v;
          neighborCount++;
        }
        if (x + 1 < width) {
          const v = contrast[i + 1] ?? 0;
          if (v < minNeighbor) minNeighbor = v;
          if (v > maxNeighbor) maxNeighbor = v;
          neighborCount++;
        }
        if (y > 0) {
          const v = contrast[i - width] ?? 0;
          if (v < minNeighbor) minNeighbor = v;
          if (v > maxNeighbor) maxNeighbor = v;
          neighborCount++;
        }
        if (y + 1 < height) {
          const v = contrast[i + width] ?? 0;
          if (v < minNeighbor) minNeighbor = v;
          if (v > maxNeighbor) maxNeighbor = v;
          neighborCount++;
        }
        if (neighborCount > 0 && minNeighbor < 8 && maxNeighbor < 128) ink[i] = 2;
      }
    }
  }
  for (let i = 0; i < ink.length; i++) {
    if (ink[i] !== 2) continue;
    const component = [i];
    ink[i] = 0;
    for (let idx = 0; idx < component.length; idx++) {
      const p = component[idx]!;
      const px = p % width;
      const py = (p - px) / width;
      const yMin = py > 0 ? py - 1 : 0;
      const yMax = py + 1 < height ? py + 1 : height - 1;
      const xMin = px > 0 ? px - 1 : 0;
      const xMax = px + 1 < width ? px + 1 : width - 1;
      for (let ny = yMin; ny <= yMax; ny++) {
        const nrow = ny * width;
        for (let nx = xMin; nx <= xMax; nx++) {
          const next = nrow + nx;
          if (ink[next] !== 2) continue;
          ink[next] = 0;
          component.push(next);
        }
      }
    }
    for (const p of component) {
      if (component.length >= 32 || (contrast[p] ?? 0) >= 64) ink[p] = 1;
    }
  }
  return ink;
}

// Split at empty rows, then at column gutters. A tall illustration can span many text rows.
function segment(mask: Uint8Array, width: number, height: number): Region[] {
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
    ) {
      return true;
    }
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
      let first = top;
      let last = bottom;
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
      if (widthOf(box) === 1 && (box.left === 0 || box.right === width)) continue;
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

type LineAlignment = "left" | "right" | "center";
type LineBlock = { lines: Box[]; alignment?: LineAlignment };

function lineAlignmentMatches(prev: Box, box: Box, tol: number, fixed?: LineAlignment): LineAlignment | undefined {
  const left = Math.abs(box.left - prev.left) <= tol;
  const right = Math.abs(box.right - prev.right) <= tol;
  const center = Math.abs(centerXOf(box) - centerXOf(prev)) <= tol;
  if (fixed) {
    if (fixed === "left") return left ? "left" : undefined;
    if (fixed === "right") return right ? "right" : undefined;
    return center ? "center" : undefined;
  }
  // Prefer left > right > center when a two-line block starts with equal-width lines.
  if (left && !right) return "left";
  if (right && !left) return "right";
  if (left && right) return undefined; // Defer locking alignment until line widths differ.
  return center ? "center" : undefined;
}

function groupLines(boxes: Box[], controls: Set<Box>): Region[] {
  const blocks: LineBlock[] = [];
  const rules = boxes.filter(divider);
  for (const box of boxes) {
    let matched: LineBlock | undefined;
    let nextAlignment: LineAlignment | undefined;
    if (!controls.has(box)) {
      for (let i = blocks.length - 1; i >= 0; i--) {
        const block = blocks[i]!;
        const prev = block.lines.at(-1);
        if (!prev || controls.has(prev) || prev.bottom > box.top) continue;
        const h = Math.max(heightOf(box), heightOf(prev));
        if (Math.min(heightOf(box), heightOf(prev)) < h * 0.65) continue;
        // Require the previous line to be wider than a single character, while permitting
        // a short trailing word (orphan) on the final line of a paragraph.
        if (widthOf(prev) <= h * 1.2 || widthOf(box) < h * 0.4) continue;
        if (box.top - prev.bottom > h * 0.85) continue;
        const tol = Math.max(3, h * 0.15);
        const left = Math.abs(box.left - prev.left) <= tol;
        const right = Math.abs(box.right - prev.right) <= tol;
        const center = Math.abs(centerXOf(box) - centerXOf(prev)) <= tol;
        const aligns = block.alignment
          ? lineAlignmentMatches(prev, box, tol, block.alignment) !== undefined
          : left || right || center;
        if (!aligns) continue;
        const blocked = rules.some(
          rule =>
            rule.top >= prev.bottom &&
            rule.bottom <= box.top &&
            rule.left < Math.min(prev.right, box.right) &&
            rule.right > Math.max(prev.left, box.left),
        );
        if (blocked) continue;
        matched = block;
        nextAlignment = block.alignment ?? lineAlignmentMatches(prev, box, tol);
        break;
      }
    }
    if (matched) {
      matched.lines.push(box);
      if (nextAlignment) matched.alignment = nextAlignment;
    } else {
      blocks.push({ lines: [box] });
    }
  }
  return blocks.map(({ lines }, index) => ({
    id: index + 1,
    ...bounds(lines),
    ...(lines.length > 1 ? { lines } : {}),
  }));
}

export type AnalyzeOptions = { lossy?: boolean };

export function analyze(
  data: RgbaData,
  width: number,
  height: number,
  groups?: string[],
  focus?: Box,
  options?: AnalyzeOptions,
): Layout {
  const pixels = focus ? cropRgba(data, width, height, focus) : data;
  const scanWidth = focus ? widthOf(focus) : width;
  const scanHeight = focus ? heightOf(focus) : height;
  const localRegions = segment(foreground(pixels, scanWidth, scanHeight), scanWidth, scanHeight);
  const localBoxes = findSurfaces(pixels, scanWidth, scanHeight, localRegions, Boolean(options?.lossy));
  const regions: Region[] = focus
    ? localRegions.map(region => ({
        ...offsetBox(region, focus.left, focus.top),
        ...(region.lines ? { lines: region.lines.map(line => offsetBox(line, focus.left, focus.top)) } : {}),
      }))
    : localRegions;
  const boxes: Surface[] = focus ? localBoxes.map(box => offsetBox(box, focus.left, focus.top)) : localBoxes;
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
