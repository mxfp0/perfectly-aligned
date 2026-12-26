import { expect, test } from "bun:test";
import sharp from "sharp";
import { analyze } from "../src/analyze";
import { plot } from "../src/overlay";

async function contact(capture: string) {
  const { data, info } = await sharp("test/fixtures/contact" + capture + ".png")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return analyze(data, info.width, info.height);
}

test("repetition keeps a misplaced label with its own field and exposes the competing gap", async () => {
  for (const capture of ["", "@2x", "@3x"]) {
    const layout = await contact(capture);
    expect(layout.regions).toHaveLength(10);
    expect(layout.groups.map(g => g.members)).toEqual([
      [2, 3],
      [4, 5],
      [6, 7],
      [8, 9],
    ]);
    const check = layout.closerOutside.find(c => c.member === 6);
    expect(check).toMatchObject({
      group: "G3",
      inside: { axis: "y", from: 6, to: 7 },
      outside: { axis: "y", from: 5, to: 6 },
    });
    if (!check) throw new Error("Missing email label");
    expect(check.inside.px).toBeGreaterThan(check.outside.px);
    if (capture === "") {
      expect(check.inside.px).toBe(29);
      expect(check.outside.px).toBe(7);
    }
  }
});

test("restoring the form's hierarchy clears the conflict without making every text gap identical", async () => {
  const layout = await contact("-fixed");
  expect(layout.groups.map(g => g.inside[0]?.px)).toEqual([13, 13, 13, 9]);
  expect(
    layout.groupGaps.filter(g => typeof g.from === "string" && typeof g.to === "string").map(g => g.px),
  ).toEqual([27, 27, 27]);
  expect(layout.closerOutside).toEqual([]);
});

test("the group overlay keeps the measured form labels readable at phone and desktop widths", async () => {
  const layout = await contact("");
  for (const width of [340, 374, 712, 1000]) {
    const { marks, u } = plot(layout, "groups", 64, undefined, width);
    const tags = marks.filter(m => m.kind === "tag");
    expect(tags.filter(t => t.text === "7" || t.text === "7 px")).toHaveLength(1);
    expect(tags.filter(t => t.text.startsWith("G"))).toHaveLength(4);
    for (const tag of tags) {
      const covered = layout.regions.filter(
        r =>
          r.id % 2 === 0 &&
          r.id < 10 &&
          r.top < tag.y + 10 * u &&
          r.bottom > tag.y - 10 * u &&
          r.left < tag.x + tag.tw / 2 &&
          r.right > tag.x - tag.tw / 2,
      );
      expect(covered).toHaveLength(0);
    }
  }
});
