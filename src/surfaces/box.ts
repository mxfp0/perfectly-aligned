import { heightOf, widthOf, type Box } from "../geometry";
import { channelDiff, type ColorAt } from "../pixels";
import { uniformColors } from "./disk";

const MIN_SIDE = 12;
const MIN_FILL_RATIO = 0.25;
const SOLID_MIN_SIDE = 32;
const SOLID_FILL_RATIO = 0.62;
const INSET_FRACTION = 0.08;
const MAX_BORDER_WIDTH = 4;
const BORDER_STEP_CONTRAST = 4;
const RIM_UNIFORMITY_TOLERANCE = 12;
const OUTSIDE_UNIFORMITY_TOLERANCE = 9;
const MIN_OUTSIDE_SAMPLES = 6;
const SAME_FILL_THRESHOLD = 8;
const RETURN_SCAN_MAX = 18;

// Inspect the center of each side. Thick text strokes, holes in letters and
// page backgrounds can all look like solid controls to a flood fill.
export function detectOuterBox(
  box: Box,
  pixels: number,
  fill: number,
  color: ColorAt,
  width: number,
  height: number,
  tolerance = 0,
): Box | undefined {
  const { left, top, right, bottom } = box;
  const w = widthOf(box);
  const h = heightOf(box);
  if (w < MIN_SIDE || h < MIN_SIDE || w >= width || h >= height || pixels < MIN_FILL_RATIO * w * h) {
    return undefined;
  }
  if ((top === 0 || bottom === height) && (left === 0 || right === width)) return undefined;

  const isFill = (c: number) => channelDiff(c, fill) <= tolerance;
  const cx = left + Math.floor(w / 2);
  const cy = top + Math.floor(h / 2);
  const sides = [
    { at: cy * width + left, step: -1, tangent: width, room: left, span: h },
    { at: cy * width + right - 1, step: 1, tangent: width, room: width - right, span: h },
    { at: top * width + cx, step: -width, tangent: 1, room: top, span: w },
    { at: (bottom - 1) * width + cx, step: width, tangent: 1, room: height - bottom, span: w },
  ];
  const inset = Math.max(1, Math.floor(Math.min(w, h) * INSET_FRACTION));
  const solid = Math.min(w, h) >= SOLID_MIN_SIDE && pixels >= SOLID_FILL_RATIO * w * h;
  const hidden = sides.map(({ at, step }) => !isFill(color(at - step * inset)) && !isFill(color(at)));
  if (hidden.filter(Boolean).length > (solid ? 1 : 0)) return undefined;

  if (!solid) {
    for (const { at, step, tangent, span } of sides) {
      // A solid rounded control is widest through the middle. Recesses
      // between strokes often make the middle of a letter narrower.
      const quarter = Math.floor(span / 4) * tangent;
      for (const p of [at - quarter, at + quarter]) {
        if (!isFill(color(p)) && !isFill(color(p - step * (inset + 1)))) return undefined;
      }
      for (let d = 0; d <= inset + 1; d++) {
        const p = at - step * d;
        if (isFill(color(p))) break;
        if (isFill(color(p - quarter)) || isFill(color(p + quarter))) return undefined;
      }
      if (pixels < SOLID_FILL_RATIO * w * h) {
        const offset = Math.floor(span / 5) * tangent;
        if (!isFill(color(at - offset)) || !isFill(color(at + offset))) return undefined;
        if (Math.min(w, h) < 24 && !isFill(color(at - step))) return undefined;
      }
    }
  }

  // Distinguish a 1-4 px outline from a partially covered antialiased edge.
  const border = sides.map(({ at, step, tangent, room }) => {
    for (let d = Math.min(MAX_BORDER_WIDTH, room - 1); d >= 1; d--) {
      const p = at + step * d;
      if (d === 4 && channelDiff(color(at + step), color(p)) > tolerance) continue;
      if (d === 3 && channelDiff(fill, color(at + step)) > channelDiff(fill, color(p)) + 3) continue;
      if (
        channelDiff(color(p), color(p + step)) >= BORDER_STEP_CONTRAST &&
        channelDiff(color(p - tangent), color(p + step - tangent)) >= BORDER_STEP_CONTRAST &&
        channelDiff(color(p + tangent), color(p + step + tangent)) >= BORDER_STEP_CONTRAST
      ) {
        return d;
      }
    }
    return 0;
  });

  const visible = border.filter((_, i) => !hidden[i]);
  if (visible.length === 3) {
    if (!visible[0] || new Set(visible).size !== 1) return undefined;
    border[hidden.indexOf(true)] = visible[0]!;
  }
  const outlined = border.filter(d => d > 0).length >= 3;
  const growth = outlined
    ? border
    : sides.map(({ at, step, room }) => {
        if (room < 2) return 0;
        const edge = color(at + step);
        return channelDiff(edge, fill) < channelDiff(edge, color(at + step * 2)) ? 1 : 0;
      });
  if (growth.some((value, i) => value > sides[i]!.room)) return undefined;

  const rim = sides.map(({ at, step }, i) => color(at + step * growth[i]!));
  if (outlined && !uniformColors(rim, 0.75, RIM_UNIFORMITY_TOLERANCE)) return undefined;

  const margin = outlined && Math.max(w, h) >= Math.min(w, h) * 2 ? 2 : 3;
  const outside: number[] = [];
  let returning = 0;
  for (const [i, { at, step, tangent, span, room }] of sides.entries()) {
    const depth = growth[i]! + margin;
    if (depth > room) continue;
    const end = at + step * depth;
    const half = Math.floor(span / 2);
    for (const k of [-half, -(half >> 1), 0, half >> 1, half - 1]) {
      outside.push(color(end + k * tangent));
    }
    for (let d = 5; d <= Math.min(room, RETURN_SCAN_MAX); d++) {
      if (isFill(color(at + d * step))) {
        returning++;
        break;
      }
    }
  }
  if (outside.length < MIN_OUTSIDE_SAMPLES || !uniformColors(outside, solid ? 0.8 : 0.9, OUTSIDE_UNIFORMITY_TOLERANCE)) {
    return undefined;
  }
  if (
    outside.filter(c => channelDiff(c, fill) < SAME_FILL_THRESHOLD).length >= outside.length * 0.75 &&
    rim.every(c => channelDiff(c, fill) < SAME_FILL_THRESHOLD)
  ) {
    return undefined;
  }
  if (returning >= 3) {
    // A hollow shape with no straight edge could be the counter of a
    // letter. Require clear space around it before treating it as a box.
    const straight = sides.filter(({ at, step, tangent, span }, i) => {
      const p = at + step * growth[i]!;
      const offset = Math.floor(span / 3) * tangent;
      return (
        !isFill(color(p)) &&
        channelDiff(color(p), color(p - offset)) <= tolerance &&
        channelDiff(color(p), color(p + offset)) <= tolerance
      );
    });
    if (!outlined || outside.filter(isFill).length < outside.length * (straight.length >= 2 ? 0.9 : 1)) {
      return undefined;
    }
  }
  return {
    left: left - growth[0]!,
    right: right + growth[1]!,
    top: top - growth[2]!,
    bottom: bottom + growth[3]!,
  };
}
