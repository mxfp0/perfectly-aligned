import assert from "node:assert/strict";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { type Box } from "../src/geometry";
import { type Case, sha } from "./cases";
import { auditBoxes, asCsv, canonical, paired } from "./analysis";
import { grade, readAnswers, coverage, type Answer } from "./score";
import { gradeDistances } from "./distances";
import { effort, model, prompt, schedule } from "./protocol";
import { suites, type Suite } from "./suites";

const [root, output = "dist/results", corpora = "dist"] = process.argv.slice(2);
if (!root) throw Error("Usage: bun benchmark/report.ts STUDY [OUTPUT [CORPORA]]");
const read = (path: string) => readFile(path, "utf8");
const json = (...parts: string[]) => Bun.file(join(...parts)).json();
const save = (name: string, data: unknown) =>
  Bun.write(join(output, name), typeof data === "string" ? data : JSON.stringify(data, null, 2) + "\n");
const counter = (arr: boolean[]) => arr.filter(Boolean).length;
const rows: Record<string, string | number | boolean>[] = [];
const layouts: Record<string, string | number | boolean>[] = [];
const scores = [] as object[],
  differences = [] as object[],
  tools = [] as object[],
  changes = [] as object[];
const seenPng = new Set<string>();
await mkdir(output, { recursive: true });

type Phase = keyof ReturnType<typeof schedule>;
type Result = {
  id: string;
  result: string;
  decision: string;
  matched?: boolean;
  clean: boolean;
  comment: boolean;
  measured: boolean;
};
type Report = { regions: Box[]; boxes?: Box[]; labelGaps?: unknown; width: number; height: number };

async function fingerprint(dir: string) {
  const names = ["SKILL.md", "agents/openai.yaml", "scripts/measure.cjs"];
  const hashes = await Promise.all(
    names.map(async name => sha(await readFile(join(dir, "perfectly-aligned", name)))),
  );
  return { artifact: sha(hashes.join("/")), script: hashes[2] };
}

async function verifyMeasurement(packet: string, independent: string, c: Case) {
  const prefix = join(packet, "out", c.id);
  const report: Report = await json(prefix + ".json");
  const image = await readFile(prefix + ".png");
  const expected: Report = await json(independent, c.id + ".json");
  assert.deepEqual([report.width, report.height], [c.width, c.height]);
  assert(image.length > 24 && image.subarray(0, 8).toString("hex") === "89504e470d0a1a0a");
  assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [c.width, c.height]);
  assert.deepEqual(report.regions, expected.regions);
  assert.deepEqual(report.boxes, expected.boxes);
  assert.deepEqual(report.labelGaps, expected.labelGaps);
}

