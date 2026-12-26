import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { canonical, asCsv } from "../analysis";
import { sha } from "../cases";
import { readdirDirs, readText } from "../shared";
import {
  arms,
  assisted,
  brief,
  config,
  digest,
  fingerprint,
  models,
  packets,
  taskList,
  type Arm,
  type Phase,
} from "./protocol";
import { grade } from "./score";
import { summarize, compare, passed, scoreChecks, type Result } from "./analysis";
import type { FieldCase, Answer } from "./types";

const [base, out, stage = "final"] = process.argv.slice(2);
if (!base || !out || !["dev", "candidate", "final", "restored"].includes(stage))
  throw Error("bun benchmark/field/report.ts BASE OUT [dev|candidate|final|restored]");
const dir = resolve(base),
  dest = resolve(out);
const read = readText;
const json = async (path: string) => JSON.parse(await read(path));
const rowsOf = (v: unknown) => (Array.isArray(v) ? (v as Answer[]) : []);
const manifest = await read(join(dir, "corpus", "manifest.json"));
const cases: FieldCase[] = JSON.parse(manifest);
const byId = new Map(cases.map(c => [c.id, c]));
const schedule = packets(cases);
const sessions = new Set<string>();
const seen = new Set<string>();
const summaries = [],
  feedback = [],
  mistakes = [],
  details = [],
  pairs = [],
  consistency = [],
  checks = [],
  profile = [],
  completion = [];
