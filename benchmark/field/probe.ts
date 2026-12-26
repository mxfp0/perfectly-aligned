import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { scoreChecks, summarize } from "./analysis";
import { asCsv } from "../analysis";
import type { FieldCase, Fix } from "./types";

const [dir, out, split = "dev"] = process.argv.slice(2);
if (!dir || !out || !["dev", "holdout"].includes(split))
  throw Error("bun benchmark/field/probe.ts BASE OUT [dev|holdout]");
const cases: FieldCase[] = await Bun.file(join(dir, "corpus", "manifest.json")).json();
const script = join(dir, "arms/v5/perfectly-aligned/scripts/measure.cjs");
await mkdir(out, { recursive: true });
const rows = [];
for (const variant of ["screens", "clean"]) {
  const sample = cases.filter(c => c.split === split);
  const scores = [];
  for (const c of sample) {
    const file = join(dir, "corpus", variant, c.id + ".png");
    const cmd = Bun.spawn(["node", script, file, "--out", join(out, variant, c.id)], {
      stdout: "pipe",
      stderr: "inherit",
    });
    const report = (await new Response(cmd.stdout).json()) as { peerChecks: Fix[] };
    if (await cmd.exited) throw Error(c.id);
    const input = variant === "clean" ? { ...c, moves: [] } : c;
    const score = scoreChecks(input, report.peerChecks);
    rows.push({
      variant,
      id: c.id,
      product: c.app,
      expected: input.moves.length,
      correct: score.correct,
      located: score.located,
      extras: score.extras,
      checks: JSON.stringify(report.peerChecks),
    });
    scores.push({ ...score, packet: 1, expected: input.moves.length });
  }
  console.log(variant, JSON.stringify(summarize(scores)));
}
await writeFile(join(out, "checks.csv"), asCsv(rows), { flag: "wx" });
