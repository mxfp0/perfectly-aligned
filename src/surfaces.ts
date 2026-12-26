import { boxKey, type Box } from "./geometry";
import { channelDiff, colorReader, type ColorAt, type RgbaData } from "./pixels";
import { detectOuterBox } from "./surfaces/box";
import { detectDisk } from "./surfaces/disk";
import { joinTracks, splitRail } from "./surfaces/tracks";

export type Surface = Box & { id: `B${number}` };

const MIN_TRACK_THICKNESS = 6;
const MIN_TRACK_FILL_RATIO = 0.8;
const LOSSY_COLOR_TOLERANCE = 3;
const SEED_LOOKAHEAD = 7;

function collectComponents(
  color: ColorAt,
  width: number,
  height: number,
  tolerance: number,
  add: (box: Box) => void,
): Box[] {
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const parts: Box[] = [];
  const matches = (i: number, value: number) =>
    !seen[i] && (tolerance === 0 ? color(i) === value : channelDiff(color(i), value) <= tolerance);

  function component(seed: number, value: number) {
    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;
    let pixels = 0;
    stack.push(seed);
    while (stack.length) {
      const i = stack.pop()!;
      if (seen[i]) continue;
      const y = Math.floor(i / width);
      const row = y * width;
      let start = i;
      let end = i + 1;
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
    const w = right - left;
    const h = bottom - top;
    const bounds = { left, top, right, bottom };
    if (Math.min(w, h) >= MIN_TRACK_THICKNESS && pixels >= MIN_TRACK_FILL_RATIO * w * h) {
      parts.push(bounds);
    }
    const box =
      detectDisk(bounds, pixels, value, color, width, height, tolerance) ??
      detectOuterBox(bounds, pixels, value, color, width, height, tolerance);
    if (box) add(box);
  }

  for (let y = 0; y < height; y++) {
    const rowEnd = (y + 1) * width - SEED_LOOKAHEAD;
    for (let i = y * width; i < rowEnd; i++) {
      if (seen[i]) continue;
      const value = color(i);
      const near =
        tolerance === 0
          ? color(i + 1) === value && color(i + SEED_LOOKAHEAD) === value
          : channelDiff(color(i + 1), value) <= tolerance &&
            channelDiff(color(i + SEED_LOOKAHEAD), value) <= tolerance;
      if (near) component(i, value);
    }
  }
  return parts;
}

// Follow horizontal runs of the same fill independently of the page background.
// This preserves both the enclosing card and controls nested inside it.
// Pass `lossy = true` for JPEG/WebP inputs where flat fills contain ±1..3 compression noise.
export function findSurfaces(
  data: RgbaData,
  width: number,
  height: number,
  regions: Box[] = [],
  lossy = false,
): Surface[] {
  const color = colorReader(data);
  const result = new Map<string, Box>();
  const add = ({ left, top, right, bottom }: Box) =>
    result.set(boxKey({ left, top, right, bottom }), { left, top, right, bottom });

  const parts = collectComponents(color, width, height, 0, add);
  joinTracks(parts, color, width, height, add);

  if (lossy) {
    const existing = [...result.values()];
    const addUnique = (box: Box) => {
      const duplicate = existing.some(
        b =>
          Math.abs(b.left - box.left) <= 2 &&
          Math.abs(b.right - box.right) <= 2 &&
          Math.abs(b.top - box.top) <= 2 &&
          Math.abs(b.bottom - box.bottom) <= 2,
      );
      if (!duplicate) {
        existing.push(box);
        add(box);
      }
    };
    const noisyParts = collectComponents(color, width, height, LOSSY_COLOR_TOLERANCE, addUnique);
    joinTracks(noisyParts, color, width, height, addUnique);
  }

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
      ) {
        result.delete(key);
      }
    }
    add(handle);
  }
  return [...result.values()]
    .sort((a, b) => a.top - b.top || a.left - b.left)
    .map((box, i) => ({ id: `B${i + 1}`, ...box }));
}