for (const suite of Object.keys(suites) as Suite[]) {
  const dense = suite !== "S1",
    layered = suite === "S3";
  const folder = suites[suite].folder;
  const dir = join(root, dense ? folder : "");
  const source = join(corpora, folder);
  const manifest = await read(join(dir, "manifest.json"));
  assert.equal(manifest, await read(join(source, "manifest.json")));
  const cases: Case[] = JSON.parse(manifest).cases;
  const byId = new Map(cases.map(c => [c.id, c]));
  assert.equal(byId.size, cases.length);
  for (const c of cases) {
    assert.equal(sha(await readFile(join(source, "screens", c.id + ".png"))), c.png);
    assert(!seenPng.has(c.png));
    seenPng.add(c.png);
  }
  const plan = await json(dir, "plan.json");
  const supplement = layered ? null : await read(join(dir, "v3-extension.json"));
  const extension = supplement && JSON.parse(supplement);
  const hash = sha(manifest),
    planHash = sha(await read(join(dir, "plan.json"))),
    extraHash = supplement && sha(supplement);
  const scorer = sha(
    (await read(join(import.meta.dir, "score.ts"))) +
      (dense ? await read(join(import.meta.dir, "distances.ts")) : ""),
  );
  const slots = schedule(cases, dense);
  assert.deepEqual(plan.protocol.slots, slots);
  assert.equal(plan.protocol.name, suite);
  assert.equal(plan.protocol.manifest, hash);
  assert.equal(plan.protocol.scorer, scorer);
  assert.equal(plan.protocol.assisted, prompt(false, dense));
  assert.equal(plan.protocol.vision, prompt(true, dense));
  assert.equal(plan.protocol.model, model);
  assert.equal(plan.protocol.effort, effort);
  const versions = new Map<string, Awaited<ReturnType<typeof fingerprint>>>();
  for (const arm of ["v0", ...(!layered ? ["v1"] : []), "v2", "v3", "v4"])
    versions.set(arm, await fingerprint(join(dir, "arms", arm)));
  if (extension)
    assert.deepEqual(extension, {
      originalHash: planHash,
      arm: "v3",
      artifact: versions.get("v3")!.artifact,
      comparesWith: ["v0", "v2"],
      phases: Object.keys(plan.workloads),
    });
  const observations: string[] = [],
    additional: string[] = [],
    runs: string[] = [];
  const first = new Map<string, Result>();
  const primaryHash = sha(canonical(plan));
  for (const phase of Object.keys(slots) as Phase[]) {
    const arms: string[] = [plan.baseline];
    if (phase !== "pilot")
      arms.push(...plan.workloads[phase].candidates, ...(extension ? [extension.arm] : []));
    const grouped = new Map<string, Result[][]>();
    for (const arm of arms) {
      const packets: Result[][] = [];
      const artifact = arm === "vision" ? null : versions.get(arm)!.artifact;
      const extra = arm === extension?.arm;
      const study = extra ? extraHash : planHash;
      for (const [index, ids] of slots[phase].entries()) {
        const batch = index + 1,
          key = `${phase}-${arm}-${batch}`;
        runs.push(key);
        const p = join(dir, "runs", key);
        const request = await json(p, "request.json"),
          archived = await json(p, "scores.json");
        const cue = ids.map(id => ({ id, file: id + ".png", intent: byId.get(id)!.intent }));
        for (const [field, value] of Object.entries({ key, ids, model, effort, artifact, hash, plan: study })) {
          assert.deepEqual(request[field], value, key);
          assert.deepEqual(archived[field], value, key);
        }
        assert.deepEqual(request.cue, cue);
        assert.equal(request.prompt, prompt(arm === "vision", dense));
        const answers = readAnswers(await read(join(p, "answers.json")));
        assert.equal(archived.count, answers.length);
        const packet: Result[] = [];
        assert.equal(archived.grades.length, ids.length);

        for (const [i, id] of ids.entries()) {
          const c = byId.get(id)!;
          const input = sha(JSON.stringify({ c, packet: cue, model, effort, protocol: suite, scorer }));
          const answer = answers.find(a => a && typeof a === "object" && "id" in a && a.id === id) as
            (Answer & { px?: number[] }) | undefined;
          const gaps = dense ? gradeDistances(c, answers) : undefined;
          const outcome = gaps ?? { result: grade(c, answers) };
          const { result } = outcome;
          const decision = gaps?.decision ?? result;
          const measured = arm !== "vision";
          if (measured) await verifyMeasurement(p, join(dir, "results", arm), c);
          assert.deepEqual(
            archived.grades[i],
            { id, family: c.family, solution: c.solution, input, measured, ...outcome },
            key + " " + id,
          );
          const record = {
            id,
            result,
            decision,
            matched: gaps?.matched,
            clean: c.solution.item === 0,
            comment: typeof answer?.feedback === "string" && !!answer.feedback.trim(),
            measured,
          };
          packet.push(record);
          if (phase === "holdout") first.set(arm + id, record);
          rows.push({
            suite,
            phase,
            arm,
            batch,
            id,
            family: c.family,
            scale: c.scale,
            intent: c.intent,
            correctItem: c.solution.item,
            correctDx: c.solution.dx,
            correctDy: c.solution.dy,
            correctGaps: gaps?.expected.join(" ") ?? "",
            item: answer?.item ?? "",
            dx: answer?.dx ?? "",
            dy: answer?.dy ?? "",
            px: Array.isArray(answer?.px) ? answer.px.join(" ") : "",
            result,
            decision,
            matched: gaps?.matched ?? "",
            measured,
            evidence: answer?.evidence ?? "",
            feedback: answer?.feedback ?? "",
            input,
          });
          if (phase !== "pilot") {
            const log = extra ? additional : observations;
            log.push(
              JSON.stringify({
                arm,
                workload: phase,
                id,
                seed: plan.workloads[phase].seeds[0],
                plan_sha256: extra ? sha(canonical(extension)) : primaryHash,
                input_hash: input,
                status: result === "invalid" ? "invalid" : "ok",
                metrics: { accuracy: result === "exact" },
              }),
            );
          }
        }
        packets.push(packet);
      }
      grouped.set(arm, packets);
      const set = packets.flat();
      const count = (fn: (r: Result) => boolean) => set.filter(fn).length;
      scores.push({
        suite,
        phase,
        arm,
        n: set.length,
        exact: count(r => r.result === "exact"),
        decision: count(r => r.decision === "exact"),
        direction: count(r => !r.clean && ["exact", "wrong distance"].includes(r.decision)),
        gaps: dense ? count(r => !!r.matched) : null,
        clean: count(r => r.clean),
        preserved: count(r => r.clean && r.decision === "exact"),
        comments: count(r => r.comment),
        measured: count(r => r.measured),
        misses: set.filter(r => r.result !== "exact").map(r => [r.id, r.result]),
        ...(phase === "repeat"
          ? {
              changedCorrectness: count(
                r => (r.result === "exact") !== (first.get(arm + r.id)!.result === "exact"),
              ),
            }
          : {}),
      });
    }

    for (const [i, base] of arms.entries()) {
      for (const candidate of arms.slice(i + 1)) {
        const a = grouped.get(base)!,
          b = grouped.get(candidate)!;
        const byPacket = a.map((packet, index) =>
          packet.map((before, j) => {
            const after = b[index]![j]!;
            assert.equal(before.id, after.id);
            return Number(after.result === "exact") - Number(before.result === "exact");
          }),
        );
        differences.push({ suite, phase, base, candidate, ...paired(byPacket) });
      }
    }
  }
  assert.deepEqual((await readdir(join(dir, "runs"))).filter(k => !k.startsWith(".")).sort(), runs.sort());
  await save(suite + "-observations.jsonl", observations.join("\n") + "\n");
  if (additional.length) await save(suite + "-extension.jsonl", additional.join("\n") + "\n");
  for (const split of ["dev", "holdout"]) {
    const pool = cases.filter(c => c.split === split);
    const controls: Record<string, Box[]> = await json(source, "controls-" + split + ".json");
    assert.deepEqual(Object.keys(controls).sort(), pool.map(c => c.id).sort());
    const originals = new Map<string, Report>();
    const recovered = new Map<string, boolean[]>();
    for (const [arm, { script }] of versions) {
      if (split === "holdout" && arm === "v1") continue;
      const path = join(dir, "results", arm);
      const archive = await json(path, split + ".json");
      assert.equal(archive.manifest, hash);
      assert.equal(archive.script, script);
      assert.equal(archive.rows.length, pool.length);
      const stats: (ReturnType<typeof coverage> &
        ReturnType<typeof auditBoxes> & { targetEdges: boolean; anchorEdges: boolean })[] = [];
      for (const [index, c] of pool.entries()) {
        const report: Report = await json(path, c.id + ".json");
        const { boxes, labelGaps, ...original } = report;
        if (arm === "v0") originals.set(c.id, report);
        else assert.deepEqual(original, originals.get(c.id));
        const { regions } = report;
        const observation = {
          id: c.id,
          family: c.family,
          ...coverage(c, [...regions, ...(boxes ?? [])]),
          regionOnly: coverage(c, regions).exact,
        };
        const saved = archive.rows[index];
        // v0 predates the separate box pass and the regionOnly column.
        assert.deepEqual(arm === "v0" ? { regionOnly: saved.exact, ...saved } : saved, observation);
        const hasEdges = (t: Box) =>
          !!boxes?.some(
            b => t.left === b.left && t.right === b.right && t.top === b.top && t.bottom === b.bottom,
          );
        const audit = {
          ...auditBoxes(controls[c.id]!, boxes ?? []),
          targetEdges: c.targets.every(hasEdges),
          anchorEdges: c.anchors.length > 0 && c.anchors.every(hasEdges),
        };
        stats.push({ ...observation, ...audit });
        layouts.push({ suite, split, arm, ...observation, ...audit });
      }
      const exact = stats.map(r => r.exact);
      for (const [base, old] of recovered) {
        changes.push({
          suite,
          split,
          base,
          arm,
          gains: counter(exact.map((v, i) => v && !old[i])),
          losses: counter(old.map((v, i) => v && !exact[i])),
        });
      }
      recovered.set(arm, exact);
      const sum = (field: keyof ReturnType<typeof auditBoxes>) => stats.reduce((n, r) => n + r[field], 0);
      tools.push({
        suite,
        split,
        arm,
        n: pool.length,
        complete: stats.filter(r => r.complete).length,
        exact: counter(exact),
        ...(arm === "v0"
          ? {}
          : {
              smallCandidates: sum("smallCandidates"),
              unmatched: sum("unmatched"),
              smallExact: sum("smallExact"),
              smallExpected: sum("smallExpected"),
              allExact: sum("allExact"),
              targetEdges: stats.filter(r => r.targetEdges).length,
              anchorEdges: stats.filter(r => r.anchorEdges).length,
            }),
      });
    }
  }
}
await save("answers.csv", asCsv(rows));
const fields = Object.keys(rows[0]!);
await save(
  "feedback.csv",
  asCsv(
    rows.filter(r => String(r.feedback).trim()),
    fields,
  ),
);
await save(
  "mistakes.csv",
  asCsv(
    rows.filter(r => r.result !== "exact"),
    fields,
  ),
);
await save("geometry.csv", asCsv(layouts));
await save("summary.json", { scores, differences, tools, changes });
console.log(
  "Verified",
  seenPng.size,
  "screens,",
  rows.length,
  "answers and",
  layouts.length,
  "CLI measurements.",
);
