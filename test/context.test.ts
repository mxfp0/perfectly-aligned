import { expect, test } from "bun:test";
import { analyze } from "../src/analyze";
import { groupContext } from "../src/context";
import { bounds, neighbors, type Gap, type Region } from "../src/geometry";
import type { Surface } from "../src/surfaces";

function region(id: number, left: number, top: number, right: number, bottom: number): Region {
  return { id, left, top, right, bottom };
}

function context(regions: Region[], members: string, boxes: Surface[] = []) {
  const ids = members.split(",").map(Number);
  const selected = ids.map(id => regions.find(region => region.id === id)!);
  return groupContext({
    regions,
    boxes,
    groups: [{ id: "G1", source: "specified", members: ids, ...bounds(selected), inside: neighbors(selected) }],
  });
}

const title = region(2, 20, 20, 90, 30);
const subtitle = region(3, 20, 40, 100, 50);

const vertical = (from: number, to: number, px: number): Gap => ({ axis: "y", from, to, px });

test("the same painted gaps can have different structural evidence", () => {
  function observe(cues: boolean) {
    const w = 320,
      h = 195;
    const pixels = new Uint8Array(w * h * 4).fill(255);
    function paint(left: number, top: number, right: number, bottom: number, shade: number) {
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++) pixels.set([shade, shade, shade, 255], (y * w + x) * 4);
    }
    if (cues) {
      paint(22, 20, 290, 96, 240);
      paint(20, 101, 292, 102, 120);
    }
    for (const y of [35, 74, 108]) paint(38, y, 160, y + 12, 30);
    return groupContext(analyze(pixels, w, h, ["1,2"]));
  }
  const gaps = { inside: { px: 27 }, outside: { px: 22 } };
  const plain = observe(false);
  expect(plain[0]).toMatchObject(gaps);
  expect(plain[0]).not.toHaveProperty("evidence");
  expect(observe(true)[0]).toMatchObject({ ...gaps, evidence: { divider: 3, surface: "B1" } });
});

test("reports equal gaps and a larger exterior gap at the two ends of a group", () => {
  const previous = region(1, 20, 0, 100, 10);
  const next = region(4, 20, 72, 120, 81);
  expect(context([previous, title, subtitle, next], "3,2")).toEqual([
    { group: "G1", side: "before", inside: vertical(2, 3, 10), outside: vertical(1, 2, 10) },
    { group: "G1", side: "after", inside: vertical(2, 3, 10), outside: vertical(3, 4, 22) },
  ]);
});

test("reports a smaller exterior gap with the rule and innermost enclosing surface", () => {
  const rule = region(4, 15, 53, 105, 54);
  const next = region(5, 20, 57, 110, 63);
  const boxes: Surface[] = [
    { id: "B1", left: 0, top: 0, right: 120, bottom: 80 },
    { id: "B2", left: 15, top: 15, right: 110, bottom: 55 },
    { id: "B3", left: 18, top: 18, right: 105, bottom: 52 },
  ];
  const outerRegion = region(1, 15, 15, 110, 55);
  expect(context([outerRegion, title, subtitle, rule, next], "2,3", boxes)).toEqual([
    {
      group: "G1",
      side: "after",
      inside: vertical(2, 3, 10),
      outside: vertical(3, 5, 7),
      evidence: { divider: 4, surface: "B3" },
    },
  ]);
});

test("uses only an adjacent internal edge and an immediate neighbor on the horizontal axis", () => {
  const first = region(1, 0, 0, 20, 10);
  const second = region(2, 24, 0, 34, 10);
  const third = region(3, 43, 0, 53, 10);
  const near = region(4, 53, 5, 70, 15);
  const far = region(5, 85, 0, 95, 10);
  const offLane = region(6, 53, 10, 63, 20);
  expect(context([first, second, third, near, far, offLane], "1,2,3")).toEqual([
    {
      group: "G1",
      side: "after",
      inside: { axis: "x", from: 2, to: 3, px: 9 },
      outside: { axis: "x", from: 3, to: 4, px: 0 },
    },
  ]);
});

test("excludes occupied internal gaps, overlapping edges, and ambiguous branches", () => {
  const occupied = region(1, 20, 33, 60, 38);
  const next = region(4, 20, 72, 120, 81);
  const overlapping = region(5, 20, 47, 80, 55);
  const sideMember = region(6, 100, 40, 130, 50);
  const rival = region(7, 45, 72, 100, 81);
  const centered = region(8, 41, 5, 82, 15);
  expect(context([occupied, title, subtitle, next], "2,3")).toEqual([]);
  expect(context([title, subtitle, next, overlapping], "2,3")).toEqual([]);
  expect(context([title, subtitle, next, sideMember], "2,3,6")).toEqual([]);
  expect(context([title, subtitle, next, rival], "2,3")).toEqual([]);
  expect(context([centered, title, subtitle, next], "2,3")).toHaveLength(2);
});

test("excludes decoration outside the shared lane and a surface shared with the neighbor", () => {
  const next = region(4, 20, 64, 120, 80);
  const partialRule = region(5, 88, 55, 119, 56);
  const boxes: Surface[] = [{ id: "B1", left: 10, top: 10, right: 130, bottom: 90 }];
  expect(context([title, subtitle, next, partialRule], "2,3", boxes)).toEqual([
    { group: "G1", side: "after", inside: vertical(2, 3, 10), outside: vertical(3, 4, 14) },
  ]);
});

test("tolerates a 1 px border discrepancy between an enclosing region and its surface", () => {
  const next = region(4, 20, 64, 120, 80);
  // Enclosing foreground region differs by 1 px from the flood-filled surface box.
  const containerRegion = region(1, 14, 14, 111, 56);
  const boxes: Surface[] = [{ id: "B1", left: 15, top: 15, right: 110, bottom: 55 }];
  expect(context([containerRegion, title, subtitle, next], "2,3", boxes)).toEqual([
    {
      group: "G1",
      side: "after",
      inside: vertical(2, 3, 10),
      outside: vertical(3, 4, 14),
      evidence: { surface: "B1" },
    },
  ]);
});
