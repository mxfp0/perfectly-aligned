import assert from "node:assert/strict";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { sha } from "../cases";
import { asCsv, canonical } from "../analysis";
import { grade } from "./grade";
import { allViews, compare, digest, json, read } from "./core";
import { brief, issue, lockedPlan } from "./protocol";
import { stylesheet } from "./pages";

const [root, output, ...extra] = process.argv.slice(2);
assert(root && output && !extra.length, "Usage: bun benchmark/repair/report.ts STUDY NEW_OUTPUT");
const frozen = await lockedPlan(root);
const fileHash = await digest(join(root, "plan.json"));
const planHash = sha(canonical(frozen));
const source = join(root, "cases", "render1");
const manifest = await json(source, "manifest.json");
const arms = [frozen.baseline, ...frozen.candidates];
const scoredPhases = ["repair", "repeat"] as const;
const phases = [
  { phase: "pilot", ids: [frozen.protocol.pilot], variants: [frozen.baseline], seed: 0 },
  ...scoredPhases.map(phase => ({
    phase,
    ids: frozen.workloads[phase].ids,
    variants: arms,
    seed: frozen.workloads[phase].seeds[0],
  })),
];
const schedule = phases.flatMap(({ phase, ids, variants, seed }) =>
  ids.flatMap(id => variants.map(arm => ({ phase, id, arm, seed }))),
);
await mkdir(output);
const rows = [];
const observations = [];
const keys = [];
const browser = await chromium.launch();
try {
  assert.equal(browser.version(), manifest.browser);
  for (const entry of manifest.cases) {
    const dir = join(source, entry.id);
    assert.equal(await digest(join(dir, "page.html")), entry.source);
    assert.equal(await read(join(dir, "before", "theme.css")), stylesheet(entry.initial));
    assert.equal(await read(join(dir, "reference", "theme.css")), stylesheet(entry.target));
    assert.deepEqual(await compare(join(dir, "reference"), join(dir, "before")), entry.frames);
    for (const [i, v] of allViews.entries())
      assert.equal(await digest(join(dir, "reference", v.name + ".png")), entry.reference[i]);
  }
  for (const { phase, id, arm, seed } of schedule) {
    const key = phase + "-" + arm + "-" + id;
    keys.push(key);
    const dir = join(root, "runs", key);
    const entry = manifest.cases.find((c: { id: string }) => c.id === id);
    const input = sha(JSON.stringify({ entry, brief, renderer: frozen.protocol.renderer, issue }));
    assert.deepEqual(await json(dir, "request.json"), {
      key,
      id,
      arm,
      phase,
      artifact: frozen.protocol.packages[arm],
      plan: fileHash,
      input,
    });
    const score = await grade(browser, join(source, id), dir, join(output, key));
    assert.deepEqual(score, await json(dir, "score.json"), key);
    const parsed = "changed" in score ? score : null;
    const render = "frames" in score ? score : null;
    for (const v of render?.frames ?? [])
      assert.equal(await digest(join(dir, "final", v.name + ".png")), v.hash);
    if (phase !== "pilot")
      observations.push(
        JSON.stringify({
          arm,
          workload: phase,
          id,
          seed,
          plan_sha256: planHash,
          input_hash: input,
          status: score.valid ? "ok" : "invalid",
          metrics: { accuracy: score.exact },
        }),
      );
    rows.push({
      phase,
      id,
      arm,
      exact: score.exact,
      valid: score.valid,
      clean: entry.frames.every((f: { pixels: number }) => !f.pixels),
      verified: render?.verified ?? false,
      supplied: render?.supplied ?? false,
      geometry: render?.geometry ?? false,
      skill: score.skill,
      reports: score.reports.length,
      required: parsed?.required.join(" ") ?? "",
      changed: parsed?.changed.join(" ") ?? "",
      unnecessary: parsed?.unnecessary.join(" ") ?? "",
      wrong: parsed?.wrong.join(" ") ?? "",
      differentPixels: render?.frames.map(v => v.pixels).join(" ") ?? "",
      evidence: score.evidence,
      feedback: score.feedback,
      input,
    });
  }
} finally {
  await browser.close();
}
assert.deepEqual((await readdir(join(root, "runs"))).filter(k => !k.startsWith(".")).sort(), keys.sort());
await Bun.write(join(output, "observations.jsonl"), observations.join("\n") + "\n");
await Bun.write(join(output, "repairs.csv"), asCsv(rows));
const summary = [];
for (const phase of scoredPhases) {
  for (const arm of arms) {
    const set = rows.filter(r => r.phase === phase && r.arm === arm);
    const count = (key: "exact" | "valid" | "supplied" | "geometry" | "verified" | "clean") =>
      set.filter(r => r[key]).length;
    summary.push({
      phase,
      arm,
      n: set.length,
      valid: count("valid"),
      exact: count("exact"),
      supplied: count("supplied"),
      geometry: count("geometry"),
      verified: count("verified"),
      clean: count("clean"),
      preserved: set.filter(r => r.clean && r.exact).length,
      unnecessary: set.filter(r => r.unnecessary).length,
      used: set.filter(r => r.reports > 0).length,
      reported: set.filter(r => r.skill === "used").length,
      misses: set.filter(r => !r.exact).map(r => r.id),
    });
  }
}
await Bun.write(join(output, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
console.table(summary);
