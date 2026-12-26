import { expect, test } from "bun:test";
import { analyze } from "../src/analyze";
import type { Box } from "../src/geometry";

test("focusing inside a colored panel recovers its contents in screenshot coordinates", () => {
  const width = 360;
  const height = 270;
  const size = width * height * 4;
  const data = new Uint8ClampedArray(new ArrayBuffer(size + 8), 4, size);
  const focus = { left: 75, top: 51, right: 292, bottom: 234 };

  function draw(left: number, top: number, right: number, bottom: number, rgba: number[]) {
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) data.set(rgba, (y * width + x) * 4);
  }

  const ink = [235, 240, 240, 255];
  draw(0, 0, width, height, [249, 246, 236, 255]);
  draw(18, 16, 50, 33, [0, 0, 0, 255]);
  draw(65, 44, 295, 238, [15, 84, 125, 255]);
  for (const y of [63, 79]) for (let x = 95; x < 145; x += 9) draw(x, y, x + 5, y + 9, ink);
  for (const left of [95, 202]) {
    for (let x = left; x < left + 35; x += 9) draw(x, 114, x + 5, 123, ink);
    draw(left, 132, left + 83, 162, [195, 214, 220, 255]);
  }

  const full = analyze(data, width, height);
  expect(full).not.toHaveProperty("focus");
  expect(full.regions).toEqual([
    { id: 1, left: 18, top: 16, right: 50, bottom: 33 },
    { id: 2, left: 65, top: 44, right: 295, bottom: 238 },
  ]);

  const layout = analyze(data, width, height, ["2,4", "3,5"], focus);
  expect(layout).toMatchObject({ width, height, focus });
  expect(layout.regions).toEqual([
    {
      id: 1,
      left: 95,
      top: 63,
      right: 145,
      bottom: 88,
      lines: [
        { left: 95, top: 63, right: 145, bottom: 72 },
        { left: 95, top: 79, right: 145, bottom: 88 },
      ],
    },
    { id: 2, left: 95, top: 114, right: 127, bottom: 123 },
    { id: 3, left: 202, top: 114, right: 234, bottom: 123 },
    { id: 4, left: 95, top: 132, right: 178, bottom: 162 },
    { id: 5, left: 202, top: 132, right: 285, bottom: 162 },
  ]);
  expect(layout.boxes).toEqual([
    { id: "B1", left: 95, top: 132, right: 178, bottom: 162 },
    { id: "B2", left: 202, top: 132, right: 285, bottom: 162 },
  ]);
  expect(layout.labelGaps).toEqual([
    { label: 2, box: "B1", px: 9, topToTop: 18 },
    { label: 3, box: "B2", px: 9, topToTop: 18 },
  ]);
  expect(layout.guides).toContainEqual({
    axis: "x",
    edge: "left",
    at: 202,
    source: "shared",
    members: [
      { id: 3, offset: 0 },
      { id: 5, offset: 0 },
    ],
  });
  expect(layout.guides).toContainEqual({
    axis: "y",
    edge: "centerY",
    at: 118.5,
    source: "shared",
    members: [
      { id: 2, offset: 0 },
      { id: 3, offset: 0 },
    ],
  });
  expect(layout.groups[0]).toEqual({
    id: "G1",
    source: "specified",
    members: [2, 4],
    left: 95,
    top: 114,
    right: 178,
    bottom: 162,
    inside: [{ axis: "y", from: 2, to: 4, px: 9 }],
  });
  expect(layout.gaps).toContainEqual({ axis: "x", from: 4, to: 5, px: 24 });
});

test("focus accepts half-open bounds at the screenshot edges", () => {
  const data = new Uint8Array(20 * 16 * 4).fill(255);
  const all = { left: 0, top: 0, right: 20, bottom: 16 };
  const { focus, ...layout } = analyze(data, 20, 16, undefined, all);
  expect(focus).toEqual(all);
  expect(layout).toEqual(analyze(data, 20, 16));
  const lastPixel = { left: 19, top: 15, right: 20, bottom: 16 };
  expect(analyze(data, 20, 16, undefined, lastPixel)).toMatchObject({
    width: 20,
    height: 16,
    focus: lastPixel,
    regions: [],
    boxes: [],
  });
});

test("invalid focus rectangles are rejected", () => {
  const data = new Uint8Array(20 * 16 * 4);
  const valid = { left: 3, top: 4, right: 10, bottom: 12 };
  const invalid: Partial<Box>[] = [
    { left: 11 },
    { bottom: 2 },
    { left: 10 },
    { top: 12 },
    { left: -1 },
    { top: -1 },
    { right: 21 },
    { bottom: 17 },
    { right: 10.5 },
    { top: NaN },
    { bottom: Infinity },
  ];
  for (const overrides of invalid) {
    expect(() => analyze(data, 20, 16, undefined, { ...valid, ...overrides })).toThrow(RangeError);
  }
});
