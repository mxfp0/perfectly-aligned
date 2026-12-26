import { containsBox, type Box, type Region } from "./geometry";
import type { Group } from "./groups";
import type { Point } from "./guides";
import type { Surface } from "./surfaces";

export type Selectable = Region | Group | Surface;
export type Selection =
  | { kind: "regions"; a: Selectable; b?: Selectable }
  | { kind: "guide"; point: Point }
  | { kind: "ruler"; a: Point; b: Point };

export function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function between(a: Box, b: Box) {
  return {
    x: Math.max(0, b.left - a.right, a.left - b.right),
    y: Math.max(0, b.top - a.bottom, a.top - b.bottom),
    left: b.left - a.left,
    top: b.top - a.top,
  };
}

export function nestedPair(a: Selectable, b: Selectable) {
  if (containsBox(a, b)) return { outer: a, inner: b };
  if (containsBox(b, a)) return { outer: b, inner: a };
  return undefined;
}

export function compare(selection?: Selection) {
  if (selection?.kind !== "regions" || !selection.b) return undefined;
  const { a, b } = selection;
  const { x, y, left, top } = between(a, b);
  const right = b.right - a.right;
  const bottom = b.bottom - a.bottom;
  const nested = nestedPair(a, b);
  return {
    from: a.id,
    to: b.id,
    gap: { x, y },
    insets: nested
      ? {
          outer: nested.outer.id,
          inner: nested.inner.id,
          left: Math.abs(left),
          top: Math.abs(top),
          right: Math.abs(right),
          bottom: Math.abs(bottom),
        }
      : undefined,
    delta: { left, top, right, bottom, centerX: (left + right) / 2, centerY: (top + bottom) / 2 },
  };
}
