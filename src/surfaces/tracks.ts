import { heightOf, widthOf, type Box } from "../geometry";
import { channelDiff, type ColorAt } from "../pixels";

const MIN_RAIL_SIZE = 10;
const MIN_RAIL_ASPECT = 4;
const RAIL_INK_CONTRAST = 12;
const RAIL_FULL_SPAN_RATIO = 0.9;
const MAX_RAIL_THICKNESS_RATIO = 0.4;
const MIN_HANDLE_RATIO = 0.65;
const MAX_HANDLE_RATIO = 1.6;
const MIN_TRACK_LENGTH_MULTIPLE = 8;
const TRACK_FG_CONTRAST = 8;
const TRACK_BG_TOLERANCE = 5;

// In a connected control, a thin rail crosses almost the entire long axis.
// Inspect the ink on either side to separate a single handle from the rail.
export function splitRail(region: Box, color: ColorAt, width: number, height: number): Box[] {
  const horizontal = widthOf(region) >= heightOf(region);
  const length = horizontal ? widthOf(region) : heightOf(region);
  const size = horizontal ? heightOf(region) : widthOf(region);
  if (
    size < MIN_RAIL_SIZE ||
    length < size * MIN_RAIL_ASPECT ||
    (horizontal ? region.top === 0 || region.bottom === height : region.left === 0 || region.right === width)
  ) {
    return [];
  }
  const first = region.top * width + region.left;
  const along = horizontal ? 1 : width;
  const across = horizontal ? width : 1;
  const ink = (x: number, y: number) => {
    const origin = first + x * along;
    const c = color(origin + y * across);
    return (
      channelDiff(color(origin - across), c) >= RAIL_INK_CONTRAST &&
      channelDiff(color(origin + size * across), c) >= RAIL_INK_CONTRAST
    );
  };
  let low = size;
  let high = 0;
  let start = length;
  let end = 0;
  for (let y = 0; y < size; y++) {
    let a = length;
    let b = 0;
    let count = 0;
    for (let x = 0; x < length; x++) {
      if (!ink(x, y)) continue;
      a = Math.min(a, x);
      b = x + 1;
      count++;
    }
    if (count >= length * RAIL_FULL_SPAN_RATIO) {
      if (high && high !== y) return [];
      low = Math.min(low, y);
      high = y + 1;
    } else {
      if (b - a > size * MAX_HANDLE_RATIO) return [];
      start = Math.min(start, a);
      end = Math.max(end, b);
    }
  }
  if (
    !high ||
    !low ||
    high === size ||
    high - low > size * MAX_RAIL_THICKNESS_RATIO ||
    end - start < size * MIN_HANDLE_RATIO ||
    end - start > size * MAX_HANDLE_RATIO
  ) {
    return [];
  }
  const mid = Math.floor((start + end) / 2);
  for (let y = 1; y < size - 1; y++) {
    if (!ink(mid, y)) return [];
  }
  const { left, top } = region;
  const center = Math.floor((low + high) / 2);
  let from = horizontal ? left : top;
  let to = from + length;
  const origin = from;
  // The initial segmentation can clip the pale, rounded end of a rail.
  while (from > 0 && origin - from < high - low && ink(from - origin - 1, center)) from--;
  while (to < (horizontal ? width : height) && to - origin - length < high - low && ink(to - origin, center)) {
    to++;
  }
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

// A multi-tone progress or stacked bar can split into multiple solid components.
// Chain touching segments that share both cross-axis edges and form one continuous narrow strip.
export function joinTracks(
  parts: Box[],
  color: ColorAt,
  width: number,
  height: number,
  add: (box: Box) => void,
): void {
  for (const horizontal of [true, false]) {
    const [start, end, near, far] = horizontal
      ? (["left", "right", "top", "bottom"] as const)
      : (["top", "bottom", "left", "right"] as const);
    const stride = horizontal ? 1 : width;
    const crossStride = horizontal ? width : 1;
    const length = horizontal ? width : height;
    const span = horizontal ? height : width;
    const candidates = parts
      .filter(b => b[near] > 0 && b[far] < span && b[end] - b[start] >= Math.floor((b[far] - b[near]) * 0.5))
      .sort((a, b) => a[near] - b[near] || a[far] - b[far] || a[start] - b[start]);

    let i = 0;
    while (i < candidates.length) {
      const seed = candidates[i]!;
      const thickness = seed[far] - seed[near];
      let runEnd = i;
      let chainEnd = seed[end];
      while (runEnd + 1 < candidates.length) {
        const next = candidates[runEnd + 1]!;
        const overlap = chainEnd - next[start];
        if (
          next[near] !== seed[near] ||
          next[far] !== seed[far] ||
          overlap < 0 ||
          overlap > thickness / 2
        ) {
          break;
        }
        chainEnd = Math.max(chainEnd, next[end]);
        runEnd++;
      }
      const segmentCount = runEnd - i + 1;
      const runStart = seed[start];
      i = runEnd + 1;
      if (segmentCount < 2 || chainEnd - runStart < MIN_TRACK_LENGTH_MULTIPLE * thickness) continue;

      const origin = seed[near] * crossStride;
      const at = (along: number, across: number) => color(origin + along * stride + across * crossStride);
      const mid = Math.floor(thickness / 2);
      const sampleAlong = Math.min(chainEnd - 1, runStart + thickness);
      const background = at(sampleAlong, -1);
      let valid = true;
      for (let j = runStart + mid; j < chainEnd - mid; j++) {
        if (
          channelDiff(at(j, mid), background) < TRACK_FG_CONTRAST ||
          channelDiff(at(j, -1), background) > TRACK_BG_TOLERANCE ||
          channelDiff(at(j, thickness), background) > TRACK_BG_TOLERANCE
        ) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;

      let first = runStart;
      let last = chainEnd;
      if (first > 1 && channelDiff(at(first - 1, mid), at(first, mid)) < channelDiff(at(first - 1, mid), background)) {
        first--;
      }
      if (
        last < length - 1 &&
        channelDiff(at(last, mid), at(last - 1, mid)) < channelDiff(at(last, mid), background)
      ) {
        last++;
      }
      add({ ...seed, [start]: first, [end]: last });
    }
  }
}
