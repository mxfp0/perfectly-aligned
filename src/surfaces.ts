import { heightOf, widthOf, type Box } from "./geometry";

export type Surface = Box & { id: `B${number}` };
type ColorAt = (index: number) => number;

function difference(a: number, b: number) {
  return Math.max(
    Math.abs((a >> 16) - (b >> 16)),
    Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)),
    Math.abs((a & 255) - (b & 255)),
  );
}

function uniform(colors: number[], fraction: number, tolerance: number) {
  return colors.some(c => colors.filter(o => difference(o, c) < tolerance).length >= colors.length * fraction);
}

const directions = Array.from({ length: 32 }, (_, i) => {
  const angle = (i * 2 * Math.PI) / 32;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});
type RadialSample = (dir: (typeof directions)[number], offset: number) => number;

// A badge can hide one side of its parent. Extend that edge only when the
// opposite side is intact and the other axis supplies the missing diameter.
function restoreDiameter(
  b: Box,
  diameter: number,
  color: ColorAt,
  fill: number,
  x: number,
  y: number,
  width: number,
) {
  const horizontal = widthOf(b) < diameter;
  const first = horizontal ? y * width + b.left + 1 : (b.top + 1) * width + x;
  const last = horizontal ? y * width + b.right - 2 : (b.bottom - 2) * width + x;
  const hideStart = color(first) !== fill;
  if (hideStart === (color(last) !== fill)) return;
  const [start, end] = horizontal ? (["left", "right"] as const) : (["top", "bottom"] as const);
  if (hideStart) b[start] = b[end] - diameter;
  else b[end] = b[start] + diameter;
}

// Pick the outline thickness supported by the most visible arcs. A rim
// may have the same color as the page over part of its circumference.
function rimWidth(sample: RadialSample, stroke: number, radius: number, room: number) {
  let growth = 0,
    best = directions.length / 4;
  for (let depth = 1; depth <= Math.min(6, room - 3); depth++) {
    let matches = 0;
    for (const dir of directions) {
      const inside = sample(dir, depth - 0.75),
        outside = sample(dir, depth + 0.75);
      const contrast = difference(stroke, outside);
      if (
        contrast >= 5 &&
        difference(inside, stroke) < contrast * 0.3 &&
        difference(outside, sample(dir, depth + 1.6)) < contrast * 0.35
      )
        matches++;
    }
    if (matches > best) {
      growth = depth;
      best = matches;
    }
  }
  return growth > radius / 3 ? 0 : growth;
}

function disk(
  box: Box,
  pixels: number,
  fill: number,
  color: ColorAt,
  width: number,
  height: number,
): Box | undefined {
  const w = widthOf(box),
    h = heightOf(box);
  const min = Math.min(w, h),
    density = pixels / (w * h);
  if (
    min < 9 ||
    Math.abs(w - h) > Math.max(3, Math.max(w, h) * 0.05) ||
    density < (min >= 40 ? 0.5 : 0.6) ||
    density > 0.94
  )
    return;
  const room = (b: Box) => Math.min(b.left, b.top, width - b.right, height - b.bottom);
  if (room(box) < 5) return;
  const x = Math.floor((box.left + box.right) / 2),
    y = Math.floor((box.top + box.bottom) / 2);
  const fringe = (p: number, step: number) =>
    difference(color(p), fill) < difference(color(p), color(p + step)) ? 1 : 0;
  const b = {
    left: box.left - fringe(y * width + box.left - 1, -1),
    right: box.right + fringe(y * width + box.right, 1),
    top: box.top - fringe((box.top - 1) * width + x, -width),
    bottom: box.bottom + fringe(box.bottom * width + x, width),
  };
  const diameter = Math.max(widthOf(b), heightOf(b)),
    missing = Math.abs(widthOf(b) - heightOf(b));
  if (diameter < 12 || missing > Math.max(2, diameter * 0.05) || missing + 3 > room(b)) return;
  const large = diameter >= 40;
  if (large && missing) restoreDiameter(b, diameter, color, fill, x, y, width);

  const { left, right, top, bottom } = b;
  const cx = (left + right) / 2,
    cy = (top + bottom) / 2,
    radius = diameter / 2;
  const sample: RadialSample = (dir, offset) => {
    const px = Math.floor(cx + dir.x * (radius + offset)),
      py = Math.floor(cy + dir.y * (radius + offset));
    if (px < 0 || py < 0 || px >= width || py >= height) return -1;
    return color(py * width + px);
  };
  // Reject letter strokes and counters, where the fill quickly reappears.
  let supported = 0,
    clear = 0,
    returning = 0;
  for (const dir of directions) {
    if (sample(dir, -1.6) === fill && difference(sample(dir, 1), fill) >= 6) supported++;
    if (difference(sample(dir, 2), fill) >= 6) clear++;
    for (let d = 3; d <= 10; d++) {
      if (sample(dir, d) === fill) {
        returning++;
        break;
      }
    }
  }
  if (supported < (large ? 23 : 29) || clear < 24 || returning >= 6) return;

  const rim = [
    color(y * width + left - 1),
    color(y * width + right),
    color((top - 1) * width + x),
    color(bottom * width + x),
  ];
  if (!uniform(rim, 1, 6)) return large && uniform(rim, 0.75, 6) ? b : undefined;
  const stroke = rimWidth(sample, rim[0]!, radius, room(b));
  return { left: left - stroke, top: top - stroke, right: right + stroke, bottom: bottom + stroke };
}

