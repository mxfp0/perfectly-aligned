import type { Layout } from "./analyze";
import {
  areaOf,
  containsBox,
  heightOf,
  strictlyEncloses,
  widthOf,
  type Axis,
  type Box,
  type Gap,
  type Region,
} from "./geometry";
import { divider } from "./guides";
import type { Surface } from "./surfaces";

const edges = {
  x: ["left", "right", "top", "bottom"],
  y: ["top", "bottom", "left", "right"],
} as const;

const ENCLOSURE_MATCH_TOLERANCE = 2;

export type Boundary = {
  group: string;
  side: "before" | "after";
  inside: Gap;
  outside: Gap;
  evidence?: { divider?: number; surface?: Surface["id"] };
};

function matchesSurface(region: Box, surface: Box): boolean {
  return (
    Math.abs(region.left - surface.left) <= ENCLOSURE_MATCH_TOLERANCE &&
    Math.abs(region.right - surface.right) <= ENCLOSURE_MATCH_TOLERANCE &&
    Math.abs(region.top - surface.top) <= ENCLOSURE_MATCH_TOLERANCE &&
    Math.abs(region.bottom - surface.bottom) <= ENCLOSURE_MATCH_TOLERANCE
  );
}

function crossesAxis(box: Box, axis: Axis): boolean {
  return divider(box) && (axis === "x" ? heightOf(box) > widthOf(box) : widthOf(box) > heightOf(box));
}

export function groupContext({
  groups,
  regions,
  boxes,
}: Pick<Layout, "groups" | "regions" | "boxes">): Boundary[] {
  const observations: Boundary[] = [];
  if (!groups.length) return observations;
  const byId = new Map(regions.map(region => [region.id, region]));
  const surfaces = boxes.toSorted((a, b) => areaOf(a) - areaOf(b) || a.id.localeCompare(b.id));

  for (const group of groups) {
    const memberIds = new Set(group.members);
    const members = group.members.map(id => byId.get(id)).filter((region): region is Region => !!region);
    if (members.length < 2 || members.length !== group.members.length || members.some(divider)) continue;
    const enclosing = surfaces.filter(surface => strictlyEncloses(surface, group));

    for (const axis of ["x", "y"] as const) {
      const [start, end, near, far] = edges[axis];
      const ordered = members.toSorted((a, b) => a[start] - b[start]);
      let laneStart = -Infinity;
      let laneEnd = Infinity;
      for (const member of ordered) {
        laneStart = Math.max(laneStart, member[near]);
        laneEnd = Math.min(laneEnd, member[far]);
      }
      // A single lane and nonoverlapping projections give each end one inward neighbor.
      if (laneStart >= laneEnd || ordered.some((member, i) => i > 0 && member[start] < ordered[i - 1]![end])) {
        continue;
      }

      const others = regions.filter(
        region =>
          !memberIds.has(region.id) &&
          !(containsBox(region, group, ENCLOSURE_MATCH_TOLERANCE) && enclosing.some(s => matchesSurface(region, s))) &&
          region[near] < laneEnd &&
          region[far] > laneStart,
      );
      const rules: Region[] = [];
      const content: Region[] = [];
      for (const region of others) (crossesAxis(region, axis) ? rules : content).push(region);

      for (const side of ["before", "after"] as const) {
        const before = side === "before";
        const insideFrom = before ? ordered[0]! : ordered.at(-2)!;
        const insideTo = before ? ordered[1]! : ordered.at(-1)!;
        const inside = { axis, from: insideFrom.id, to: insideTo.id, px: insideTo[start] - insideFrom[end] };
        if (
          inside.px > 0 &&
          others.some(region => region[start] < insideTo[start] && region[end] > insideFrom[end])
        ) {
          continue;
        }

        const member = before ? insideFrom : insideTo;
        let neighbor: Region | undefined;
        let px = Infinity;
        for (const region of content) {
          if (before ? region[start] >= member[start] : region[end] <= member[end]) continue;
          const distance = before ? member[start] - region[end] : region[start] - member[end];
          // An overlapping item obscures the edge. Equal candidates leave the neighbor ambiguous.
          if (distance < 0) {
            neighbor = undefined;
            break;
          }
          if (distance === px) neighbor = undefined;
          if (distance < px) {
            neighbor = region;
            px = distance;
          }
        }
        if (!neighbor) continue;

        const from = before ? neighbor : member;
        const to = before ? member : neighbor;
        const rule = rules.find(
          region =>
            region[start] >= from[end] &&
            region[end] <= to[start] &&
            region[near] <= Math.max(laneStart, neighbor[near]) &&
            region[far] >= Math.min(laneEnd, neighbor[far]),
        );
        const surface = enclosing.find(box =>
          before ? neighbor[end] <= box[start] : neighbor[start] >= box[end],
        );
        const evidence: Boundary["evidence"] = {};
        if (rule) evidence.divider = rule.id;
        if (surface) evidence.surface = surface.id;
        observations.push({
          group: group.id,
          side,
          inside,
          outside: { axis, from: from.id, to: to.id, px },
          ...(rule || surface ? { evidence } : {}),
        });
      }
    }
  }
  return observations;
}
