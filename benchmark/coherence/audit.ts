import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { asCsv } from "../analysis";
import { digest, enrollment, locked, packet } from "./protocol";
import type { groupContext } from "../../src/context";
import type { Layout } from "../../src/analyze";
import type { Box } from "../../src/geometry";
import type { Case } from "./types";

const [base, output] = process.argv.slice(2);
assert(base && output, "bun benchmark/coherence/audit.ts STUDY NEW_OUTPUT");
const root = resolve(base);
const { cases } = await locked(root);
await mkdir(output);

function coverage(item: Case, layout: Layout & { groupContext: ReturnType<typeof groupContext> }) {
  // Only count an observation when the centers of its three regions fall in
  // the three rendered units. A merged panel or an unrelated gap cannot count.
  const inside = (r: Box, b: Box) => {
    const x = (r.left + r.right) / 2,
      y = (r.top + r.bottom) / 2;
    return x >= b.left && x < b.right && y >= b.top && y < b.bottom;
  };
  const membership = new Map(layout.regions.map(r => [r.id, item.bounds.findIndex(b => inside(r, b))]));
  const owner = item.owner * 2;
  const rows = layout.groupContext.filter(c => c.inside.axis === item.axis && c.outside.axis === item.axis);
  const position = (id: number) => membership.get(id);
  const found = rows.find(c => {
    const a = position(c.inside.from),
      b = position(c.inside.to),
      d = position(c.outside.from),
      e = position(c.outside.to);
    return (
      a === Math.min(owner, 1) &&
      b === Math.max(owner, 1) &&
      d === Math.min(2 - owner, 1) &&
      e === Math.max(2 - owner, 1)
    );
  });
  return {
    id: item.id,
    family: item.family,
    variant: item.variant,
    separate: [0, 1, 2].every(n => [...membership.values()].includes(n)),
    observations: layout.groupContext.length,
    observed: !!found,
    inside: found?.inside.px ?? "",
    outside: found?.outside.px ?? "",
    divider: found?.evidence?.divider ?? "",
    surface: found?.evidence?.surface ?? "",
  };
}

const replay = new Map<string, { png: string; json: string }>();
const rows = [];
const context = [];
for (const { arm, packet: n, label } of enrollment) {
  if (arm === "plain") continue;
  const script = join(root, "arms", arm, "perfectly-aligned/scripts/measure.cjs");
  for (const item of packet(cases, n)) {
    const { id } = item;
    const prefix = join(output, arm, id);
    if (!replay.has(prefix)) {
      const child = Bun.spawn(
        ["node", script, join(root, "corpus", id + ".png"), "--mode", "groups", "--out", prefix],
        { stdout: "ignore", stderr: "inherit" },
      );
      assert.equal(await child.exited, 0);
      replay.set(prefix, { png: await digest(prefix + ".png"), json: await digest(prefix + ".json") });
      if (arm === "candidate") context.push(coverage(item, await Bun.file(prefix + ".json").json()));
    }
    const expected = replay.get(prefix)!;
    const path = join(root, "runs", label, "out", id);
    const matches = async (ext: "png" | "json") =>
      (await Bun.file(path + "." + ext).exists()) && (await digest(path + "." + ext)) === expected[ext];
    rows.push({ label, arm, id, png: await matches("png"), json: await matches("json") });
  }
}
assert.equal(replay.size, 96);
assert.equal(rows.length, 192);
await writeFile(join(output, "audit.csv"), asCsv(rows));
await writeFile(join(output, "context.csv"), asCsv(context));
console.log(rows.filter(r => r.png && r.json).length, "of", rows.length, "group reports reproduced");
console.log(
  context.filter(c => c.observed).length,
  "of",
  context.length,
  "target boundaries present without manual groups",
);