// Inspect the center of each side. Thick text strokes, holes in letters and
// page backgrounds can all look like solid controls to a flood fill.
function outerBox(
  box: Box,
  pixels: number,
  fill: number,
  color: ColorAt,
  width: number,
  height: number,
): Box | undefined {
  const { left, top, right, bottom } = box;
  const w = widthOf(box),
    h = heightOf(box);
  if (w < 12 || h < 12 || w >= width || h >= height || pixels < 0.25 * w * h) return;
  if ((top === 0 || bottom === height) && (left === 0 || right === width)) return;
  const cx = left + Math.floor(w / 2),
    cy = top + Math.floor(h / 2);
  const sides = [
    { at: cy * width + left, step: -1, tangent: width, room: left, span: h },
    { at: cy * width + right - 1, step: 1, tangent: width, room: width - right, span: h },
    { at: top * width + cx, step: -width, tangent: 1, room: top, span: w },
    { at: (bottom - 1) * width + cx, step: width, tangent: 1, room: height - bottom, span: w },
  ];
  const inset = Math.max(1, Math.floor(Math.min(w, h) * 0.08));
  const solid = Math.min(w, h) >= 32 && pixels >= 0.62 * w * h;
  const hidden = sides.map(({ at, step }) => color(at - step * inset) !== fill && color(at) !== fill);
  if (hidden.filter(Boolean).length > (solid ? 1 : 0)) return;
  if (!solid) {
    for (const { at, step, tangent, span } of sides) {
      // A solid rounded control is widest through the middle. Recesses
      // between strokes often make the middle of a letter narrower.
      const quarter = Math.floor(span / 4) * tangent;
      for (const p of [at - quarter, at + quarter]) {
        if (color(p) !== fill && color(p - step * (inset + 1)) !== fill) return;
      }
      for (let d = 0; d <= inset + 1; d++) {
        const p = at - step * d;
        if (color(p) === fill) break;
        if (color(p - quarter) === fill || color(p + quarter) === fill) return;
      }
      if (pixels < 0.62 * w * h) {
        const offset = Math.floor(span / 5) * tangent;
        if (color(at - offset) !== fill || color(at + offset) !== fill) return;
        if (Math.min(w, h) < 24 && color(at - step) !== fill) return;
      }
    }
  }

  // Distinguish a 1–4 px outline from a partially covered antialiased edge.
  const border = sides.map(({ at, step, tangent, room }) => {
    for (let d = Math.min(4, room - 1); d >= 1; d--) {
      const p = at + step * d;
      if (d === 4 && color(at + step) !== color(p)) continue;
      if (d === 3 && difference(fill, color(at + step)) > difference(fill, color(p)) + 3) continue;
      if (
        difference(color(p), color(p + step)) >= 4 &&
        difference(color(p - tangent), color(p + step - tangent)) >= 4 &&
        difference(color(p + tangent), color(p + step + tangent)) >= 4
      )
        return d;
    }
    return 0;
  });
  const visible = border.filter((_, i) => !hidden[i]);
  if (visible.length === 3) {
    if (!visible[0] || new Set(visible).size !== 1) return;
    border[hidden.indexOf(true)] = visible[0]!;
  }
  const outlined = border.filter(d => d > 0).length >= 3;
  const growth = outlined
    ? border
    : sides.map(({ at, step, room }) => {
        if (room < 2) return 0;
        const edge = color(at + step);
        return difference(edge, fill) < difference(edge, color(at + step * 2)) ? 1 : 0;
      });
  if (growth.some((value, i) => value > sides[i]!.room)) return;
  const rim = sides.map(({ at, step }, i) => color(at + step * growth[i]!));
  if (outlined && !uniform(rim, 0.75, 12)) return;
  const margin = outlined && Math.max(w, h) >= Math.min(w, h) * 2 ? 2 : 3;
  const outside: number[] = [];
  let returning = 0;
  for (const [i, { at, step, tangent, span, room }] of sides.entries()) {
    const depth = growth[i]! + margin;
    if (depth > room) continue;
    const end = at + step * depth;
    const half = Math.floor(span / 2);
    for (const k of [-half, -(half >> 1), 0, half >> 1, half - 1]) outside.push(color(end + k * tangent));
    for (let d = 5; d <= Math.min(room, 18); d++) {
      if (color(at + d * step) === fill) {
        returning++;
        break;
      }
    }
  }
  if (outside.length < 6 || !uniform(outside, solid ? 0.8 : 0.9, 9)) return;
  if (
    outside.filter(c => difference(c, fill) < 8).length >= outside.length * 0.75 &&
    rim.every(c => difference(c, fill) < 8)
  )
    return;
  if (returning >= 3) {
    // A hollow shape with no straight edge could be the counter of a
    // letter. Require clear space around it before treating it as a box.
    const straight = sides.filter(({ at, step, tangent, span }, i) => {
      const p = at + step * growth[i]!,
        offset = Math.floor(span / 3) * tangent;
      return color(p) !== fill && color(p) === color(p - offset) && color(p) === color(p + offset);
    });
    if (!outlined || outside.filter(c => c === fill).length < outside.length * (straight.length >= 2 ? 0.9 : 1))
      return;
  }
  return {
    left: left - growth[0]!,
    right: right + growth[1]!,
    top: top - growth[2]!,
    bottom: bottom + growth[3]!,
  };
}

