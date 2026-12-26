export type Box = { left: number; top: number; right: number; bottom: number };
export type Region = Box & { id: number; lines?: Box[] };
export type Axis = "x" | "y";
export type Gap<Id = number> = { axis: Axis; from: Id; to: Id; px: number };

export const widthOf = (box: Box) => box.right - box.left;
export const heightOf = (box: Box) => box.bottom - box.top;
export const areaOf = (box: Box) => widthOf(box) * heightOf(box);
export const centerXOf = (box: Box) => (box.left + box.right) / 2;
export const centerYOf = (box: Box) => (box.top + box.bottom) / 2;
export const boxKey = ({ left, top, right, bottom }: Box) => `${left},${top},${right},${bottom}`;

export function offsetBox<T extends Box>(box: T, dx: number, dy: number): T {
  return {
    ...box,
    left: box.left + dx,
    right: box.right + dx,
    top: box.top + dy,
    bottom: box.bottom + dy,
  };
}

export function containsBox(outer: Box, inner: Box, tolerance = 0): boolean {
  return (
    outer.left <= inner.left + tolerance &&
    outer.top <= inner.top + tolerance &&
    outer.right >= inner.right - tolerance &&
    outer.bottom >= inner.bottom - tolerance
  );
}

export function strictlyEncloses(outer: Box, inner: Box): boolean {
  return containsBox(outer, inner) && areaOf(outer) > areaOf(inner);
}

export function bounds(boxes: Box[]): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const b of boxes) {
    if (b.left < left) left = b.left;
    if (b.top < top) top = b.top;
    if (b.right > right) right = b.right;
    if (b.bottom > bottom) bottom = b.bottom;
  }
  return { left, top, right, bottom };
}

export function neighbors<Id>(regions: (Box & { id: Id })[]): Gap<Id>[] {
  const result: Gap<Id>[] = [];
  for (const a of regions) {
    for (const axis of ["x", "y"] as const) {
      const [start, end, near, far] =
        axis === "x"
          ? (["left", "right", "top", "bottom"] as const)
          : (["top", "bottom", "left", "right"] as const);
      let next: (Box & { id: Id }) | undefined;
      let best = Infinity;
      for (const b of regions) {
        if (b[start] < a[end] || b[far] <= a[near] || b[near] >= a[far]) continue;
        const distance = b[start] - a[end];
        if (distance < best) {
          best = distance;
          next = b;
        }
      }
      if (next) result.push({ axis, from: a.id, to: next.id, px: best });
    }
  }
  return result;
}