const final = stage === "final";
const restored = stage === "restored";
const candidate = stage === "candidate" || final;
const variants: Arm[] = candidate ? [...arms, "v5"] : [...arms];
const phases: Phase[] = final ? ["pilot", "dev", "holdout", "repeat"] : restored ? ["dev"] : ["pilot", "dev"];
let promote = candidate && final;
const output: Record<string, string> = {};
for (const [agent, model] of Object.entries(models)) {
  const plan = await json(join(dir, agent + "-plan.json"));
  const subset = restored ? await json(join(dir, agent + "-subset-plan.json")) : null;
  const enrolled: number[] | undefined = subset?.protocol.subset;
  if (restored) {
    assert.deepEqual(enrolled, [5, 6, 9, 10]);
    assert.deepEqual(subset.protocol, { ...plan.protocol, subset: enrolled });
    assert.deepEqual(subset.workloads.dev.ids, enrolled.map(n => schedule.dev[n - 1]).flat());
  }
  const extra = candidate ? await json(join(dir, agent + "-candidate-plan.json")) : null;
  const planHash = sha(canonical(plan));
  const extensionHash = extra ? sha(canonical(extra)) : null;
  assert.equal(plan.protocol.manifest, sha(manifest));
  assert.deepEqual(plan.protocol.slots, schedule);
  assert.equal(plan.protocol.model, model);
  for (const [k, v] of Object.entries(config)) assert.deepEqual(plan.protocol[k], v);
  assert.equal(plan.protocol.package, await digest(join(dir, "arms", "v4.zip")));
  if (extra) {
    assert.deepEqual(extra.workloads, plan.workloads);
    assert.deepEqual(extra.protocol, {
      ...plan.protocol,
      parent: planHash,
      candidate: await fingerprint(join(dir, "arms", "v5")),
      candidateZip: await digest(join(dir, "arms", "v5.zip")),
      brief: brief("v4"),
    });
  }
  for (const [file, hash] of Object.entries(plan.protocol.checks))
    assert.equal(await digest(join(import.meta.dir, file)), hash);
  const observations = [],
    supplement = [];
  const data = new Map<string, Result[]>();
  const get = (phase: Phase, arm: Arm) => data.get(phase + "-" + arm)!;
  for (const phase of phases)
    for (const arm of variants) {
      if (arm === "v5" && phase === "pilot") continue;
      const prefix = agent + "-" + phase + "-" + arm;
      const rows: Result[] = [];
      const artifact = assisted(arm) ? await fingerprint(join(dir, "arms", arm === "v5" ? "v5" : "v4")) : null;
      if (artifact) assert.equal(artifact, arm === "v5" ? extra.protocol.candidate : plan.protocol.skill);
      for (const [index, ids] of schedule[phase].entries()) {
        const packet = index + 1;
        if (enrolled && !enrolled.includes(packet)) continue;
        const key = prefix + "-" + packet;
        const run = join(dir, "runs", key);
        const tasks = ids.map(id => byId.get(id)!);
        const request = await json(join(run, "request.json"));
        const item = await json(join(run, "record.json"));
        const cue = taskList(tasks, arm);
        assert.deepEqual(request, {
          key,
          phase,
          packet,
          arm,
          ids,
          hashes: Object.fromEntries(tasks.map(c => [c.id, c.hash])),
          plan: arm === "v5" ? extensionHash : planHash,
          artifact,
          prompt: sha(brief(arm)),
          cues: sha(canonical(cue)),
          model,
          effort: config.effort,
        });
        assert.equal(await read(join(run, "REVIEW.md")), brief(arm));
        assert.deepEqual(await json(join(run, "tasks.json")), cue);
        assert(!sessions.has(item.session) && item.session);
        sessions.add(item.session);
        seen.add(key);
        const raw = await read(join(run, "answers.json"));
        assert.equal(sha(raw), item.answers);
        let answers: unknown = null;
        try {
          answers = JSON.parse(raw);
        } catch {}
        const scores = grade(tasks, answers);
        assert.deepEqual(await json(join(run, "scores.json")), scores);
        for (const [name, value] of Object.entries(item.outputs)) {
          assert(ids.some(id => name === id + ".png" || name === id + ".json"));
          assert.equal(await digest(join(run, "out", name)), value);
        }
        const complete = !artifact || Object.keys(item.outputs).length === ids.length * 2;
        assert.equal(item.complete, complete);
        completion.push({
          model,
          phase,
          arm,
          packet,
          session: item.session,
          complete,
          valid: scores.every(s => s.valid),
        });

        for (const [i, t] of tasks.entries()) {
          const s = scores[i]!;
          const { id, app, view, scale, moves } = t;
          const expected = moves.length;
          rows.push({ ...s, packet, expected });
          const entry = { model, phase, arm, packet, session: item.session, id, app, view, scale, expected };
          const answer = s.valid ? rowsOf(answers).find(r => r.id === id) : undefined;
          const hints =
            arm === "v5" && item.outputs[id + ".json"]
              ? scoreChecks(t, (await json(join(run, "out", id + ".json"))).peerChecks)
              : null;
          const { matches, unmatched, ...summary } = s;
          feedback.push({
            ...entry,
            ...summary,
            evidence: answer?.evidence ?? "",
            feedback: answer?.feedback ?? "",
            fixes: JSON.stringify(answer?.fixes ?? []),
          });
          for (const m of matches) {
            const truth = moves[m.move]!;
            const fix = m.fix === null ? null : answer!.fixes[m.fix]!;
            const row = {
              ...entry,
              outcome: m.outcome,
              automatic: hints?.matches[m.move]?.outcome ?? "",
              group: truth.group,
              text: truth.text,
              cssPx: Math.abs(truth.dx + truth.dy) / scale,
              requiredX: truth.dx,
              requiredY: truth.dy,
              reportedX: fix?.dx ?? "",
              reportedY: fix?.dy ?? "",
              label: fix?.label ?? "",
            };
            details.push(row);
            if (m.outcome !== "exact") mistakes.push(row);
          }
          for (const index of unmatched) {
            const fix = answer!.fixes[index]!;
            mistakes.push({
              ...entry,
              outcome: "extra",
              automatic: "",
              group: "",
              text: "",
              cssPx: "",
              requiredX: "",
              requiredY: "",
              reportedX: fix.dx,
              reportedY: fix.dy,
              label: fix.label,
            });
          }
          if (phase === "pilot") continue;
          const observation = {
            arm,
            workload: phase,
            id,
            seed: phase === "repeat" ? 2 : 1,
            plan_sha256: subset ? sha(canonical(subset)) : planHash,
            input_hash: sha(
              canonical({
                common: config.common,
                model,
                effort: config.effort,
                scorer: plan.protocol.checks["score.ts"],
                task: t,
                ids,
              }),
            ),
            status: s.valid ? "ok" : "invalid",
            metrics: { accuracy: s.exact },
          };
          if (arm !== "v5") observations.push(observation);
          if (extra && (arm === "v4" || arm === "v5"))
            supplement.push({ ...observation, plan_sha256: extensionHash });
        }
      }
      data.set(phase + "-" + arm, rows);
      summaries.push({ model, phase, arm, ...summarize(rows) });
      if (phase === "dev" || phase === "holdout") {
        const apps = new Set(rows.map(r => byId.get(r.id)!.app));
        for (const app of apps)
          profile.push({ model, phase, arm, app, ...summarize(rows.filter(r => byId.get(r.id)!.app === app)) });
      }
      if (phase === "repeat") {
        const primary = get("holdout", arm);
        const previous = rows.map(r => primary.find(p => p.id === r.id)!);
        const changed = rows.filter((r, i) => r.exact !== previous[i]!.exact);
        consistency.push({
          model,
          arm,
          n: rows.length,
          first: previous.filter(r => r.exact).length,
          second: rows.filter(r => r.exact).length,
          flipped: changed.length,
          ids: changed.map(r => r.id).join(" "),
        });
      }
    }
  for (const phase of (final ? ["dev", "holdout"] : restored ? [] : ["dev"]) as Phase[]) {
    const contrasts: [Arm, Arm][] = [
      ["plain", "v4"],
      ["vision", "plain"],
      ["v4", "focus"],
    ];
    if (candidate) {
      contrasts.push(["v4", "v5"], ["plain", "v5"]);
      const pass = passed(summarize(get(phase, "v4")), summarize(get(phase, "v5")));
      checks.push({ model, phase, pass });
      promote &&= pass;
    }
    for (const [before, after] of contrasts)
      pairs.push({ model, phase, before, after, ...compare(get(phase, before), get(phase, after)) });
  }
  for (const [suffix, obs] of [
    ["base", observations],
    ["candidate", supplement],
  ] as const) {
    if (obs.length) output[agent + "-" + suffix + ".jsonl"] = obs.map(r => JSON.stringify(r)).join("\n") + "\n";
  }
}
if (final || restored) assert.deepEqual(new Set(await readdirDirs(join(dir, "runs"))), seen);
const summary = {
  stage,
  candidate,
  promote,
  sessions: sessions.size,
  pages: feedback.length,
  summaries,
  pairs,
  checks,
  consistency,
  profile,
};
output["summary.json"] = JSON.stringify(summary, null, 2) + "\n";
for (const [file, rows] of Object.entries({
  scores: summaries,
  feedback,
  errors: mistakes,
  targets: details,
  packets: completion,
  products: profile,
  repeats: consistency,
}))
  if (rows.length) {
    const cells = rows.map(row =>
      Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value ?? ""])),
    );
    output[file + ".csv"] = asCsv(cells);
  }
await mkdir(dest, { recursive: true });
for (const [file, text] of Object.entries(output)) await writeFile(join(dest, file), text, { flag: "wx" });
console.log(
  sessions.size,
  "sessions",
  feedback.length,
  "submissions",
  completion.filter(r => !r.complete).length,
  "sessions missing output files",
);
for (const r of summaries)
  console.log(
    r.model,
    r.phase,
    r.arm,
    r.exact + "/" + r.pages,
    "pages",
    r.correct + "/" + r.targets,
    "fixes",
    r.extras,
    "extras",
    r.cleanFalseAlarms,
    "clean alarms",
  );
