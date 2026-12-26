export type Box = { left: number; top: number; right: number; bottom: number };
export type Region = Box & { id: number; lines?: Box[] };
export type Axis = "x" | "y";
export type Gap<Id = number> = { axis: Axis; from: Id; to: Id; px: number };

export const widthOf = (box: Box) => box.right - box.left;
export const heightOf = (box: Box) => box.bottom - box.top;

export function bounds(boxes: Box[]): Box {
  return {
    left: Math.min(...boxes.map(b => b.left)),
    top: Math.min(...boxes.map(b => b.top)),
    right: Math.max(...boxes.map(b => b.right)),
    bottom: Math.max(...boxes.map(b => b.bottom)),
  };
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