// In a connected control, a thin rail crosses almost the entire long axis.
// Inspect the ink on either side to separate a single handle from the rail.
function splitRail(region: Box, color: ColorAt, width: number, height: number): Box[] {
  const horizontal = widthOf(region) >= heightOf(region);
  const length = horizontal ? widthOf(region) : heightOf(region);
  const size = horizontal ? heightOf(region) : widthOf(region);
  if (
    size < 10 ||
    length < size * 4 ||
    (horizontal ? region.top === 0 || region.bottom === height : region.left === 0 || region.right === width)
  )
    return [];
  const first = region.top * width + region.left;
  const along = horizontal ? 1 : width;
  const across = horizontal ? width : 1;
  const ink = (x: number, y: number) => {
    const origin = first + x * along;
    const c = color(origin + y * across);
    return difference(color(origin - across), c) >= 12 && difference(color(origin + size * across), c) >= 12;
  };
  let low = size,
    high = 0,
    start = length,
    end = 0;
  for (let y = 0; y < size; y++) {
    let a = length,
      b = 0,
      count = 0;
    for (let x = 0; x < length; x++) {
      if (!ink(x, y)) continue;
      a = Math.min(a, x);
      b = x + 1;
      count++;
    }
    if (count >= length * 0.9) {
      if (high && high !== y) return [];
      low = Math.min(low, y);
      high = y + 1;
    } else {
      if (b - a > size * 1.6) return [];
      start = Math.min(start, a);
      end = Math.max(end, b);
    }
  }
  if (
    !high ||
    !low ||
    high === size ||
    high - low > size * 0.4 ||
    end - start < size * 0.65 ||
    end - start > size * 1.6
  )
    return [];
  const mid = Math.floor((start + end) / 2);
  for (let y = 1; y < size - 1; y++) if (!ink(mid, y)) return [];
  const { left, top } = region;
  const center = Math.floor((low + high) / 2);
  let from = horizontal ? left : top;
  let to = from + length;
  const origin = from;
  // The initial segmentation can clip the pale, rounded end of a rail.
  while (from > 0 && origin - from < high - low && ink(from - origin - 1, center)) from--;
  while (to < (horizontal ? width : height) && to - origin - length < high - low && ink(to - origin, center))
    to++;
  return horizontal
    ? [
        { left: from, right: to, top: top + low, bottom: top + high },
        { ...region, left: left + start, right: left + end },
      ]
    : [
        { top: from, bottom: to, left: left + low, right: left + high },
        { ...region, top: top + start, bottom: top + end },
      ];
}

