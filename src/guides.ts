import type { Layout } from "./analyze";
import { centerXOf, centerYOf, heightOf, widthOf, type Axis, type Box } from "./geometry";
import type { Surface } from "./surfaces";

const edges = { x: ["left", "right", "centerX"], y: ["top", "bottom", "centerY"] } as const;
export const alignmentTolerance = 4;
type Edge = (typeof edges)[Axis][number];
export type Guide<Id = number> = {
  axis: Axis;
  edge: Edge;
  at: number;
  source: "divider" | "shared";
  members: { id: Id; offset: number }[];
};
export type Snap = {
  at: number;
  edge: Edge;
  source: Guide["source"] | "edge" | "center";
  count: number;
  offset: number;
};
export type Point = { x: number; y: number; snapX?: Snap; snapY?: Snap };

function coordinate(box: Box, edge: Edge): number {
  if (edge === "centerX") return centerXOf(box);
  if (edge === "centerY") return centerYOf(box);
  return box[edge];
}

export function divider(box: Box): boolean {
  const w = widthOf(box);
  const h = heightOf(box);
  return Math.min(w, h) <= 2 && Math.max(w, h) >= 24;
}

type OrderedItem<Id> = { box: Box & { id: Id }; pos: number; isRule: boolean };

// Pick densest <= alignmentTolerance clusters within each connected run so a stray outlier
// on the left cannot steal the window anchor and evict a 1 px misaligned peer on the right.
function clusterComponent<Id>(component: OrderedItem<Id>[], edge: Edge, axis: Axis): Guide<Id>[] {
  const out: Guide<Id>[] = [];
  const allowSingletonRule = !edge.startsWith("center");
  let remaining = component;
  while (remaining.length > 0) {
    let bestStart = 0;
    let bestEnd = 1;
    let bestCount = 0;
    let bestHasRule = false;
    let bestDev = Infinity;
    let bestAt = Infinity;
    let bestRulePos = 0;

    let end = 0;
    for (let start = 0; start < remaining.length; start++) {
      const firstPos = remaining[start]!.pos;
      if (end < start + 1) end = start + 1;
      while (end < remaining.length && remaining[end]!.pos - firstPos <= alignmentTolerance) end++;
      const count = end - start;
      let rulePos: number | undefined;
      for (let k = start; k < end; k++) {
        if (remaining[k]!.isRule) {
          rulePos = remaining[k]!.pos;
          break;
        }
      }
      const hasRule = rulePos !== undefined;
      const at = rulePos !== undefined ? rulePos : remaining[start + Math.floor((count - 1) / 2)]!.pos;
      let dev = 0;
      for (let k = start; k < end; k++) dev += Math.abs(remaining[k]!.pos - at);
      const better =
        count > bestCount ||
        (count === bestCount && hasRule !== bestHasRule && hasRule) ||
        (count === bestCount && hasRule === bestHasRule && dev < bestDev) ||
        (count === bestCount && hasRule === bestHasRule && dev === bestDev && at < bestAt);
      if (better) {
        bestStart = start;
        bestEnd = end;
        bestCount = count;
        bestHasRule = hasRule;
        bestDev = dev;
        bestAt = at;
        bestRulePos = at;
      }
      if (end === remaining.length) break;
    }

    if (bestCount < 2 && (!bestHasRule || !allowSingletonRule)) break;
    const at = bestRulePos;
    const members: { id: Id; offset: number }[] = [];
    for (let k = bestStart; k < bestEnd; k++) {
      const item = remaining[k]!;
      members.push({ id: item.box.id, offset: item.pos - at });
    }
    out.push({
      axis,
      edge,
      at,
      source: bestHasRule ? "divider" : "shared",
      members,
    });
    remaining = [...remaining.slice(0, bestStart), ...remaining.slice(bestEnd)];
  }
  return out;
}

