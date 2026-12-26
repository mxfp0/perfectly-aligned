import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { asCsv, canonical } from "../analysis";
import { sha } from "../cases";
import { readdirDirs, readJson } from "../shared";
import { arms, digest, enrollment, inputHash, locked, models, packet, type Model } from "./protocol";
import { score } from "./score";
import { variants } from "./types";

const [base, output] = process.argv.slice(2);
assert(base && output, "bun benchmark/coherence/report.ts STUDY NEW_OUTPUT");
const root = resolve(base);
const { cases, plans } = await locked(root);
const json = readJson;
assert.deepEqual(
  await readdirDirs(join(root, "runs")),
  enrollment.map(e => e.label),
);
for (const c of cases) assert.equal(await digest(join(root, "corpus", c.id + ".png")), c.hash);
async function review(entry: (typeof enrollment)[number]) {
  const run = join(root, "runs", entry.label);
  const items = packet(cases, entry.packet);
  const plan = sha(canonical(plans[entry.model]));
  const inputs = items.map(({ id, hash }) => ({ id, hash }));
  assert.deepEqual(await json(run, "request.json"), { ...entry, plan, inputs });
  const answers = await json(run, "answers.json").catch(() => null);
  const results = items.map(c => score(c, answers));
  assert.deepEqual(await json(run, "score.json"), results);
  const feedback = { ...entry, obstacle: (await readFile(join(run, "feedback.txt"), "utf8")).trim() };
  const rows = results.map((result, i) => {
    const item = items[i]!;
    const expected = variants[item.variant];
    const { answer, ...checks } = result;
    return {
      ...entry,
      ...checks,
      family: item.family,
      variant: item.variant,
      owner: item.owner + 1,
      cue: expected.cue,
      expected: expected.expected ?? "",
      chose: answer?.owner ?? "",
      noticed: answer?.cue ?? "",
      action: answer?.action ?? "",
      evidence: answer?.evidence ?? "",
      input: inputHash(item),
      plan,
    };
  });
  return { rows, feedback };
}
const sessions = await Promise.all(enrollment.map(review));
const rows = sessions.flatMap(s => s.rows);
const feedback = sessions.map(s => s.feedback);
assert.equal(rows.length, 288);
await mkdir(output);
const save = (name: string, text: string) => writeFile(join(output, name), text, { flag: "wx" });
await save("reviews.csv", asCsv(rows.map(r => ({ ...r, decision: r.decision ?? "" }))));
await save("feedback.csv", asCsv(feedback));
const totals = [];
const responses = [];
for (const model of Object.keys(models) as Model[]) {
  const sample = rows.filter(r => r.model === model);
  const observations = sample.map(r => ({
    arm: r.arm,
    workload: "coherence",
    id: r.id,
    seed: 1,
    plan_sha256: r.plan,
    input_hash: r.input,
    status: r.chose ? "ok" : "invalid",
    metrics: { accuracy: r.accurate },
  }));
  await save(model + ".jsonl", observations.map(r => JSON.stringify(r)).join("\n") + "\n");
  for (const arm of arms) {
    const set = sample.filter(r => r.arm === arm);
    const ref = sample.filter(r => r.arm === "v4");
    const count = (test: (r: (typeof set)[number]) => boolean) => set.filter(test).length;
    const baseline = (id: string) => ref.find(r => r.id === id)!;
    totals.push({
      model,
      arm,
      n: set.length,
      valid: count(r => !!r.chose),
      owner: count(r => r.ownerCorrect),
      cue: count(r => r.cueCorrect),
      both: count(r => r.accurate),
      gained: count(r => r.accurate && !baseline(r.id).accurate),
      lost: count(r => !r.accurate && baseline(r.id).accurate),
      keyed: count(r => r.decision !== null),
      agreed: count(r => r.decision === true),
      preserved: count(r => r.expected === "keep" && !!r.decision),
      clarified: count(r => r.expected === "strengthen" && !!r.decision),
    });
    for (const variant of Object.keys(variants)) {
      const subset = set.filter(r => r.variant === variant);
      assert.equal(subset.length, 8);
      responses.push({
        model,
        arm,
        variant,
        n: subset.length,
        accurate: subset.filter(r => r.accurate).length,
        keep: subset.filter(r => r.action === "keep").length,
        strengthen: subset.filter(r => r.action === "strengthen").length,
      });
    }
  }
}
await save(
  "summary.json",
  JSON.stringify({ sessions: feedback.length, reviews: rows.length, totals, responses }, null, 2) + "\n",
);
await save("actions.csv", asCsv(responses));
console.table(totals);
