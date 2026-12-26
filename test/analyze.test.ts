import { expect, test } from "bun:test";
import sharp from "sharp";
import { analyze } from "../src/analyze";
import { snapPoint } from "../src/guides";
import { between, overlay, plot } from "../src/overlay";

type Rect = [x: number, y: number, w: number, h: number, value?: number];

function scan(boxes: Rect[], background = 255) {
  const width = 400,
    height = 300;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(background);
  for (const [x, y, w, h, value = 0] of boxes) {
    for (let row = y; row < y + h; row++) {
      const start = 4 * (width * row + x);
      pixels.fill(value, start, start + w * 4);
    }
  }
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  return analyze(pixels, width, height);
}

test("a blank screenshot still has a calibrated grid", () => {
  const layout = scan([]);
  expect(layout.regions).toEqual([]);
  expect(layout.gaps).toEqual([]);
  expect(layout.groups).toEqual([]);
  expect(layout.closerOutside).toEqual([]);
  expect(overlay(layout, "grid", 16)).toContain('width="16" height="16"');
  expect(overlay(layout, "spacing", 0)).not.toContain("<path");
});

test("a larger break separates groups of identical controls without changing the raw gaps", () => {
  const layout = scan([
    [20, 30, 68, 42],
    [96, 30, 68, 42],
    [208, 30, 68, 42],
    [284, 30, 68, 42],
  ]);
  expect(layout.gaps.map(g => g.px)).toEqual([8, 44, 8]);
  expect(layout.groups.map(g => g.members)).toEqual([
    [1, 2],
    [3, 4],
  ]);
  expect(layout.groupGaps).toEqual([{ axis: "x", from: "G1", to: "G2", px: 44 }]);
  expect(layout.closerOutside).toEqual([]);
});

test("corresponding labels and fields stay paired even with smaller gaps between columns", () => {
  const layout = scan([
    [30, 30, 55, 14],
    [206, 30, 64, 14],
    [30, 56, 168, 48],
    [206, 56, 168, 48],
    [30, 140, 68, 14],
    [206, 140, 80, 14],
    [30, 166, 168, 48],
    [206, 166, 168, 48],
  ]);
  expect(layout.groups.map(g => g.members)).toEqual([
    [1, 3],
    [2, 4],
    [5, 7],
    [6, 8],
  ]);
  expect(layout.groupGaps).toContainEqual({ axis: "x", from: "G1", to: "G2", px: 8 });
  expect(layout.groupGaps).toContainEqual({ axis: "y", from: "G1", to: "G3", px: 36 });
  expect(layout.closerOutside).toEqual([]);
});

test("a divider separates nearby controls and prevents text merging across it", () => {
  const row = scan([
    [30, 80, 130, 48],
    [166, 80, 1, 48, 222],
    [173, 80, 130, 48],
  ]);
  expect(row.regions).toHaveLength(3);
  expect(row.groups).toEqual([]);
  const lines: Rect[] = [[32, 55, 180, 1, 218]];
  for (const y of [40, 60]) for (let x = 40; x < 135; x += 9) lines.push([x, y, 5, 14]);
  const stack = scan(lines);
  expect(stack.regions).toHaveLength(3);
  expect(stack.groups).toEqual([]);
});

test("stacked buttons stay separate and preserve one-pixel offsets", () => {
  const layout = scan([
    [30, 24, 120, 40],
    [31, 80, 120, 40],
    [180, 24, 80, 40],
    [180, 80, 80, 40],
  ]);
  expect(layout.regions).toHaveLength(4);
  expect(layout.guides).toContainEqual({
    axis: "x",
    source: "shared",
    edge: "left",
    at: 180,
    members: [
      { id: 2, offset: 0 },
      { id: 4, offset: 0 },
    ],
  });
  const [a, , b] = layout.regions;
  if (!a || !b) throw new Error("Missing first column");
  expect(between(a, b)).toEqual({ x: 0, y: 16, left: 1, top: 56 });
  expect(between(b, a)).toEqual({ x: 0, y: 16, left: -1, top: -56 });
  expect(layout.gaps).toContainEqual({ axis: "y", from: 1, to: 3, px: 16 });
});

