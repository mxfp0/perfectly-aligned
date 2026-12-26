import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { analyze } from "../src/analyze";
import { snapPoint } from "../src/guides";
import { plot } from "../src/overlay";

const example = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="210">
  <rect width="360" height="210" fill="#f3f5fc"/>
  <rect x="30" y="24" width="300" height="162" rx="12" fill="#d9dce6"/>
  <rect x="32" y="26" width="296" height="158" rx="10" fill="#ffffff"/>
  <rect x="44" y="36" width="272" height="72" rx="6" fill="#e1e8ff"/>
  <rect x="54" y="129" width="72" height="28" rx="14" fill="#e1e8ff"/>
  <rect x="208" y="125" width="96" height="36" rx="6" fill="#4336ee"/>
</svg>`);

test("a faint border, nested panels and a pill retain their original bounds", async () => {
  const { data, info } = await sharp(example).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const layout = analyze(data, info.width, info.height);
  expect(layout.boxes).toEqual([
    { id: "B1", left: 30, top: 24, right: 330, bottom: 186 },
    { id: "B2", left: 44, top: 36, right: 316, bottom: 108 },
    { id: "B3", left: 208, top: 125, right: 304, bottom: 161 },
    { id: "B4", left: 54, top: 129, right: 126, bottom: 157 },
  ]);
  expect(snapPoint(layout, { x: 211, y: 124 }, 8, true)).toMatchObject({ x: 208, y: 125 });
  const tags = plot(layout, "boxes", 0).marks.filter(m => m.kind === "tag");
  expect(tags.map(t => t.text)).toEqual(["B1", "B2", "B3", "B4"]);
  expect(tags[1]!.x - tags[0]!.x).toBeGreaterThan(100);
});

test("one outline and its interior produce one box even with a small footprint", async () => {
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="white"/><rect x="30" y="20" width="16" height="16" fill="black"/><rect x="32" y="22" width="12" height="12" fill="white"/></svg>`,
  );
  const { data, info } = await sharp(svg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(analyze(data, info.width, info.height).boxes).toEqual([
    { id: "B1", left: 30, top: 20, right: 46, bottom: 36 },
  ]);
});

