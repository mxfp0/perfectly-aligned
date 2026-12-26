import { bounds, heightOf, neighbors, widthOf, type Axis, type Box, type Gap, type Region } from "./geometry";
import { alignmentTolerance, divider } from "./guides";
import type { Surface } from "./surfaces";

export type Group = Box & {
  id: string;
  members: number[];
  source: "suggested" | "specified";
  inside: Gap[];
};
export type Grouping = {
  groups: Group[];
  groupGaps: Gap<number | string>[];
  closerOutside: { group: string; member: number; inside: Gap; outside: Gap }[];
};

function specified(regions: Region[], lists: string[]) {
  const taken = new Set<number>();
  return lists.map(list => {
    if (!/^[1-9]\d*(,[1-9]\d*)+$/.test(list)) {
      throw new Error("Use --group id,id with at least two region IDs from this screenshot.");
    }
    return list.split(",").map(token => {
      const id = Number(token);
      const region = regions[id - 1];
      if (!region) throw new Error(`Unknown region ${token} in --group. Check --mode ids.`);
      if (taken.has(id)) throw new Error(`Region ${id} appears twice. Use disjoint --group lists.`);
      taken.add(id);
      return region;
    });
  });
}

type Link = { a: Region; b: Region; px: number; axis: Axis };

function nearby({ a, b, axis, px }: Link) {
  // Use the nearest lines of text so a long paragraph doesn't attract a distant neighbor.
  const unit = Math.min(heightOf(a.lines?.at(-1) ?? a), heightOf(b.lines?.[0] ?? b));
  const tolerance = Math.max(alignmentTolerance, unit / 5);
  if (axis === "x") {
    const centerDelta = Math.abs(a.top + a.bottom - b.top - b.bottom) / 2;
    return centerDelta <= tolerance && px <= Math.min(unit * 2.5, (widthOf(a) + widthOf(b)) / 2);
  }
  const aligned =
    Math.min(
      Math.abs(a.left - b.left),
      Math.abs(a.right - b.right),
      Math.abs(a.left + a.right - b.left - b.right) / 2,
    ) <= tolerance;
  return aligned && px <= unit * 1.75;
}

function labelOver(a: Box, b: Box, gap: number) {
  return (
    heightOf(a) * 2 <= heightOf(b) &&
    widthOf(a) < widthOf(b) &&
    Math.abs(a.left - b.left) <= alignmentTolerance &&
    gap >= 0 &&
    gap <= heightOf(b)
  );
}

function similarFields(a: Box, b: Box) {
  return (
    (Math.abs(a.left - b.left) <= alignmentTolerance || Math.abs(a.top - b.top) <= alignmentTolerance) &&
    Math.abs(widthOf(a) - widthOf(b)) <= alignmentTolerance &&
    Math.abs(heightOf(a) - heightOf(b)) <= alignmentTolerance
  );
}

// Keep the label's ink bounds even when the regular pass only saw fragments
// of the field. Repetition helps avoid pairing a heading with a single card.
export function labelGaps(regions: Region[], boxes: Surface[]) {
  const pairs = boxes.flatMap(box => {
    if (widthOf(box) < heightOf(box) * 2 || heightOf(box) < 14) return [];
    let label: Region | undefined;
    for (const r of regions) {
      if (r.lines || heightOf(r) < 5 || !labelOver(r, box, box.top - r.bottom)) continue;
      if (!label || r.bottom > label.bottom) label = r;
    }
    return label ? [{ label, box }] : [];
  });
  return pairs
    .filter(({ label, box }) =>
      pairs.some(
        p =>
          p.label !== label &&
          similarFields(p.box, box) &&
          Math.abs(heightOf(p.label) - heightOf(label)) <= alignmentTolerance,
      ),
    )
    .map(({ label, box }) => ({
      label: label.id,
      box: box.id,
      px: box.top - label.bottom,
      topToTop: box.top - label.top,
    }));
}

// A repeated label-over-control pattern can survive an unusually large gap.
function labelPairs(links: Link[]) {
  const candidates = links.filter(
    ({ a, b, axis, px }) => axis === "y" && !a.lines && !b.lines && labelOver(a, b, px),
  );
  const typical = candidates.filter(nearby);
  return candidates.filter(
    link =>
      nearby(link) ||
      typical.some(({ a, b }) => {
        return similarFields(b, link.b) && Math.abs(heightOf(a) - heightOf(link.a)) <= alignmentTolerance;
      }),
  );
}

