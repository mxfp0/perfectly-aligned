import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { asCsv } from "../analysis";
import { readdirDirs } from "../shared";
import { fullBox } from "./analysis";
import { grade } from "./score";
import type { FieldCase } from "./types";

const [dir, out] = process.argv.slice(2);
if (!dir || !out) throw Error("bun benchmark/field/robustness.ts BASE OUT");
const file = (...path: string[]) => Bun.file(join(dir, ...path));
const cases: FieldCase[] = await file("corpus", "manifest.json").json();
const original = new Map(cases.map(c => [c.id, c]));
// Repeat the score under exactly one alternative at a time.
const rows = [];
for (const key of await readdirDirs(join(dir, "runs"))) {
  const run = (name: string) => file("runs", key, name);
  const { phase, ids, model, arm } = await run("request.json").json();
  if (phase !== "dev" && phase !== "holdout") continue;
  const { session } = await run("record.json").json();
  const cases: FieldCase[] = ids.map((id: string) => original.get(id)!);
  const raw = await run("answers.json")
    .json()
    .catch(() => null);
  const base = grade(cases, raw);
  assert.deepEqual(base, await run("scores.json").json());
  const boxes = grade(cases.map(fullBox), raw);
  const alternate = file("history", "misplaced", session, "out", "answers.json");
  const relocated = (await alternate.exists()) ? grade(cases, await alternate.json()) : null;
  for (const [i, b] of base.entries()) {
    const a = boxes[i]!;
    rows.push({
      phase,
      model,
      arm,
      session,
      id: b.id,
      valid: b.valid,
      exact: b.exact,
      fullExact: a.exact,
      fixes: b.correct,
      fullFixes: a.correct,
      extras: b.extras,
      fullExtras: a.extras,
      relocatedExact: relocated?.[i]?.exact ?? "",
      relocatedFixes: relocated?.[i]?.correct ?? "",
    });
  }
}
assert.equal(rows.length, 720);
await mkdir(out, { recursive: true });
await writeFile(join(out, "robustness.csv"), asCsv(rows), { flag: "wx" });
console.log(
  rows.length,
  "pages",
  rows.filter(r => r.fullExact !== r.exact).length,
  "changed by full boxes",
  rows.filter(r => r.relocatedExact === true).length,
  "additional exact pages with misplaced answers",
);
