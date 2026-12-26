import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, mkdtemp, copyFile, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha, type Case } from "./cases";
import { model, effort, prompt, schedule } from "./protocol";
import { grade, readAnswers } from "./score";
import { gradeDistances } from "./distances";

const [op, root, phase = "", arm = "", packet = "1", corpus = "dist/benchmark"] = process.argv.slice(2);
if (!root)
  throw Error(
    "Usage: bun benchmark/study.ts init|extend|prepare|collect STUDY [pilot|dev|holdout|repeat ARM BATCH CORPUS]",
  );
const source = resolve(corpus);
const lab = resolve(root);
const read = (path: string) => readFile(path, "utf8");
const bytes = await read(join(source, "manifest.json"));
const { cases, suite }: { cases: Case[]; suite?: string } = JSON.parse(bytes);
const layered = suite === "S3";
const dense = layered || suite === "S2";
const scheduleByPhase = schedule(cases, dense);
const rubric =
  (await read(join(import.meta.dir, "score.ts"))) +
  (dense ? await read(join(import.meta.dir, "distances.ts")) : "");
const store = (file: string, obj: unknown) =>
  writeFile(file, JSON.stringify(obj, null, 2) + "\n", { flag: "wx" });
const plan = {
  baseline: layered ? "v3" : "v0",
  candidates: layered ? ["v0", "v2", "v4", "vision"] : ["v1", "v2", "vision"],
  protocol: {
    name: suite ?? "S1",
    model,
    effort,
    history: "none",
    manifest: sha(bytes),
    scorer: sha(rubric),
    assisted: prompt(false, dense),
    vision: prompt(true, dense),
    slots: scheduleByPhase,
    seedMeaning: "independent session ordinal, not a model sampling seed",
  },
  workloads: {
    dev: {
      ids: scheduleByPhase.dev.flat(),
      candidates: layered ? ["v2", "v4"] : ["v1", "v2"],
      seeds: [1],
      metrics: { accuracy: "%" },
    },
    holdout: {
      ids: scheduleByPhase.holdout.flat(),
      candidates: layered ? ["v0", "v2", "v4", "vision"] : ["v2", "vision"],
      seeds: [1],
      metrics: { accuracy: "%" },
    },
    repeat: {
      ids: scheduleByPhase.repeat.flat(),
      candidates: layered ? ["v4"] : ["v2"],
      seeds: [2],
      metrics: { accuracy: "%" },
    },
  },
};
const planFile = join(lab, "plan.json");
if (op === "init") {
  for (const name of ["runs", "arms", "results", "history"]) await mkdir(join(lab, name), { recursive: true });
  await store(planFile, plan);
  await copyFile(join(source, "manifest.json"), join(lab, "manifest.json"));
  for (const file of [
    "cases",
    "generate",
    "scenes",
    "score",
    "study",
    "protocol",
    "dense",
    "distances",
    "measure",
    "layered",
    "suites",
    "controls",
  ])
    await copyFile(join(import.meta.dir, file + ".ts"), join(lab, "history", file + ".ts"));
  console.log("Frozen plan", planFile);
  process.exit();
}
assert.deepEqual(JSON.parse(await read(planFile)), plan, "Inputs or plan changed");
assert(Object.hasOwn(scheduleByPhase, phase));
const ids = scheduleByPhase[phase as keyof typeof scheduleByPhase][Number(packet) - 1];
assert(ids);
const config: { candidates: string[] } =
  phase === "pilot" ? { candidates: [] } : plan.workloads[phase as keyof typeof plan.workloads];
assert(
  arm === plan.baseline || config.candidates.includes(arm) || (phase !== "pilot" && !layered && arm === "v3"),
);
const tasks = ids.map(id => cases.find(c => c.id === id)!);
const key = `${phase}-${arm}-${packet}`,
  dir = join(lab, "runs", key);
