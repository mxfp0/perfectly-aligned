import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { asCsv } from "../analysis";
import { summarize, type Result } from "./analysis";
import { arms, models } from "./protocol";
import type { FieldCase } from "./types";
import type { PageScore } from "./score";

const [dir, file] = process.argv.slice(2);
if (!dir || !file) throw Error("bun benchmark/field/sensitivity.ts BASE CSV");
const read = (root: string, path: string) => Bun.file(join(root, path)).json();
const restored = join(dir, "restored");
async function corpus(root: string) {
  const cases: FieldCase[] = await read(root, "corpus/manifest.json");
  return new Map(cases.map(c => [c.id, c]));
}
const original = await corpus(dir);
const revised = await corpus(restored);
const output = [];
for (const [agent, model] of Object.entries(models)) {
  const plan = await read(restored, agent + "-subset-plan.json");
  const packets: number[] = plan.protocol.subset;
  assert.deepEqual(packets, [5, 6, 9, 10]);
  for (const arm of arms) {
    const groups = new Map<string, { first: Result[]; second: Result[] }>();
    for (const packet of packets) {
      const file = `runs/${agent}-dev-${arm}-${packet}/scores.json`;
      const before: PageScore[] = await read(dir, file);
      const after: PageScore[] = await read(restored, file);
      const ids = plan.protocol.slots.dev[packet - 1];
      assert.deepEqual(
        before.map(r => r.id),
        ids,
      );
      assert.deepEqual(
        after.map(r => r.id),
        ids,
      );
      for (const [i, row] of before.entries()) {
        const a = original.get(row.id)!;
        const b = revised.get(row.id)!;
        const target = ({ hash, cleanHash, moves, ...rest }: FieldCase) => ({
          ...rest,
          moves: moves.map(({ changed, ...geometry }) => geometry),
        });
        assert.deepEqual(target(a), target(b));
        const affected = a.app === "zerohops";
        assert.equal(a.hash !== b.hash, affected);
        const label = affected ? "artwork" : "companion";
        if (!groups.has(label)) groups.set(label, { first: [], second: [] });
        const group = groups.get(label)!;
        const meta = { packet, expected: a.moves.length };
        group.first.push({ ...row, ...meta });
        group.second.push({ ...after[i]!, ...meta });
      }
    }
    for (const [subset, { first, second }] of groups) {
      const a = summarize(first),
        b = summarize(second);
      assert.equal(a.pages, subset === "artwork" ? 4 : 8);
      const flipped = first.filter((r, i) => r.exact !== second[i]!.exact);
      output.push({
        model,
        arm,
        subset,
        pages: a.pages,
        targets: a.targets,
        originalExact: a.exact,
        restoredExact: b.exact,
        originalCorrect: a.correct,
        restoredCorrect: b.correct,
        originalExtras: a.extras,
        restoredExtras: b.extras,
        flipped: flipped.length,
        ids: flipped.map(r => r.id).join(" "),
      });
    }
  }
}
assert.equal(output.length, 16);
await writeFile(file, asCsv(output), { flag: "wx" });