// A two-tone progress bar can be split into two solid components. Verify
// they touch, share both edges and occupy one continuous narrow strip.
function joinTracks(parts: Box[], color: ColorAt, width: number, height: number, add: (box: Box) => void) {
  for (const horizontal of [true, false]) {
    const [start, end, near, far] = horizontal
      ? (["left", "right", "top", "bottom"] as const)
      : (["top", "bottom", "left", "right"] as const);
    const stride = horizontal ? 1 : width;
    const length = horizontal ? width : height,
      span = horizontal ? height : width;
    const candidates = parts
      .filter(b => (horizontal ? widthOf(b) > heightOf(b) : heightOf(b) > widthOf(b)))
      .sort((a, b) => a[near] - b[near] || a[far] - b[far] || a[start] - b[start]);
    for (let i = 1; i < candidates.length; i++) {
      const before = candidates[i - 1]!,
        after = candidates[i]!;
      const thickness = before[far] - before[near];
      const overlap = before[end] - after[start];
      if (
        before[near] !== after[near] ||
        before[far] !== after[far] ||
        before[near] === 0 ||
        before[far] === span ||
        overlap < 0 ||
        overlap > thickness / 2 ||
        after[end] - before[start] < 8 * thickness
      )
        continue;
      const origin = before[near] * (horizontal ? width : 1);
      const at = (along: number, across: number) =>
        color(origin + along * stride + across * (horizontal ? width : 1));
      const mid = Math.floor(thickness / 2);
      const background = at(before[start] + thickness, -1);
      let valid = true;
      for (let j = before[start] + mid; j < after[end] - mid; j++) {
        if (
          difference(at(j, mid), background) < 8 ||
          difference(at(j, -1), background) > 5 ||
          difference(at(j, thickness), background) > 5
        ) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      let first = before[start],
        last = after[end];
      if (
        first > 1 &&
        difference(at(first - 1, mid), at(first, mid)) < difference(at(first - 1, mid), background)
      )
        first--;
      if (
        last < length - 1 &&
        difference(at(last, mid), at(last - 1, mid)) < difference(at(last, mid), background)
      )
        last++;
      add({ ...before, [start]: first, [end]: last });
    }
  }
}

// Follow horizontal runs of the same fill independently of the page background.
// This preserves both the enclosing card and controls nested inside it.
export function findSurfaces(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  regions: Box[] = [],
): Surface[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const color: ColorAt = i => view.getUint32(i * 4) >>> 8;
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const parts: Box[] = [];
  const result = new Map<string, Box>();
  const add = ({ left, top, right, bottom }: Box) =>
    result.set(`${left},${top},${right},${bottom}`, { left, top, right, bottom });
  const matches = (i: number, value: number) => !seen[i] && color(i) === value;
  function component(seed: number, value: number) {
    let left = width,
      right = 0,
      top = height,
      bottom = 0,
      pixels = 0;
    stack.push(seed);
    while (stack.length) {
      const i = stack.pop()!;
      if (seen[i]) continue;
      const y = Math.floor(i / width),
        row = y * width;
      let start = i,
        end = i + 1;
      while (start > row && matches(start - 1, value)) start--;
      while (end < row + width && matches(end, value)) end++;
      seen.fill(1, start, end);
      pixels += end - start;
      left = Math.min(left, start - row);
      right = Math.max(right, end - row);
      top = Math.min(y, top);
      bottom = Math.max(y + 1, bottom);
      for (const offset of [-width, width]) {
        if (start + offset < 0 || end + offset > seen.length) continue;
        let run = false;
        for (let p = start + offset; p < end + offset; p++) {
          const next = matches(p, value);
          if (next && !run) stack.push(p);
          run = next;
        }
      }
    }
    const w = right - left,
      h = bottom - top;
    const bounds = { left, top, right, bottom };
    if (Math.min(w, h) >= 6 && Math.max(w, h) >= 2 * Math.min(w, h) && pixels >= 0.8 * w * h)
      parts.push(bounds);
    const box =
      disk(bounds, pixels, value, color, width, height) ??
      outerBox(bounds, pixels, value, color, width, height);
    if (box) add(box);
  }
  for (let y = 0; y < height; y++) {
    for (let i = y * width; i < (y + 1) * width - 7; i++) {
      if (seen[i]) continue;
      const value = color(i);
      if (color(i + 1) === value && color(i + 7) === value) component(i, value);
    }
  }
  joinTracks(parts, color, width, height, add);
  for (const region of regions) {
    const [rail, handle] = splitRail(region, color, width, height);
    if (!rail || !handle) continue;
    add(rail);
    // Both passes can see the same handle. The flat fill can lose its
    // antialiased edge where the two shapes meet.
    for (const [key, b] of result) {
      if (
        Math.abs(b.left - handle.left) <= 2 &&
        Math.abs(b.right - handle.right) <= 2 &&
        Math.abs(b.top - handle.top) <= 2 &&
        Math.abs(b.bottom - handle.bottom) <= 2
      )
        result.delete(key);
    }
    add(handle);
  }
  return [...result.values()]
    .sort((a, b) => a.top - b.top || a.left - b.left)
    .map((box, i) => ({ id: `B${i + 1}`, ...box }));
}