function suggest(regions: Region[], gaps: Gap[]) {
  const links: Link[] = [];
  for (const { from, to, px, axis } of gaps) {
    const a = regions[from - 1];
    const b = regions[to - 1];
    if (a && b && !divider(a) && !divider(b)) links.push({ a, b, px, axis });
  }
  const used = new Set<Region>();
  const result: Region[][] = [];
  const pair = (a: Region, b: Region) => {
    const items = [a, b];
    result.push(items);
    used.add(a);
    used.add(b);
    return items;
  };
  // Give labels priority over horizontally adjacent inputs in form grids.
  for (const { a, b } of labelPairs(links)) {
    if (!used.has(a) && !used.has(b)) pair(a, b);
  }

  for (const axis of ["x", "y"] as const) {
    const edges = links.filter(g => g.axis === axis && !used.has(g.a) && !used.has(g.b) && nearby(g));
    const closest = new Map<Region, number>();
    for (const { a, b, px } of edges) {
      for (const region of [a, b]) closest.set(region, Math.min(px, closest.get(region) ?? Infinity));
    }
    // Break runs at a pronounced jump in local whitespace, even for identical controls.
    const end = new Map<Region, Region[]>();
    const key = axis === "x" ? "left" : "top";
    edges.sort((a, b) => a.a[key] - b.a[key]);
    for (const { a, b, px } of edges) {
      if (used.has(b)) continue;
      const small = Math.min(closest.get(a) ?? px, closest.get(b) ?? px);
      if (px >= 2 * small && px - small > alignmentTolerance) continue;
      const run = end.get(a);
      if (run) {
        run.push(b);
        used.add(b);
        end.set(b, run);
      } else {
        end.set(b, pair(a, b));
      }
    }
  }
  return result;
}

// Scan directly along each group's axis in both directions so a wide header spanning
// multiple columns is still detected as a closer neighbor for every column below it.
function nearestInDirection(
  regions: Region[],
  member: Region,
  axis: Axis,
  direction: "before" | "after",
): { region: Region; px: number } | undefined {
  const [start, end, near, far] =
    axis === "x"
      ? (["left", "right", "top", "bottom"] as const)
      : (["top", "bottom", "left", "right"] as const);
  let best: Region | undefined;
  let bestPx = Infinity;
  for (const candidate of regions) {
    if (candidate.id === member.id) continue;
    if (candidate[far] <= member[near] || candidate[near] >= member[far]) continue;
    const distance =
      direction === "before" ? member[start] - candidate[end] : candidate[start] - member[end];
    if (distance < 0) continue;
    if (distance < bestPx) {
      bestPx = distance;
      best = candidate;
    }
  }
  return best ? { region: best, px: bestPx } : undefined;
}

function proximityChecks(groups: Group[], owners: Map<number, Group>, regions: Region[]) {
  const bestByKey = new Map<string, Grouping["closerOutside"][number]>();
  for (const group of groups) {
    for (const inside of group.inside) {
      for (const [memberId, direction] of [
        [inside.from, "before"],
        [inside.to, "after"],
      ] as const) {
        const member = regions[memberId - 1];
        if (!member || divider(member)) continue;
        const found = nearestInDirection(regions, member, inside.axis, direction);
        if (!found) continue;
        const { region: other, px } = found;
        if (divider(other) || owners.get(other.id) === group) continue;
        if (px >= inside.px) continue;
        const outside: Gap =
          direction === "before"
            ? { axis: inside.axis, from: other.id, to: member.id, px }
            : { axis: inside.axis, from: member.id, to: other.id, px };
        const key = `${group.id}:${member.id}:${outside.axis}:${outside.from}:${outside.to}`;
        const prev = bestByKey.get(key);
        if (!prev || inside.px > prev.inside.px) {
          bestByKey.set(key, { group: group.id, member: member.id, inside, outside });
        }
      }
    }
  }
  const difference = (check: Grouping["closerOutside"][number]) => check.inside.px - check.outside.px;
  return [...bestByKey.values()].sort((a, b) => difference(b) - difference(a));
}

export function groupRegions(regions: Region[], gaps: Gap[], lists?: string[]): Grouping {
  const runs = lists ? specified(regions, lists) : suggest(regions, gaps);
  if (!runs.length) return { groups: [], groupGaps: [], closerOutside: [] };
  const clusters = runs.map(items => ({ ...bounds(items), items }));
  if (!lists) clusters.sort((a, b) => a.top - b.top || a.left - b.left);
  const groups = clusters.map(({ items, ...box }, index): Group => ({
    id: "G" + (index + 1),
    source: lists ? "specified" : "suggested",
    members: items.map(r => r.id),
    ...box,
    inside: neighbors(items),
  }));
  const owners = new Map<number, Group>();
  for (const group of groups) for (const id of group.members) owners.set(id, group);
  const units = [...groups, ...regions.filter(r => !owners.has(r.id))];
  const groupGaps = neighbors<number | string>(units).filter(
    g => typeof g.from === "string" || typeof g.to === "string",
  );
  return { groups, groupGaps, closerOutside: proximityChecks(groups, owners, regions) };
}
