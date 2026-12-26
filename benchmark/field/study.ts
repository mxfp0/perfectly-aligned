import assert from "node:assert/strict";
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha } from "../cases";
import { canonical } from "../analysis";
import { readdirDirs, readText, storeJson } from "../shared";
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
import type { FieldCase } from "./types";

const [action, base, agent, phaseArg, armArg, batch, session] = process.argv.slice(2);
if (!base || (agent !== "sol" && agent !== "luna"))
  throw Error(
    "bun benchmark/field/study.ts init|extend|prepare|collect BASE sol|luna [PHASE ARM BATCH SESSION]",
  );
const dir = resolve(base);
const read = readText;
const store = storeJson;
const manifest = await read(join(dir, "corpus", "manifest.json"));
const cases: FieldCase[] = JSON.parse(manifest);
const slots = packets(cases);
const files = ["protocol.ts", "score.ts", "study.ts", "types.ts"];
const checks = Object.fromEntries(
  await Promise.all(files.map(async file => [file, await digest(join(import.meta.dir, file))])),
);
const skill = (arm: Arm) => join(dir, "arms", arm === "focus" ? "v4" : arm);
const protocol = {
  ...config,
  model: models[agent],
  checks,
  slots,
  manifest: sha(manifest),
  skill: await fingerprint(skill("v4")),
  package: await digest(join(dir, "arms", "v4.zip")),
  pngjs: await digest("node_modules/pngjs/package.json"),
  prompts: Object.fromEntries(arms.map(arm => [arm, brief(arm)])),
};
const workloads = Object.fromEntries(
  (["dev", "holdout", "repeat"] as const).map(phase => [
    phase,
    { ids: slots[phase].flat(), seeds: [phase === "repeat" ? 2 : 1], metrics: { accuracy: "%" } },
  ]),
);
const plan = { baseline: "v4", candidates: arms.filter(a => a !== "v4"), protocol, workloads };
const planFile = join(dir, agent + "-plan.json");
const extensionFile = join(dir, agent + "-candidate-plan.json");
if (action === "init") {
  for (const name of ["runs", "locks", "results", "history"]) await mkdir(join(dir, name), { recursive: true });
  await store(planFile, plan);
  const historyField = join(dir, "history", "field");
  if (!(await Bun.file(join(historyField, "protocol.ts")).exists())) {
    await cp(import.meta.dir, historyField, { recursive: true });
    for (const name of ["analysis", "cases", "protocol", "shared"])
      await copyFile(join(import.meta.dir, "..", name + ".ts"), join(dir, "history", name + ".ts"));
  }
  console.log("Locked", sha(canonical(plan)));
  process.exit();
}
assert.deepEqual(JSON.parse(await read(planFile)), plan, "Frozen plan changed");
const phase = phaseArg as Phase,
  arm = armArg as Arm;
