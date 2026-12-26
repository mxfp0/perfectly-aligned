// Read the saved renders with a second decoder, independently of the browser and pngjs scorer.
import assert from "node:assert/strict";
import { join } from "node:path";
import sharp from "sharp";
import { readdirDirs, readJson } from "../shared";

export function parseLengths(css: string): Record<string, number> {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const values = [...stripped.matchAll(/--([\w-]+)\s*:\s*([\d.]+)px/g)].map(([, k, v]) => [k, Number(v)]);
  assert.equal(values.length, 11);
  return Object.fromEntries(values);
}
const lengths = async (dir: string) => parseLengths(await Bun.file(join(dir, "theme.css")).text());

async function frame(path: string) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  return { width: info.width, height: info.height, data };
}

async function main() {
  const [root] = process.argv.slice(2);
  if (!root) throw Error("bun benchmark/repair/audit.ts STUDY");
  let renders = 0;
  let invalid = 0;
  const plan = await readJson(root, "plan.json");
  const expectedRuns =
    1 +
    (1 + plan.candidates.length) *
      (plan.workloads.repair.ids.length + plan.workloads.repeat.ids.length);
  const keys = await readdirDirs(join(root, "runs"));
  for (const key of keys) {
    const dir = join(root, "runs", key);
    const score = await Bun.file(join(dir, "score.json")).json();
    const { id } = await Bun.file(join(dir, "request.json")).json();
    if (!score.valid) {
      assert.equal(score.exact, false, key);
      invalid++;
      continue;
    }
    const fixture = join(root, "cases/render1", id);
    const reference = join(fixture, "reference");
    const before = await lengths(join(fixture, "before"));
    const expected = await lengths(reference);
    const actual = await lengths(dir);
    const clean = Object.keys(expected).every(k => expected[k] === before[k]);
    assert.equal(score.clean, clean, key);
    assert.deepEqual(score.actual, actual, key);
    let exact = !clean || Object.keys(before).every(k => actual[k] === before[k]);
    for (const [i, name] of ["wide", "phone", "medium"].entries()) {
      const a = await frame(join(reference, name + ".png"));
      const b = await frame(join(dir, "final", name + ".png"));
      const w = Math.min(a.width, b.width);
      const h = Math.min(a.height, b.height);
      let errors = a.width * a.height + b.width * b.height - 2 * w * h;
      for (let y = 0; y < h; y++) {
        const row = y * a.width * 4;
        const other = y * b.width * 4;
        for (let x = 0; x < w * 4; x += 4) {
          if (a.data.readUInt32LE(row + x) !== b.data.readUInt32LE(other + x)) errors++;
        }
      }
      assert.equal(score.frames[i].name, name);
      assert.equal(score.frames[i].pixels, errors, key + " " + name);
      exact &&= errors === 0;
      renders++;
    }
    assert.equal(score.exact, exact, key);
  }
  assert.equal(keys.length, expectedRuns);
  console.log(`${renders} renders independently checked, ${invalid} invalid CSS submissions`);
}

if (import.meta.main) await main();