// Cluster like edges only. Always snap to a measured coordinate, never to an average
// between pixels. A divider outranks glyphs whose first ink may be slightly inset.
export function findGuides<Id = number>(regions: readonly (Box & { id: Id })[]): Guide<Id>[] {
  const guides: Guide<Id>[] = [];
  for (const axis of ["x", "y"] as const) {
    for (const edge of edges[axis]) {
      const ordered: OrderedItem<Id>[] = regions
        .map(box => ({ box, pos: coordinate(box, edge), isRule: divider(box) }))
        .sort((a, b) => a.pos - b.pos);
      for (let i = 0; i < ordered.length; ) {
        let end = i + 1;
        while (end < ordered.length && ordered[end]!.pos - ordered[end - 1]!.pos <= alignmentTolerance) {
          end++;
        }
        const component = ordered.slice(i, end);
        i = end;
        if (component[component.length - 1]!.pos - component[0]!.pos <= alignmentTolerance) {
          const rule = component.find(item => item.isRule);
          if (component.length < 2 && (!rule || edge.startsWith("center"))) continue;
          const at = (rule ?? component[Math.floor((component.length - 1) / 2)])!.pos;
          guides.push({
            axis,
            edge,
            at,
            source: rule ? "divider" : "shared",
            members: component.map(({ box, pos }) => ({ id: box.id, offset: pos - at })),
          });
        } else {
          guides.push(...clusterComponent(component, edge, axis));
        }
      }
    }
  }
  return guides.sort((a, b) => b.members.length - a.members.length);
}

type BoxGuideCache = { guides: Guide<Surface["id"]>[]; byId: Map<Surface["id"], Surface> };
const boxGuideCache = new WeakMap<Layout, BoxGuideCache>();

function cachedBoxGuides(layout: Layout): BoxGuideCache {
  let cached = boxGuideCache.get(layout);
  if (!cached) {
    cached = {
      guides: findGuides(layout.boxes),
      byId: new Map(layout.boxes.map(box => [box.id, box])),
    };
    boxGuideCache.set(layout, cached);
  }
  return cached;
}

function crossDistance(box: Box, point: Point, axis: Axis): number {
  if (axis === "x") {
    if (point.y < box.top) return box.top - point.y;
    if (point.y > box.bottom) return point.y - box.bottom;
    return 0;
  }
  if (point.x < box.left) return box.left - point.x;
  if (point.x > box.right) return point.x - box.right;
  return 0;
}

function nearest(layout: Layout, point: Point, axis: Axis, radius: number, boxesOnly: boolean): Snap | undefined {
  const n = point[axis];
  const nearby = (box: Box) => crossDistance(box, point, axis) <= radius;
  let best: Snap | undefined;
  let score = Infinity;
  function consider(snap: Snap, bonus: number) {
    const distance = Math.abs(n - snap.at);
    if (distance > radius || distance - bonus >= score) return;
    score = distance - bonus;
    best = snap;
  }
  if (boxesOnly) {
    const { guides, byId } = cachedBoxGuides(layout);
    for (const guide of guides) {
      if (guide.axis !== axis || Math.abs(n - guide.at) > radius) continue;
      let closestMember: { offset: number; dist: number } | undefined;
      for (const member of guide.members) {
        const box = byId.get(member.id);
        if (!box || !nearby(box)) continue;
        const dist = crossDistance(box, point, axis);
        if (!closestMember || dist < closestMember.dist) {
          closestMember = { offset: member.offset, dist };
        }
      }
      consider(
        {
          at: guide.at,
          edge: guide.edge,
          count: guide.members.length,
          source: guide.source,
          offset: closestMember?.offset ?? 0,
        },
        guide.edge.startsWith("center") ? 0 : Math.min(alignmentTolerance, radius),
      );
    }
  } else {
    for (const guide of layout.guides) {
      if (guide.axis !== axis || Math.abs(n - guide.at) > radius) continue;
      let closestMember: { offset: number; dist: number } | undefined;
      for (const member of guide.members) {
        const box = layout.regions[member.id - 1];
        if (!box || !nearby(box)) continue;
        const dist = crossDistance(box, point, axis);
        if (!closestMember || dist < closestMember.dist) {
          closestMember = { offset: member.offset, dist };
        }
      }
      consider(
        {
          at: guide.at,
          edge: guide.edge,
          count: guide.members.length,
          source: guide.source,
          offset: closestMember?.offset ?? 0,
        },
        guide.edge.startsWith("center") ? 0 : Math.min(alignmentTolerance, radius),
      );
    }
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