let planHash = sha(canonical(plan));
if (action === "extend" || arm === "v5") {
  const candidate = {
    baseline: "v4",
    candidates: ["v5"],
    protocol: {
      ...protocol,
      parent: planHash,
      candidate: await fingerprint(skill("v5")),
      candidateZip: await digest(join(dir, "arms", "v5.zip")),
      brief: brief("v5"),
    },
    workloads,
  };
  assert.equal(brief("v5"), brief("v4"));
  planHash = sha(canonical(candidate));
  if (action === "extend") {
    assert(
      !(await readdirDirs(join(dir, "runs"))).some(n => /-(holdout|repeat)-/.test(n)),
      "Holdout already exposed",
    );
    for (const model of Object.keys(models))
      for (const control of arms)
        for (let i = 1; i <= slots.dev.length; i++)
          await read(join(dir, "runs", model + "-dev-" + control + "-" + i, "record.json"));
    await store(extensionFile, candidate);
    console.log("Candidate locked", planHash);
    process.exit();
  }
  assert.deepEqual(JSON.parse(await read(extensionFile)), candidate);
}
assert(Object.hasOwn(slots, phase) && (arms.includes(arm as (typeof arms)[number]) || arm === "v5"));
const packet = Number(batch);
const ids = slots[phase][packet - 1]!;
assert(ids);
const tasks = ids.map(id => cases.find(c => c.id === id)!);
const key = `${agent}-${phase}-${arm}-${packet}`;
const run = join(dir, "runs", key);
const lock = join(dir, "locks", key + ".txt");
const artifact = assisted(arm) ? await fingerprint(skill(arm)) : null;
const cue = taskList(tasks, arm);
const request = {
  key,
  phase,
  packet,
  arm,
  ids,
  hashes: Object.fromEntries(tasks.map(c => [c.id, c.hash])),
  plan: planHash,
  artifact,
  prompt: sha(brief(arm)),
  cues: sha(canonical(cue)),
  model: protocol.model,
  effort: config.effort,
};
async function validate(path: string) {
  assert.equal(await read(join(path, "REVIEW.md")), brief(arm));
  assert.deepEqual(JSON.parse(await read(join(path, "tasks.json"))), cue);
  for (const c of tasks) assert.equal(await digest(join(path, c.id + ".png")), c.hash);
  if (artifact) assert.equal(await fingerprint(path), artifact);
}
if (action === "prepare") {
  await mkdir(run);
  const path = await mkdtemp(join(tmpdir(), "review-"));
  await writeFile(lock, path, { flag: "wx" });
  for (const c of tasks)
    await copyFile(join(dir, "corpus", "screens", c.id + ".png"), join(path, c.id + ".png"));
  await writeFile(join(path, "REVIEW.md"), brief(arm));
  await store(join(path, "tasks.json"), cue);
  if (artifact)
    await cp(join(skill(arm), "perfectly-aligned"), join(path, "perfectly-aligned"), { recursive: true });
  if (arm !== "vision")
    await cp("node_modules/pngjs", join(path, "node_modules", "pngjs"), { recursive: true, dereference: true });
  await mkdir(join(path, "out"));
  await validate(path);
  await store(join(run, "request.json"), request);
  await copyFile(join(path, "REVIEW.md"), join(run, "REVIEW.md"));
  await copyFile(join(path, "tasks.json"), join(run, "tasks.json"));
  console.log(key, path);
} else if (action === "collect") {
  assert(session, "Provide a unique session label");
  const path = await read(lock);
  await validate(path);
  assert.deepEqual(JSON.parse(await read(join(run, "request.json"))), request);
  const file = join(path, "answers.json");
  const raw = (await Bun.file(file).exists()) ? await read(file) : "";
  let answers: unknown = null;
  try {
    answers = JSON.parse(raw);
  } catch {}
  const scores = grade(tasks, answers);
  const outputs: Record<string, string> = {};
  if (artifact) {
    await mkdir(join(run, "out"), { recursive: true });
    for (const id of ids)
      for (const ext of ["png", "json"]) {
        const name = id + "." + ext;
        const source = join(path, "out", name);
        if (await Bun.file(source).exists()) {
          outputs[name] = await digest(source);
          await copyFile(source, join(run, "out", name));
        }
      }
  }
  const scripts = (await readdir(path, { withFileTypes: true })).filter(
    f => f.isFile() && /\.(?:[cm]?js|ts|py|sh)$/.test(f.name),
  );
  for (const script of scripts) await copyFile(join(path, script.name), join(run, script.name));
  await writeFile(join(run, "answers.json"), raw, { flag: "wx" });
  await store(join(run, "scores.json"), scores);
  await store(join(run, "record.json"), {
    session,
    answers: sha(raw),
    outputs,
    complete: !artifact || Object.keys(outputs).length === ids.length * 2,
  });
  console.log(
    key,
    scores
      .map(s => (s.valid ? (s.exact ? "OK" : `${s.correct}/${s.located + s.missed}+${s.extras}`) : "invalid"))
      .join(" "),
    Object.keys(outputs).length,
  );
} else throw Error("Unknown action");
