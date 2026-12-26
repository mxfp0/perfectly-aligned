import type { Layout } from "./analyze";
import type { Axis, Box, Region } from "./geometry";

const edges = { x: ["left", "right", "centerX"], y: ["top", "bottom", "centerY"] } as const;
export const alignmentTolerance = 4;
type Edge = (typeof edges)[Axis][number];
export type Guide = {
  axis: Axis;
  edge: Edge;
  at: number;
  source: "divider" | "shared";
  members: { id: number; offset: number }[];
};
export type Snap = {
  at: number;
  edge: Edge;
  source: Guide["source"] | "edge" | "center";
  count: number;
  offset: number;
};
export type Point = { x: number; y: number; snapX?: Snap; snapY?: Snap };

function coordinate(box: Box, edge: Edge) {
  if (edge === "centerX") return (box.left + box.right) / 2;
  if (edge === "centerY") return (box.top + box.bottom) / 2;
  return box[edge];
}

export function divider(box: Box) {
  const w = box.right - box.left,
    h = box.bottom - box.top;
  return Math.min(w, h) <= 2 && Math.max(w, h) >= 24;
}

// Cluster like edges only. Always snap to a measured coordinate, never to an average
// between pixels. A divider outranks glyphs whose first ink may be slightly inset.
export function findGuides(regions: Region[]): Guide[] {
  const guides: Guide[] = [];
  for (const axis of ["x", "y"] as const) {
    for (const edge of edges[axis]) {
      const ordered = regions.map(box => ({ box, pos: coordinate(box, edge) })).sort((a, b) => a.pos - b.pos);
      for (let i = 0; i < ordered.length;) {
        const first = ordered[i];
        if (!first) break;
        let end = i + 1;
        while ((ordered[end]?.pos ?? Infinity) - first.pos <= alignmentTolerance) end++;
        const group = ordered.slice(i, end);
        i = end;
        const rule = group.find(item => divider(item.box));
        if (group.length < 2 && (!rule || edge.startsWith("center"))) continue;
        const at = (rule ?? group[Math.floor((group.length - 1) / 2)] ?? first).pos;
        guides.push({
          axis,
          edge,
          at,
          source: rule ? "divider" : "shared",
          members: group.map(({ box, pos }) => ({ id: box.id, offset: pos - at })),
        });
      }
    }
  }
  return guides.sort((a, b) => b.members.length - a.members.length);
}

function nearest(
  layout: Layout,
  point: Point,
  axis: Axis,
  radius: number,
  boxesOnly: boolean,
): Snap | undefined {
  const n = point[axis];
  const nearby = (box: Box) =>
    axis === "x"
      ? point.y >= box.top - radius && point.y <= box.bottom + radius
      : point.x >= box.left - radius && point.x <= box.right + radius;
  let best: Snap | undefined;
  let score = Infinity;
  function consider(snap: Snap, bonus: number) {
    const distance = Math.abs(n - snap.at);
    if (distance > radius || distance - bonus >= score) return;
    score = distance - bonus;
    best = snap;
  }
  for (const guide of boxesOnly ? [] : layout.guides) {
    if (guide.axis !== axis || Math.abs(n - guide.at) > radius) continue;
    const local = guide.members.find(m => {
      const r = layout.regions[m.id - 1];
      return r && nearby(r);
    });
    consider(
      {
        at: guide.at,
        edge: guide.edge,
        count: guide.members.length,
        source: guide.source,
        offset: local?.offset ?? 0,
      },
      guide.edge.startsWith("center") ? 0 : Math.min(alignmentTolerance, radius),
    );
  }
  for (const region of boxesOnly ? layout.boxes : layout.regions) {
    if (!nearby(region)) continue;
    for (const box of [region, ...("lines" in region ? (region.lines ?? []) : [])]) {
      if (!nearby(box)) continue;
      for (const edge of edges[axis]) {
        const center = edge.startsWith("center");
        const at = coordinate(box, edge);
        consider({ at, edge, source: center ? "center" : "edge", count: 1, offset: 0 }, center ? -1 : 0);
      }
    }
  }
  return best;
}

export function snapPoint(layout: Layout, point: Point, radius = 8, boxesOnly = false): Point {
  const snapX = nearest(layout, point, "x", radius, boxesOnly);
  const snapY = nearest(layout, point, "y", radius, boxesOnly);
  return { x: snapX?.at ?? point.x, y: snapY?.at ?? point.y, snapX, snapY };
}
