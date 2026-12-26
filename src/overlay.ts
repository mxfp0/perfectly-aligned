import type { Layout } from "./analyze";
import { bounds, heightOf, widthOf, type Box, type Region } from "./geometry";
import type { Group } from "./groups";
import type { Surface } from "./surfaces";
import { alignmentTolerance, type Point } from "./guides";
import { advance, labelPaths, maskScale } from "./labels";

export const modes = ["spacing", "groups", "guides", "ids", "boxes", "grid", "original"] as const;
export type Mode = (typeof modes)[number];
export type Selection =
  | { kind: "regions"; a: Region | Group | Surface; b?: Region | Group | Surface }
  | { kind: "guide"; point: Point }
  | { kind: "ruler"; a: Point; b: Point };

export const cyan = "#60f5e1",
  amber = "#ffbc79",
  ink = "#101929";
const clamp = (x: number, min: number, max: number) => Math.min(Math.max(x, min), max);

function coordinateLabel(axis: "x" | "y", position: number, offset: number) {
  const delta = offset > 0 ? "+" + offset : String(offset);
  return axis + " " + position + (offset ? " " + delta : "");
}

export function between(a: Box, b: Box) {
  return {
    x: Math.max(0, b.left - a.right, a.left - b.right),
    y: Math.max(0, b.top - a.bottom, a.top - b.bottom),
    left: b.left - a.left,
    top: b.top - a.top,
  };
}

function nestedPair(a: Region | Group | Surface, b: Region | Group | Surface) {
  const inside = (inner: Box, outer: Box) =>
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom;
  if (inside(b, a)) return { outer: a, inner: b };
  if (inside(a, b)) return { outer: b, inner: a };
}

