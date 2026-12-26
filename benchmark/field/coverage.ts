import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { analyze } from "../../src/analyze";
import { asCsv } from "../analysis";
import type { FieldCase, Rect } from "./types";

const [dir, file, split = "dev"] = process.argv.slice(2);
if (!dir || !file) throw Error("bun benchmark/field/coverage.ts CORPUS CSV [dev|holdout]");
const cases: FieldCase[] = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
const screens = cases.filter(c => c.split === split);
const rows = [];
for (const c of screens) {
  const pixels = await sharp(join(dir, "screens", c.id + ".png"))
    .ensureAlpha()
    .raw()
    .toBuffer();
  const { regions, boxes, guides } = analyze(pixels, c.width, c.height);
  for (const move of c.moves) {
    // Isolate the moved item from a containing panel. Exclude elements that merely intersect its text.
    const covers = (r: Rect) => {
      const { left, right, top, bottom } = move.hit;
      const x = (left + right) / 2,
        y = (top + bottom) / 2;
      return (
        r.left <= x &&
        x < r.right &&
        r.top <= y &&
        y < r.bottom &&
        r.right - r.left <= move.moved.right - move.moved.left + 6 * c.scale &&
        r.bottom - r.top <= move.moved.bottom - move.moved.top + 6 * c.scale
      );
    };
    const nearby = regions.filter(covers);
    const suggested = guides.some(g => g.members.some(m => nearby.some(r => r.id === m.id) && m.offset !== 0));
    rows.push({
      id: c.id,
      app: c.app,
      group: move.group,
      scale: c.scale,
      regions: regions.length,
      boxes: boxes.length,
      region: nearby.length > 0,
      box: boxes.some(covers),
      either: nearby.length > 0 || boxes.some(covers),
      suggested,
    });
  }
}
console.log(
  rows.length,
  "moves",
  rows.filter(r => r.either).length,
  "isolated in regions or boxes",
  rows.filter(r => r.suggested).length,
  "with any nonzero guide offset",
);
await Bun.write(file, asCsv(rows));