test("the portable CLI supports nested box pairs and rejects absent IDs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "measure box "));
  try {
    const path = join(dir, "card.png");
    await sharp(example).png().toFile(path);
    const run = (pair: string) =>
      Bun.spawnSync([
        "node",
        "skills/perfectly-aligned/scripts/measure.cjs",
        path,
        "--mode",
        "boxes",
        "--out",
        join(dir, "boxes"),
        "--pair",
        pair,
      ]);
    const r = run("B1,B3");
    expect(r.exitCode).toBe(0);
    const report = JSON.parse(r.stdout.toString());
    expect(report.boxes[2]).toEqual(["B3", 208, 125, 304, 161]);
    expect(report.comparison).toMatchObject({ gap: { x: 0, y: 0 }, delta: { right: -26, bottom: -25 } });
    expect(report.comparison.insets).toEqual({
      outer: "B1",
      inner: "B3",
      left: 178,
      top: 101,
      right: 26,
      bottom: 25,
    });
    expect(JSON.parse(run("B3,B1").stdout.toString()).comparison.insets).toEqual(report.comparison.insets);
    expect(run("B3,B44").exitCode).not.toBe(0);
    expect(run("B02,B1").exitCode).not.toBe(0);
    expect(run("B2,B2").exitCode).not.toBe(0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

async function shapes(fragment: string) {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="250">
  <rect width="360" height="250" fill="white"/>${fragment}</svg>`);
  const { data, info } = await sharp(svg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return analyze(data, info.width, info.height);
}

test("horizontal and vertical rails retain the handle offset without duplicate boxes", async () => {
  for (const horizontal of [true, false]) {
    const transform = horizontal ? "" : "matrix(0 1 1 0 0 0)";
    const layout = await shapes(`<g transform="${transform}">
      <rect x="20" y="46" width="206" height="4" fill="#ccc"/>
      <rect x="20" y="46" width="94" height="4" fill="#222"/>
      <circle cx="114" cy="51" r="13" fill="#222"/>
    </g>`);
    expect(layout.boxes).toHaveLength(2);
    const expected = [
      { left: 20, top: 46, right: 226, bottom: 50 },
      { left: 101, top: 38, right: 127, bottom: 64 },
    ];
    for (const a of expected) {
      const b = horizontal ? a : { left: a.top, top: a.left, right: a.bottom, bottom: a.right };
      expect(layout.boxes).toContainEqual(expect.objectContaining(b));
    }
  }
});

test("a gradual change in background color is not part of a button border", async () => {
  const { boxes } = await shapes(`<linearGradient id="t" x1="0" x2="1" y1="0" y2="1">
    <stop stop-color="#fff"/><stop offset="1" stop-color="#ecd8f8"/></linearGradient>
    <rect width="360" height="250" fill="url(#t)"/>
    <rect x="194" y="144" width="122" height="44" rx="8" fill="#3542aa"/>`);
  expect(boxes).toEqual([{ id: "B1", left: 194, top: 144, right: 316, bottom: 188 }]);
});

test("repeated labels keep their measured ink gaps and start positions separate", async () => {
  const { labelGaps } = await shapes(`<rect x="30" y="24" width="74" height="11"/>
    <rect x="30" y="48" width="275" height="38" fill="#ebf0fb"/>
    <rect x="30" y="110" width="52" height="12"/>
    <rect x="30" y="134" width="275" height="38" fill="#ebf0fb"/>`);
  expect(labelGaps.map(({ px, topToTop }) => [px, topToTop])).toEqual([
    [13, 24],
    [12, 24],
  ]);
  expect(
    (
      await shapes(`<rect x="30" y="24" width="74" height="11"/>
    <rect x="30" y="48" width="275" height="38" fill="#ebf0fb"/>`)
    ).labelGaps,
  ).toEqual([]);
});

test("solid letters with open strokes do not become controls", async () => {
  const { boxes } = await shapes(`<path fill="#172337" d="M47 48H62V51H51V56H62V60H51V65H62V68H47Z"/>
  <rect x="76" y="46" width="72" height="24" rx="6" fill="#3542aa"/>`);
  expect(boxes).toEqual([{ id: "B1", left: 76, top: 46, right: 148, bottom: 70 }]);
});

test("a badge overlapping a disc keeps the visible rim and its covered parent", async () => {
  for (const scale of [1, 2]) {
    const { boxes } = await shapes(`<g transform="scale(${scale})">
        <circle cx="60" cy="58" r="34" fill="#dfebff"/>
        <path d="M56 48H60V65H68V69H56Z" fill="#3141c6"/>
        <circle cx="79" cy="86" r="10" fill="white"/>
        <circle cx="79" cy="86" r="8" fill="#3141c6"/>
     </g>`);
    expect(boxes).toEqual([
      { id: "B1", left: 26 * scale, top: 24 * scale, right: 94 * scale, bottom: 92 * scale },
      { id: "B2", left: 69 * scale, top: 76 * scale, right: 89 * scale, bottom: 96 * scale },
    ]);
  }
});

test("a badge can cover the middle of one side of an outlined tile", async () => {
  const { boxes } = await shapes(`
   <rect x="22" y="24" width="146" height="146" rx="18" fill="#6230ec"/>
   <rect x="26" y="28" width="138" height="138" rx="14" fill="#f3f5fc"/>
   <circle cx="154" cy="90" r="28" fill="white"/>
   <circle cx="154" cy="90" r="24" fill="#2837bc"/>`);
  expect(boxes).toEqual([
    { id: "B1", left: 22, top: 24, right: 168, bottom: 170 },
    { id: "B2", left: 126, top: 62, right: 182, bottom: 118 },
  ]);
});

test("a three-pixel gap does not count as part of the border", async () => {
  const { boxes } = await shapes(
    [20, 103, 186]
      .map(
        x => `
    <rect x="${x}" y="48" width="80" height="40" fill="#2b3370"/>
    <rect x="${x + 1}" y="49" width="78" height="38" fill="#e1e8ff"/>`,
      )
      .join(""),
  );
  expect(boxes.map(b => [b.left, b.right])).toEqual([
    [20, 100],
    [103, 183],
    [186, 266],
  ]);
});

test("perpendicular progress bars are combined while adjacent controls stay separate", async () => {
  const { boxes } = await shapes(`
  <rect x="18" y="24" width="270" height="16" rx="8" fill="#caccef"/>
  <rect x="18" y="24" width="88" height="16" rx="8" fill="#275def"/>
  <rect x="306" y="24" width="16" height="184" rx="8" fill="#caccef"/>
  <rect x="306" y="24" width="16" height="106" rx="8" fill="#275def"/>
  <rect x="18" y="100" width="135" height="16" rx="8" fill="#275def"/>
  <rect x="154" y="100" width="134" height="16" rx="8" fill="#caccef"/>
 `);
  expect(boxes).toContainEqual(expect.objectContaining({ left: 18, top: 24, right: 288, bottom: 40 }));
  expect(boxes).toContainEqual(expect.objectContaining({ left: 306, top: 24, right: 322, bottom: 208 }));
  expect(boxes.some(b => b.top === 100 && b.left === 18 && b.right === 288)).toBe(false);
});

test("three-segment stacked bars and small-fill progress bars combine into a single track", async () => {
  const { boxes } = await shapes(`
    <rect x="20" y="30" width="90" height="16" fill="#275def"/>
    <rect x="110" y="30" width="150" height="16" fill="#e06d53"/>
    <rect x="260" y="30" width="60" height="16" fill="#35a87a"/>
    <rect x="20" y="90" width="12" height="16" fill="#275def"/>
    <rect x="32" y="90" width="228" height="16" fill="#caccef"/>
  `);
  expect(boxes).toContainEqual(expect.objectContaining({ left: 20, top: 30, right: 320, bottom: 46 }));
  expect(boxes).toContainEqual(expect.objectContaining({ left: 20, top: 90, right: 260, bottom: 106 }));
});

test("JPEG-compressed flat cards and buttons still resolve background and surfaces", async () => {
  const jpeg = await sharp(example).jpeg({ quality: 85 }).toBuffer();
  const { data, info } = await sharp(jpeg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const layout = analyze(data, info.width, info.height, undefined, undefined, { lossy: true });
  const button = layout.boxes.find(b => Math.abs(b.left - 208) <= 2 && Math.abs(b.right - 304) <= 2);
  expect(button).toBeDefined();
  expect(Math.abs(button!.top - 125)).toBeLessThanOrEqual(2);
  expect(Math.abs(button!.bottom - 161)).toBeLessThanOrEqual(2);
});

test("boxes-only snap uses shared box guides", async () => {
  const layout = await shapes(`
    <rect x="40" y="20" width="120" height="36" rx="6" fill="#3542aa"/>
    <rect x="40" y="76" width="120" height="36" rx="6" fill="#3542aa"/>
    <rect x="43" y="132" width="120" height="36" rx="6" fill="#3542aa"/>
  `);
  const snapped = snapPoint(layout, { x: 43, y: 150 }, 8, true);
  expect(snapped.x).toBe(40);
  expect(snapped.snapX).toMatchObject({ source: "shared", edge: "left", count: 3, offset: 3 });
});
