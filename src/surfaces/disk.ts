import { heightOf, widthOf, type Box } from "../geometry";
import { channelDiff, type ColorAt } from "../pixels";

const RADIAL_SAMPLES = 32;
const MIN_RAW_DIAMETER = 9;
const MIN_DIAMETER = 12;
const LARGE_DIAMETER = 40;
const MIN_ROOM = 5;
const MAX_ASPECT_FRACTION = 0.05;
const MAX_DENSITY = 0.94;
const SMALL_MIN_DENSITY = 0.6;
const LARGE_MIN_DENSITY = 0.5;
const MIN_RIM_CONTRAST = 5;
const MIN_EDGE_CONTRAST = 6;
const MAX_RIM_DEPTH = 6;
const RIM_COLOR_TOLERANCE = 6;

const DIRECTIONS = Array.from({ length: RADIAL_SAMPLES }, (_, i) => {
  const angle = (i * 2 * Math.PI) / RADIAL_SAMPLES;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

type RadialSample = (dir: (typeof DIRECTIONS)[number], offset: number) => number | undefined;

export function uniformColors(colors: number[], fraction: number, tolerance: number): boolean {
  return colors.some(c => colors.filter(o => channelDiff(o, c) < tolerance).length >= colors.length * fraction);
}

// A badge can hide one side of its parent. Extend that edge only when the
// opposite side is intact and the other axis supplies the missing diameter.
function restoreDiameter(
  box: Box,
  diameter: number,
  color: ColorAt,
  fill: number,
  cx: number,
  cy: number,
  width: number,
  tolerance: number,
): Box {
  const horizontal = widthOf(box) < diameter;
  const first = horizontal ? cy * width + box.left + 1 : (box.top + 1) * width + cx;
  const last = horizontal ? cy * width + box.right - 2 : (box.bottom - 2) * width + cx;
  const hideStart = channelDiff(color(first), fill) > tolerance;
  if (hideStart === (channelDiff(color(last), fill) > tolerance)) return box;
  const [start, end] = horizontal ? (["left", "right"] as const) : (["top", "bottom"] as const);
  return hideStart ? { ...box, [start]: box[end] - diameter } : { ...box, [end]: box[start] + diameter };
}

// Pick the outline thickness supported by the most visible arcs. A rim
// may have the same color as the page over part of its circumference.
function rimWidth(sample: RadialSample, stroke: number, radius: number, room: number): number {
  let growth = 0;
  let best = DIRECTIONS.length / 4;
  for (let depth = 1; depth <= Math.min(MAX_RIM_DEPTH, room - 3); depth++) {
    let matches = 0;
    for (const dir of DIRECTIONS) {
      const inside = sample(dir, depth - 0.75);
      const outside = sample(dir, depth + 0.75);
      const farther = sample(dir, depth + 1.6);
      if (inside === undefined || outside === undefined || farther === undefined) continue;
      const contrast = channelDiff(stroke, outside);
      if (
        contrast >= MIN_RIM_CONTRAST &&
        channelDiff(inside, stroke) < contrast * 0.3 &&
        channelDiff(outside, farther) < contrast * 0.35
      ) {
        matches++;
      }
    }
    if (matches > best) {
      growth = depth;
      best = matches;
    }
  }
  return growth > radius / 3 ? 0 : growth;
}

export function detectDisk(
  box: Box,
  pixels: number,
  fill: number,
  color: ColorAt,
  width: number,
  height: number,
  tolerance = 0,
): Box | undefined {
  const w = widthOf(box);
  const h = heightOf(box);
  const min = Math.min(w, h);
  const density = pixels / (w * h);
  if (
    min < MIN_RAW_DIAMETER ||
    Math.abs(w - h) > Math.max(3, Math.max(w, h) * MAX_ASPECT_FRACTION) ||
    density < (min >= LARGE_DIAMETER ? LARGE_MIN_DENSITY : SMALL_MIN_DENSITY) ||
    density > MAX_DENSITY
  ) {
    return undefined;
  }
  const room = (b: Box) => Math.min(b.left, b.top, width - b.right, height - b.bottom);
  if (room(box) < MIN_ROOM) return undefined;
  const cx = Math.floor((box.left + box.right) / 2);
  const cy = Math.floor((box.top + box.bottom) / 2);
  const fringe = (p: number, step: number) =>
    channelDiff(color(p), fill) < channelDiff(color(p), color(p + step)) ? 1 : 0;
  let candidate: Box = {
    left: box.left - fringe(cy * width + box.left - 1, -1),
    right: box.right + fringe(cy * width + box.right, 1),
    top: box.top - fringe((box.top - 1) * width + cx, -width),
    bottom: box.bottom + fringe(box.bottom * width + cx, width),
  };
  const diameter = Math.max(widthOf(candidate), heightOf(candidate));
  const missing = Math.abs(widthOf(candidate) - heightOf(candidate));
  if (diameter < MIN_DIAMETER || missing > Math.max(2, diameter * MAX_ASPECT_FRACTION) || missing + 3 > room(candidate)) {
    return undefined;
  }
  const large = diameter >= LARGE_DIAMETER;
  if (large && missing) {
    candidate = restoreDiameter(candidate, diameter, color, fill, cx, cy, width, tolerance);
  }

  const { left, right, top, bottom } = candidate;
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  const radius = diameter / 2;
  const sample: RadialSample = (dir, offset) => {
    const px = Math.floor(centerX + dir.x * (radius + offset));
    const py = Math.floor(centerY + dir.y * (radius + offset));
    if (px < 0 || py < 0 || px >= width || py >= height) return undefined;
    return color(py * width + px);
  };

  // Reject letter strokes and counters, where the fill quickly reappears.
  let supported = 0;
  let clear = 0;
  let returning = 0;
  for (const dir of DIRECTIONS) {
    const inner = sample(dir, -1.6);
    const outer1 = sample(dir, 1);
    const outer2 = sample(dir, 2);
    if (inner !== undefined && outer1 !== undefined && channelDiff(inner, fill) <= tolerance && channelDiff(outer1, fill) >= MIN_EDGE_CONTRAST) {
      supported++;
    }
    if (outer2 !== undefined && channelDiff(outer2, fill) >= MIN_EDGE_CONTRAST) {
      clear++;
    }
    for (let d = 3; d <= 10; d++) {
      const far = sample(dir, d);
      if (far !== undefined && channelDiff(far, fill) <= tolerance) {
        returning++;
        break;
      }
    }
  }
  if (supported < (large ? 23 : 29) || clear < 24 || returning >= 6) return undefined;

  const rim = [
    color(cy * width + left - 1),
    color(cy * width + right),
    color((top - 1) * width + cx),
    color(bottom * width + cx),
  ];
  if (!uniformColors(rim, 1, RIM_COLOR_TOLERANCE)) {
    return large && uniformColors(rim, 0.75, RIM_COLOR_TOLERANCE) ? candidate : undefined;
  }
  const stroke = rimWidth(sample, rim[0]!, radius, room(candidate));
  return { left: left - stroke, top: top - stroke, right: right + stroke, bottom: bottom + stroke };
}