test("adjacent dark or light controls with small gutters have exact half-open bounds", () => {
  for (const background of [0, 255]) {
    const fg = 255 - background;
    const { regions, gaps } = scan(
      [
        [24, 24, 108, 44, fg],
        [140, 24, 108, 44, fg],
      ],
      background,
    );
    expect(regions).toEqual([
      { id: 1, left: 24, top: 24, right: 132, bottom: 68 },
      { id: 2, left: 140, top: 24, right: 248, bottom: 68 },
    ]);
    expect(gaps).toEqual([{ axis: "x", from: 1, to: 2, px: 8 }]);
  }
});

test("low-contrast horizontal rules bound a column even on a light theme", () => {
  const layout = scan([
    [28, 48, 344, 1, 218],
    [28, 80, 145, 30],
    [240, 80, 132, 90],
  ]);
  expect(layout.regions[0]).toEqual({ id: 1, left: 28, right: 372, top: 48, bottom: 49 });
  expect(layout.gaps).toContainEqual({ axis: "y", from: 1, to: 2, px: 31 });
  expect(layout.gaps).toContainEqual({ axis: "x", from: 2, to: 3, px: 67 });
});

test("faint vertical and horizontal dividers survive even at two pixels wide", () => {
  for (const thickness of [1, 2]) {
    const layout = scan([
      [30, 20, thickness, 180, 224],
      [72, 45, 300, thickness, 225],
    ]);
    expect(layout.regions).toHaveLength(2);
    expect(snapPoint(layout, { x: 28, y: 47 })).toMatchObject({
      x: 30,
      y: 45 + thickness,
      snapX: { source: "divider" },
      snapY: { source: "divider" },
    });
  }
});

test("snap to edges and half-pixel centers, leave distant points alone", () => {
  const layout = scan([[70, 50, 91, 40]]);
  expect(snapPoint(layout, { x: 72, y: 52 })).toMatchObject({ x: 70, y: 50 });
  expect(snapPoint(layout, { x: 115, y: 69 })).toMatchObject({ x: 115.5, y: 70, snapX: { source: "center" } });
  const free = snapPoint(layout, { x: 269, y: 187 });
  expect(free).toMatchObject({ x: 269, y: 187 });
  expect(free.snapX).toBeUndefined();
  expect(free.snapY).toBeUndefined();
  expect(snapPoint(layout, { x: 73, y: 53 }, 2)).toMatchObject({ x: 73, y: 53 });
});

test("an isolated control cannot pull a guide from the far side of the image", () => {
  const layout = scan([
    [30, 34, 120, 40],
    [33, 114, 100, 40],
  ]);
  const snap = snapPoint(layout, { x: 32, y: 270 });
  expect(snap.snapX).toMatchObject({ source: "shared", count: 2, at: 30 });
  expect(snapPoint(layout, { x: 149, y: 260 }).snapX).toBeUndefined();
});

test("a single row exposes a shared horizontal guide and the original vertical offset", () => {
  const layout = scan([
    [24, 60, 104, 48],
    [144, 63, 104, 48],
    [264, 60, 104, 48],
  ]);
  expect(snapPoint(layout, { x: 180, y: 63 }).snapY).toMatchObject({ at: 60, count: 3, offset: 3 });
  const { marks } = plot(layout, "guides", 0);
  expect(marks).toContainEqual(expect.objectContaining({ kind: "tag", text: "y 63 +3" }));
  expect(marks).toContainEqual(expect.objectContaining({ kind: "line", y: 60, y2: 60, x: 0, x2: 400 }));
  const ids = plot(layout, "ids", 0).marks.flatMap(m => (m.kind === "tag" ? [m.text] : []));
  expect(ids).toEqual(["1", "2", "3"]);
});