const control = arm === "vision";
const brief = prompt(control, dense);
const cue = tasks.map(({ id, intent }) => ({ id, file: id + ".png", intent }));
const skill = "perfectly-aligned";
const archive = join(lab, "arms", arm);
async function fingerprint(path: string) {
  const files = ["SKILL.md", "agents/openai.yaml", "scripts/measure.cjs"];
  return sha(
    (await Promise.all(files.map(async file => sha(await readFile(join(path, skill, file)))))).join("/"),
  );
}
const artifact = control ? null : await fingerprint(archive);
const originalHash = sha(await read(planFile));
let planHash = originalHash;
if (arm !== plan.baseline && !plan.candidates.includes(arm)) {
  const file = join(lab, arm + "-extension.json");
  const extension = {
    originalHash,
    arm,
    artifact,
    comparesWith: ["v0", "v2"],
    phases: Object.keys(plan.workloads),
  };
  if (op === "extend") {
    await store(file, extension);
    console.log("Additional arm frozen", sha(await read(file)));
    process.exit();
  }
  assert.deepEqual(JSON.parse(await read(file)), extension);
  planHash = sha(await read(file));
}
const packetIdentity = { key, model, effort, artifact, ids, hash: sha(bytes), plan: planHash };
if (op === "prepare") {
  await mkdir(dir);
  const path = await mkdtemp(join(tmpdir(), "screen-"));
  if (!control) await cp(join(archive, skill), join(path, skill), { recursive: true });
  await mkdir(join(path, "out"));
  await store(join(path, "tasks.json"), cue);
  await writeFile(join(path, "REVIEW.md"), brief);
  for (const c of tasks) {
    const png = await readFile(join(source, "screens", c.id + ".png"));
    assert.equal(sha(png), c.png);
    await writeFile(join(path, c.id + ".png"), png);
  }
  await store(join(dir, "request.json"), {
    ...packetIdentity,
    path,
    prepared: new Date().toISOString(),
    cue,
    prompt: brief,
  });
  console.log(key, path);
} else if (op === "collect") {
  const {
    path,
    prepared,
    cue: issued,
    prompt: instruction,
    ...identity
  } = JSON.parse(await read(join(dir, "request.json")));
  assert.deepEqual(identity, packetIdentity);
  assert.deepEqual(issued, cue);
  assert.equal(instruction, brief);
  assert.equal(await read(join(path, "REVIEW.md")), instruction);
  assert.deepEqual(JSON.parse(await read(join(path, "tasks.json"))), issued);
  if (!control) assert.equal(await fingerprint(path), artifact);
  const raw = await read(join(path, "answers.json"));
  const answers = readAnswers(raw);
  const grades = [];
  for (const c of tasks) {
    assert.equal(sha(await readFile(join(path, c.id + ".png"))), c.png);
    const outcome = dense ? gradeDistances(c, answers) : { result: grade(c, answers) };
    let measured = false;
    if (!control) {
      const report = join(path, "out", c.id);
      if ((await Bun.file(report + ".json").exists()) && (await Bun.file(report + ".png").exists())) {
        const { height, width } = JSON.parse(await read(report + ".json"));
        measured = height === c.height && width === c.width;
      }
    }
    const input = sha(
      JSON.stringify({
        c,
        packet: cue,
        model,
        effort,
        protocol: plan.protocol.name,
        scorer: plan.protocol.scorer,
      }),
    );
    grades.push({ id: c.id, family: c.family, solution: c.solution, input, measured, ...outcome });
  }
  await writeFile(join(dir, "answers.json"), raw, { flag: "wx" });
  if (!control) await cp(join(path, "out"), join(dir, "out"), { recursive: true });
  await store(join(dir, "scores.json"), {
    ...packetIdentity,
    prepared,
    archived: new Date().toISOString(),
    count: answers.length,
    grades,
  });
  console.log(
    key,
    grades.filter(g => g.result === "exact").length + "/" + grades.length,
    "measured",
    grades.filter(g => g.measured).length,
    "answer rows",
    answers.length,
  );
  for (const g of grades)
    if (g.result !== "exact") console.log(g.id, g.family, g.result, JSON.stringify(g.solution));
} else throw Error("Unknown operation");
