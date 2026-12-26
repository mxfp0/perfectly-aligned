import assert from "node:assert/strict";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { type Case, sha } from "./cases";
import { coverage } from "./score";

const [
  split = "dev",
  bundle = "skills/perfectly-aligned/scripts/measure.cjs",
  output = "dist/benchmark/measure",
  source = "dist/benchmark",
] = process.argv.slice(2);
if (!["dev", "holdout"].includes(split)) throw Error("Select dev or holdout.");
const manifest = await readFile(join(source, "manifest.json"));
const cases: Case[] = JSON.parse(manifest.toString()).cases;
const pool = cases.filter(c => c.split === split);
const rows = [] as Array<{
  id: string;
  family: string;
  found: number;
  required: number;
  complete: boolean;
  exact: boolean;
  regionOnly: boolean;
}>;
const script = resolve(bundle);
const hash = sha(await readFile(script));
await mkdir(output, { recursive: true });
const path = join(output, split + ".json");
if (await Bun.file(path).exists()) throw Error("Choose a fresh output directory.");
let index = 0;
async function worker() {
  for (;;) {
    const c = pool[index++];
    if (!c) break;
    const png = join(source, "screens", c.id + ".png");
    assert.equal(sha(await readFile(png)), c.png);
    const prefix = join(output, c.id);
    const job = Bun.spawn(["node", script, png, "--mode", "ids", "--out", prefix], {
      stdout: "ignore",
      stderr: "inherit",
    });
    assert.equal(await job.exited, 0);
    const layout = await Bun.file(prefix + ".json").json();
    assert.equal(layout.width, c.width);
    assert.equal(layout.height, c.height);
    const base = coverage(c, layout.regions);
    const detections = [...layout.regions, ...(layout.boxes ?? [])];
    rows.push({ id: c.id, family: c.family, ...coverage(c, detections), regionOnly: base.exact });
    await rm(prefix + ".png");
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
assert.equal(hash, sha(await readFile(script)));
assert.equal(rows.length, pool.length);
rows.sort((a, b) => a.id.localeCompare(b.id));
await writeFile(path, JSON.stringify({ manifest: sha(manifest), script: hash, rows }, null, 2) + "\n", {
  flag: "wx",
});
for (const family of new Set(rows.map(r => r.family))) {
  const values = rows.filter(r => r.family === family);
  console.log(
    family,
    values.filter(r => r.complete).length,
    values.filter(r => r.exact).length,
    "of",
    values.length,
  );
}
console.log(
  "Total",
  rows.filter(r => r.complete).length,
  "complete,",
  rows.filter(r => r.exact).length,
  "exact of",
  rows.length,
);