export function compare(selection?: Selection) {
  if (selection?.kind !== "regions" || !selection.b) return;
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

type Mark =
  | { kind: "line"; x: number; y: number; x2: number; y2: number; color: string; dashed: boolean }
  | { kind: "tag"; x: number; y: number; tw: number; text: string; color: string; group?: string }
  | { kind: "outline"; box: Box; color: string; opacity: number }
  | { kind: "grid"; size: number; alpha: number; stroke: number };

export function plot(
  layout: Layout,
  mode: Mode,
  step: number,
  selection?: Selection,
  displayWidth?: number,
): { u: number; marks: Mark[] } {
  const { width: w, height: h, regions, gaps, guides } = layout;
  const u = clamp(w / (displayWidth ?? 1000), 0.9, Math.min(maskScale, w / 420));
  const compact = displayWidth !== undefined && displayWidth < 590;
  const marks: Mark[] = [];
  const tags: Extract<Mark, { kind: "tag" }>[] = [];
  const labelWidth = (text: string) => (text.length * advance + (compact ? 8 : 12)) * u;
  function line(x: number, y: number, x2: number, y2: number, color: string, dashed = false) {
    marks.push({ kind: "line", x, y, x2, y2, color, dashed });
  }
  function tag(x: number, y: number, text: string, color: string, group?: string) {
    if (compact) text = text.replace(/ px$/, "").replace(/^x /, "");
    const tw = labelWidth(text);
    x = clamp(x, tw / 2 + u, w - tw / 2 - u);
    y = clamp(y, 11 * u, h - 11 * u);
    tags.push({ kind: "tag", x, y, tw, text, color, group });
  }
  function horizontal(x1: number, x2: number, y: number, color: string) {
    line(x1, y, x2, y, color);
    for (const x of [x1, x2]) line(x, y - 5 * u, x, y + 5 * u, color);
    tag((x1 + x2) / 2, y + (x2 - x1 < (compact ? 40 : 62) * u ? 17 * u : 0), `${x2 - x1} px`, color);
  }
  function vertical(y1: number, y2: number, x: number, side = -1, labelY = (y1 + y2) / 2, color = amber) {
    const middle = (y1 + y2) / 2;
    const labelX = x + side * (compact ? 25 : 41) * u;
    line(x, y1, x, y2, color);
    for (const y of [y1, y2]) line(x - 5 * u, y, x + 5 * u, y, color);
    line(x, middle, x + side * 10 * u, labelY, color);
    line(x + side * 10 * u, labelY, labelX, labelY, color);
    tag(labelX, labelY, `${y2 - y1} px`, color);
  }
  function outline(box: Box, color: string, opacity: number) {
    marks.push({ kind: "outline", box, color, opacity });
  }
  function grid(full: boolean) {
    if (step <= 0) return;
    let major = step * 4;
    while (major < 60 * u) major *= 2;
    for (const size of [step, major]) {
      const stroke = Math.min(u, size / 7);
      const alpha = (size === step ? 0.16 : 0.36) * (full ? 1 : 0.46);
      marks.push({ kind: "grid", size, stroke, alpha });
    }
    if (full) {
      for (let x = major; x < w - 12 * u; x += major) tag(x, 12 * u, String(x), cyan);
      for (let y = major; y < h - 8 * u; y += major) tag(18 * u, y, String(y), cyan);
    }
  }
  function spacing() {
    const frame = bounds(regions);
    for (const edge of ["left", "right"] as const) {
      const guide = guides.find(g => g.edge === edge && Math.abs(g.at - frame[edge]) <= alignmentTolerance);
      if (guide) frame[edge] = guide.at;
    }
    const rule = regions.find(r => heightOf(r) <= 2 && widthOf(r) >= 0.8 * widthOf(frame));
    const y = rule?.top ?? Math.max(12 * u, frame.top - 18 * u);
    line(frame.left, 0, frame.left, h, cyan, true);
    line(frame.right, 0, frame.right, h, cyan, true);
    if (frame.left > 54 * u) horizontal(0, frame.left, y, cyan);
    if (w - frame.right > 54 * u) horizontal(frame.right, w, y, cyan);
    if (widthOf(frame) > 85 * u) horizontal(frame.left, frame.right, y, cyan);

    const gutter = frame.left - (compact ? 12 : 22) * u;
    let last = -Infinity;
    for (const gap of gaps) {
      const a = regions[gap.from - 1],
        b = regions[gap.to - 1];
      if (!a || !b || gap.axis !== "y" || Math.abs(a.left - frame.left) > alignmentTolerance || gap.px <= 0)
        continue;
      const middle = (a.bottom + b.top) / 2;
      let labelY = Math.max(middle, last + 23 * u);
      if (labelY >= y) labelY = Math.max(labelY, y + 23 * u);
      if (Math.abs(labelY - y) < 22 * u || labelY - middle > 17 * u) continue;
      if (gutter >= (compact ? 42 : 60) * u) {
        line(gutter, a.bottom, a.left, a.bottom, amber, true);
        line(gutter, b.top, b.left, b.top, amber, true);
        vertical(a.bottom, b.top, gutter, -1, labelY);
      } else if (gap.px > 21 * u) {
        vertical(a.bottom, b.top, Math.max(a.left, b.left) + 8 * u, 1, labelY);
      } else continue;
      last = labelY;
    }

    for (const gap of gaps) {
      const a = regions[gap.from - 1],
        b = regions[gap.to - 1];
      if (!a || !b || gap.axis !== "x" || gap.px <= 0) continue;
      if (Math.min(heightOf(a), heightOf(b)) < (compact ? 18 : 22) * u) continue;
      const middle = Math.round((Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2);
      if (Math.abs(middle - y) < 22 * u) continue;
      line(a.right, a.top, a.right, a.bottom, amber, true);
      line(b.left, b.top, b.left, b.bottom, amber, true);
      horizontal(a.right, b.left, middle, amber);
    }
  }
  function showGuides() {
    for (const region of regions) outline(region, cyan, 0.38);
    const anchor = guides.find(a => a.edge === "left");
    const right = guides.find(a => a.edge === "right");
    const center = guides.find(a => a.edge === "centerX" && a.members.length >= 2);
    const columns = guides.filter(g => g.edge === "left" || g.edge === "right");
    for (const g of columns.slice(0, 12)) {
      line(g.at, 0, g.at, h, cyan, true);
    }
    if (center) {
      line(center.at, 0, center.at, h, cyan, true);
      tag(center.at, 15 * u, `x ${center.at}`, cyan);
    }
    if (right) tag(right.at, h - 15 * u, `x ${right.at}`, cyan);
    if (!anchor || anchor.members.length < 2) {
      // A single row can have shared top edges and no shared left edge.
      const row =
        guides.find(g => g.edge === "top" && g.members.length > 1) ??
        guides.find(g => g.axis === "y" && g.members.length > 1);
      if (!row) return;
      line(0, row.at, w, row.at, cyan, true);
      const above = row.at > 27 * u;
      for (const { id, offset } of row.members) {
        const region = regions[id - 1];
        if (!region) continue;
        const color = offset ? amber : cyan;
        const x = (region.left + region.right) / 2;
        const y = row.at + offset;
        const labelY = row.at + (above ? -15 : 15) * u;
        outline(region, color, 0.95);
        line(x, y, x, labelY, color);
        tag(x, labelY, coordinateLabel("y", y, offset), color);
      }
      return;
    }
    const side = anchor.at >= (compact ? 62 : 89) * u ? -1 : 1;
    let last = -Infinity,
      lastTop = -Infinity;
    for (const region of regions) {
      const member = anchor.members.find(m => m.id === region.id);
      if (!member) continue;
      const { offset } = member;
      const color = offset ? amber : cyan;
      outline(region, color, 0.95);
      const top =
        guides.find(g => g.edge === "top" && g.members.some(m => m.id === region.id))?.at ?? region.top;
      const topLabel = Math.max(top, lastTop + 23 * u);
      if (top >= 11 * u && topLabel - top <= 14 * u && topLabel < h - 34 * u) {
        line(region.left, top, w - 59 * u, top, cyan, true);
        line(w - 59 * u, top, w - 31 * u, topLabel, cyan);
        tag(w - 31 * u, topLabel, `y ${top}`, cyan);
        lastTop = topLabel;
      }
      const y = side < 0 ? (region.top + region.bottom) / 2 : region.top;
      const labelY = Math.max(side < 0 ? y : y - 12 * u, last + 23 * u);
      if (labelY - y > 17 * u) continue;
      const x = anchor.at + side * (compact ? 36 : 59) * u;
      line(x, labelY, region.left, y, color);
      tag(x, labelY, coordinateLabel("x", region.left, offset), color);
      last = labelY;
    }
  }
  function showIds(items: Region[] | Surface[]) {
    for (const region of items) {
      outline(region, cyan, 0.95);
      const label = String(region.id);
      const box = typeof region.id === "string";
      const container = box && widthOf(region) > 100 * u && heightOf(region) > 55 * u;
      const rail =
        box &&
        Math.min(widthOf(region), heightOf(region)) < 12 * u &&
        Math.max(widthOf(region), heightOf(region)) > 90 * u;
      const y =
        container || (rail && heightOf(region) > widthOf(region))
          ? region.top
          : (region.top + region.bottom) / 2;
      const half = labelWidth(label) / 2;
      const atEdge = container || (rail && widthOf(region) > heightOf(region));
      let x = atEdge ? region.left + half : (region.left + region.right) / 2;
      if (atEdge && tags.some(t => Math.abs(x - t.x) < half + t.tw / 2 + u && Math.abs(y - t.y) < 22 * u))
        x = region.right - half;
      tag(x, y, label, cyan);
    }
  }
  function groupLabel(group: Group) {
    const { inside } = group;
    const simple = inside.length > 0 && inside.length <= 4 && inside.every(g => g.axis === inside[0]?.axis);
    const distances = simple ? inside.map(g => g.px).join("·") + (compact ? "" : " px") : "";
    const idWidth = labelWidth(group.id),
      gapWidth = distances ? labelWidth(distances) : 0;
    const span = idWidth + (gapWidth ? gapWidth + 2 * u : 0);
    const mid = clamp((group.top + group.bottom) / 2, 11 * u, h - 11 * u);
    const options = [
      { x: group.left - span - 9 * u, y: mid },
      { x: group.right + 9 * u, y: mid },
      { x: group.right - span - 4 * u, y: group.top + 8 * u },
      { x: group.left + 4 * u, y: group.top - 13 * u },
      { x: group.left + 4 * u, y: group.bottom + 13 * u },
    ];
    const { x, y } = options.find(
      ({ x, y }) =>
        x >= u &&
        x + span <= w - u &&
        y >= 11 * u &&
        y <= h - 11 * u &&
        !regions.some(
          r =>
            r.bottom - r.top > 2 &&
            r.top < y + 10 * u &&
            r.bottom > y - 10 * u &&
            r.left < x + span &&
            r.right > x,
        ) &&
        !tags.some(t => Math.abs(t.y - y) < 22 * u && t.x - t.tw / 2 < x + span && t.x + t.tw / 2 > x),
    ) ?? { x: clamp(group.left + 4 * u, u, w - span - u), y: group.top + 13 * u };
    if (x + span < group.left) line(x + span, y, group.left, y, cyan);
    if (x > group.right) line(group.right, y, x, y, cyan);
    tag(x + idWidth / 2, y, group.id, cyan, group.id);
    if (distances) tag(x + span - gapWidth / 2, y, distances, amber, group.id);
  }
  function showGroups() {
    for (const group of layout.groups) {
      outline(group, cyan, 0.95);
      for (const id of group.members) {
        const member = regions[id - 1];
        if (member) outline(member, cyan, 0.38);
      }
      for (const gap of group.inside) {
        const a = regions[gap.from - 1],
          b = regions[gap.to - 1];
        if (!a || !b) continue;
        if (gap.axis === "x") {
          const y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2;
          line(a.right, y, b.left, y, amber);
          for (const x of [a.right, b.left]) line(x, y - 3 * u, x, y + 3 * u, amber);
        } else {
          const x = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2;
          line(x, a.bottom, x, b.top, amber);
          for (const y of [a.bottom, b.top]) line(x - 3 * u, y, x + 3 * u, y, amber);
        }
      }

      groupLabel(group);
    }
    const shown = new Set<string>();
    for (const { inside, outside } of layout.closerOutside) {
      const key = outside.axis + outside.from;
      if (inside.px - outside.px <= alignmentTolerance || shown.has(key)) continue;
      const a = regions[outside.from - 1],
        b = regions[outside.to - 1];
      if (!a || !b) continue;
      const violet = "#d6b6ff";
      if (outside.axis === "y") {
        const x = Math.min(a.left, b.left) - 7 * u;
        if (x < (compact ? 24 : 52) * u) continue;
        vertical(a.bottom, b.top, x, -1, undefined, violet);
      } else {
        const y = Math.min(a.top, b.top) - 30 * u;
        if (y < 11 * u) continue;
        horizontal(a.right, b.left, y, violet);
      }
      shown.add(key);
    }
  }
  function crosshair(point: Point, labels: boolean) {
    const { x, y, snapX, snapY } = point;
    const free = !snapX && !snapY;
    if (snapX || (labels && free)) {
      line(x, 0, x, h, cyan, true);
      if (labels) tag(x, y > h / 2 ? 18 * u : h - 18 * u, `x ${x}`, cyan);
    }
    if (snapY || (labels && free)) {
      line(0, y, w, y, amber, true);
      if (labels) tag(x > w / 2 ? 32 * u : w - 32 * u, y, `y ${y}`, amber);
    }
  }
  function measure(sel: Selection) {
    if (sel.kind === "guide") return crosshair(sel.point, true);
    if (sel.kind === "ruler") {
      crosshair(sel.a, false);
      crosshair(sel.b, false);
      const x1 = Math.min(sel.a.x, sel.b.x),
        x2 = Math.max(sel.a.x, sel.b.x);
      const y1 = Math.min(sel.a.y, sel.b.y),
        y2 = Math.max(sel.a.y, sel.b.y);
      if (x2 > x1) horizontal(x1, x2, sel.a.y, cyan);
      if (y2 > y1) vertical(y1, y2, sel.b.x, sel.b.x < 60 * u ? 1 : -1);
      return;
    }
    const { a, b } = sel;
    outline(a, cyan, 1);
    line(a.left, 0, a.left, h, cyan, true);
    line(0, a.top, w, a.top, cyan, true);
    if (!b) return;
    outline(b, amber, 1);
    const pair = nestedPair(a, b);
    if (pair) {
      const { inner, outer } = pair;
      const x = (inner.left + inner.right) / 2,
        y = (inner.top + inner.bottom) / 2;
      if (inner.left > outer.left) horizontal(outer.left, inner.left, y, cyan);
      if (inner.right < outer.right) horizontal(inner.right, outer.right, y, cyan);
      const side = x < 60 * u ? 1 : -1;
      if (inner.top > outer.top) vertical(outer.top, inner.top, x, side);
      if (inner.bottom < outer.bottom) vertical(inner.bottom, outer.bottom, x, side);
      return;
    }
    const gap = between(a, b);
    if (gap.x)
      horizontal(
        Math.min(a.right, b.right),
        Math.max(a.left, b.left),
        Math.round((Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2),
        cyan,
      );
    if (gap.y) {
      const x = Math.min(a.left, b.left);
      vertical(Math.min(a.bottom, b.bottom), Math.max(a.top, b.top), x, x < 60 * u ? 1 : -1);
    }
  }
  if (mode !== "original") {
    if (mode === "spacing" || mode === "grid") grid(mode === "grid");
    if (!selection || (selection.kind === "regions" && !selection.b)) {
      if (mode === "ids") showIds(regions);
      if (mode === "boxes") {
        showIds(layout.boxes);
        for (const hint of layout.labelGaps) {
          const label = regions[hint.label - 1],
            box = layout.boxes.find(b => b.id === hint.box);
          if (!box || !label || box.right - label.right < 100 * u || hint.px < 2) continue;
          vertical(label.bottom, box.top, box.right - 16 * u);
        }
      }
      if (mode === "groups") showGroups();
    }
    if (selection) measure(selection);
    else if (regions.length && mode === "spacing") spacing();
    else if (mode === "guides") showGuides();
  }
  return { u, marks: marks.concat(tags) };
}

export function overlay(
  layout: Layout,
  mode: Mode,
  step: number,
  selection?: Selection,
  displayWidth?: number,
): string {
  const { width: w, height: h } = layout;
  const { u, marks } = plot(layout, mode, step, selection, displayWidth);
  const parts = marks.map(mark => {
    switch (mark.kind) {
      case "grid": {
        const { size, stroke, alpha } = mark;
        return `<defs><pattern id="g${size}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">
          <path d="M0 ${size}V0H${size}" fill="none" stroke="${ink}" stroke-width="${3 * stroke}" opacity="${alpha}"/>
          <path d="M0 ${size}V0H${size}" fill="none" stroke="${cyan}" stroke-width="${1.5 * stroke}" opacity="${alpha}"/>
        </pattern></defs><rect width="${w}" height="${h}" fill="url(#g${size})"/>`;
      }
      case "line": {
        const { x, y, x2, y2, color, dashed } = mark;
        const path = `M${x} ${y}L${x2} ${y2}`;
        const dash = dashed ? ` stroke-dasharray="${4 * u} ${3 * u}" opacity=".82"` : "";
        return `<path d="${path}" stroke="${ink}" stroke-width="${2.5 * u}" opacity=".45"/>
          <path d="${path}" stroke="${color}" stroke-width="${u}"${dash}/>`;
      }
      case "outline": {
        const { box, color, opacity } = mark;
        const rect = `x="${box.left}" y="${box.top}" width="${widthOf(box)}" height="${heightOf(box)}"`;
        return `<g opacity="${opacity}"><rect ${rect} fill="none" stroke="${ink}" stroke-width="${2 * u}"/>
          <rect ${rect} fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="${u}"/></g>`;
      }
      case "tag": {
        const { x, y, tw, color, text, group } = mark;
        const target = group ? ` data-group="${group}"` : "";
        return `<rect${target} x="${x - tw / 2}" y="${y - 10 * u}" width="${tw}" height="${20 * u}" rx="${4 * u}" fill="${color}" stroke="${ink}" stroke-width="${u}"/>
          <g fill="${ink}">${labelPaths(text, x, y, u)}</g>`;
      }
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join("")}</svg>`;
}