test("a dense card layout keeps both the shared guide and a narrower misaligned gutter", () => {
  const layout = scan([
    [20, 30, 112, 105],
    [144, 30, 112, 105],
    [268, 30, 112, 105],
    [23, 159, 112, 105],
    [144, 159, 112, 105],
    [268, 159, 112, 105],
  ]);
  expect(layout.regions).toHaveLength(6);
  expect(layout.groups.map(g => g.members)).toEqual([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(layout.groups.map(g => g.inside.map(gap => gap.px))).toEqual([
    [12, 12],
    [9, 12],
  ]);
  expect(layout.groupGaps).toEqual([{ axis: "y", from: "G1", to: "G2", px: 24 }]);
  expect(layout.gaps.filter(g => g.axis === "x").map(g => g.px)).toEqual([12, 12, 9, 12]);
  const point = snapPoint(layout, { x: 23, y: 200 });
  expect(point.snapX).toMatchObject({ at: 20, count: 2, offset: 3 });
  const svg = overlay(layout, "spacing", 32);
  expect(svg).toContain(">9 px</title>");
  expect(svg).toContain(">12 px</title>");
});

test("side-by-side fields with subtle borders stay distinct", () => {
  const layout = scan([
    [24, 40, 168, 50, 218],
    [26, 42, 164, 46, 255],
    [208, 40, 168, 50, 218],
    [210, 42, 164, 46, 255],
  ]);
  expect(layout.regions).toHaveLength(2);
  expect(layout.gaps).toEqual([{ axis: "x", from: 1, to: 2, px: 16 }]);
});

test("a column-spanning image does not absorb its neighboring text", () => {
  const letters: Rect[] = [];
  for (const y of [26, 44, 62]) {
    for (let x = 40; x < 174; x += 12) letters.push([x, y, 6, 12]);
  }
  const layout = scan([...letters, [235, 20, 90, 90]]);
  expect(layout.regions).toHaveLength(2);
  expect(layout.regions[1]?.lines).toHaveLength(3);
  expect(layout.gaps).toContainEqual({ axis: "x", from: 2, to: 1, px: 57 });
});

test("the supplied screenshot has reproducible gutters, text gaps and visible edge offsets", async () => {
  const { data, info } = await sharp("example/zero-hops.png")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const layout = analyze(data, info.width, info.height);
  const divider = layout.regions.find(b => b.top === 89);
  const headline = layout.regions.find(b => b.top === 206);
  const button = layout.regions.find(b => b.top === 709);
  expect(divider).toMatchObject({ left: 307, right: 1693, bottom: 90 });
  if (!headline) throw new Error("Missing headline");
  expect(headline.lines).toHaveLength(3);
  expect(headline.left).toBe(310);
  expect(button?.left).toBe(307);
  expect(layout.groups.map(g => g.members)).toEqual([
    [4, 5, 2, 3],
    [9, 10],
    [12, 13],
  ]);
  expect(layout.groups.map(g => g.inside.map(gap => gap.px))).toEqual([[42, 42, 48], [21], [26]]);
  expect(layout.groupGaps).toContainEqual({ axis: "y", from: "G2", to: 11, px: 35 });
  expect(layout.closerOutside).toEqual([]);
  const rail = layout.guides.find(g => g.edge === "left" && g.at === 307);
  expect(rail?.members).toContainEqual({ id: headline.id, offset: 3 });
  expect(snapPoint(layout, { x: 310, y: 206 })).toMatchObject({
    x: 307,
    y: 206,
    snapX: { source: "divider", edge: "left", count: 6, offset: 3 },
    snapY: { source: "edge" },
  });
  expect(snapPoint(layout, { x: 309, y: 499 }).y).toBe(500);
  expect(snapPoint(layout, { x: 310, y: 519 }).y).toBe(520);
  const vertical = layout.gaps.filter(g => g.axis === "y").map(g => g.px);
  expect(vertical).toEqual(expect.arrayContaining([116, 20, 35, 41, 201]));
  for (const width of [374, 712, 1200]) {
    const svg = overlay(layout, "spacing", 64, undefined, width);
    for (const gap of [20, 35, 41, 116, 195, 302, 307, 1386]) {
      expect(svg).toContain(">" + gap + (width < 590 ? "" : " px") + "</title>");
    }
  }
});

test("centered and RTL multi-line paragraphs and short trailing words stay grouped", () => {
  function textLine(left: number, right: number, y: number, h = 14): Rect[] {
    const glyphs: Rect[] = [];
    for (let x = left; x + 6 <= right; x += 10) glyphs.push([x, y, 6, h]);
    if (!glyphs.length || glyphs.at(-1)![0] + 6 < right) glyphs.push([Math.max(left, right - 6), y, 6, h]);
    return glyphs;
  }
  // Centered 3-line block (width 180, 120, 40 centered around x=200).
  const centered = scan([
    ...textLine(110, 290, 30),
    ...textLine(140, 260, 50),
    ...textLine(180, 220, 70),
  ]);
  expect(centered.regions).toHaveLength(1);
  expect(centered.regions[0]?.lines).toHaveLength(3);

  // Right-aligned (RTL) 3-line block sharing right edge x=350, ending with a short trailing word.
  const rtl = scan([
    ...textLine(180, 350, 30),
    ...textLine(220, 350, 50),
    ...textLine(334, 350, 70),
  ]);
  expect(rtl.regions).toHaveLength(1);
  expect(rtl.regions[0]?.lines).toHaveLength(3);
  expect(rtl.regions[0]?.right).toBe(350);

  // Deferred alignment lock: two equal-width lines followed by a narrower centered third line.
  const deferredCenter = scan([
    ...textLine(100, 260, 30),
    ...textLine(100, 260, 50),
    ...textLine(140, 220, 70),
  ]);
  expect(deferredCenter.regions).toHaveLength(1);
  expect(deferredCenter.regions[0]?.lines).toHaveLength(3);
});

test("full-bleed faint dividers keep their exact edge-to-edge endpoints and tiny images never crash", () => {
  const fullRule = scan([[0, 60, 400, 1, 224]]);
  expect(fullRule.regions).toEqual([{ id: 1, left: 0, top: 60, right: 400, bottom: 61 }]);

  for (const [w, h] of [
    [1, 1],
    [4, 4],
    [8, 8],
  ] as const) {
    const data = new Uint8Array(w * h * 4).fill(255);
    expect(analyze(data, w, h)).toMatchObject({ width: w, height: h, regions: [], boxes: [] });
  }
});

test("densest-window guide clustering keeps a 1 px misaligned peer even with a left outlier", () => {
  // Outlier at x=100, five aligned items at x=104, and one 1 px misaligned item at x=105.
  const layout = scan([
    [100, 10, 60, 20],
    [104, 40, 60, 20],
    [104, 70, 60, 20],
    [104, 100, 60, 20],
    [104, 130, 60, 20],
    [104, 160, 60, 20],
    [105, 190, 60, 20],
  ]);
  const rail = layout.guides.find(g => g.edge === "left" && g.at === 104);
  expect(rail).toBeDefined();
  expect(rail?.members).toContainEqual({ id: 7, offset: 1 });
  expect(rail?.members).toHaveLength(6);
});

test("overlapping non-nested pair renders signed edge delta tags and labels escape safely", async () => {
  const { labelPaths } = await import("../src/labels");
  const svgSnippet = labelPaths("12 <?>", 50, 50, 1);
  expect(svgSnippet).not.toContain('d="undefined"');
  expect(svgSnippet).toContain("&lt;?&gt;");

  const a = { id: 1, left: 20, top: 20, right: 84, bottom: 84 };
  const b = { id: 2, left: 60, top: 70, right: 92, bottom: 89 };
  const layout = scan([]);
  const { marks } = plot(layout, "boxes", 0, { kind: "regions", a, b });
  const tags = marks.filter(m => m.kind === "tag").map(m => m.text);
  expect(tags).toContain("+8 px");
  expect(tags).toContain("+5 px");

  // Touching (0 px gap) non-overlapping boxes must NOT trigger overlap delta tags.
  const flushA = { id: 1, left: 20, top: 20, right: 120, bottom: 60 };
  const flushB = { id: 2, left: 120, top: 20, right: 220, bottom: 60 };
  const flushTags = plot(layout, "boxes", 0, { kind: "regions", a: flushA, b: flushB }).marks.filter(
    m => m.kind === "tag",
  );
  expect(flushTags).toEqual([]);
});
