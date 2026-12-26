import { expect, test } from "bun:test";
import sharp from "sharp";
import { analyze } from "../src/analyze";
import { widthOf } from "../src/geometry";
import { compare } from "../src/overlay";

async function review(id: string) {
  const { data, info } = await sharp(`benchmark/examples/${id}.png`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return analyze(data, info.width, info.height);
}

test("shipping labels expose the one-pixel error without rounding the gap", async () => {
  const { labelGaps } = await review("83ca97e6");
  expect(labelGaps.map(g => g.px)).toEqual([15, 15, 16, 15]);
});

test("the first View files button has four fewer pixels below it", async () => {
  const { boxes } = await review("84ee4335");
  const cards = boxes.filter(b => widthOf(b) === 600);
  const buttons = boxes.filter(b => widthOf(b) === 536 && b.bottom - b.top === 76);
  expect(cards.map((a, i) => compare({ kind: "regions", a, b: buttons[i] })?.insets?.bottom)).toEqual([
    36, 40, 40, 40, 40, 40,
  ]);
});

test("each dot is compared with its own staggered avatar", async () => {
  const { boxes } = await review("7afb1591");
  const order = (width: number) => boxes.filter(b => widthOf(b) === width).sort((a, b) => a.left - b.left);
  const dots = order(16);
  expect(order(54).map((a, i) => a.bottom - (dots[i]!.top + dots[i]!.bottom) / 2)).toEqual([10, 10, 3, 10, 10]);
});

test("partly overlapping badges use the rim to measure the right inset", async () => {
  const { boxes } = await review("9c8694fe");
  const sorted = boxes.toSorted((a, b) => a.left - b.left);
  const dots = sorted.filter(b => widthOf(b) === 20);
  const discs = sorted.filter(b => widthOf(b) === 64);
  expect(discs.map((a, i) => compare({ kind: "regions", a, b: dots[i] })?.delta.right)).toEqual([
    -7, -14, -14, -14,
  ]);
});
