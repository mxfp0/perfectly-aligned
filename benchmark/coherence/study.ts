import assert from "node:assert/strict";
import { copyFile, cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { canonical } from "../analysis";
import { sha } from "../cases";
import { brief, digest, enrollment, fingerprint, locked, packet, study, tasks } from "./protocol";
import { score } from "./score";

const [action, base, label, feedback] = process.argv.slice(2);
assert(
  base && (action === "init" || action === "prepare" || action === "collect"),
  "bun benchmark/coherence/study.ts init|prepare|collect STUDY [LABEL] [FEEDBACK]",
);
const root = resolve(base);
const save = (path: string, data: unknown) =>
  writeFile(path, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
if (action === "init") {
  const { plans } = await study(root);
  for (const name of ["runs", "locks"]) await mkdir(join(root, name));
  for (const [model, plan] of Object.entries(plans)) {
    await save(join(root, model + "-plan.json"), plan);
    console.log(model, sha(canonical(plan)));
  }
  await save(join(root, "enrollment.json"), enrollment);
  console.log("enrollment", await digest(join(root, "enrollment.json")));
  process.exit(0);
}
const entry = enrollment.find(e => e.label === label);
assert(entry);
const { arm, model } = entry;
const { cases, plans } = await locked(root);
const items = packet(cases, entry.packet);
const plan = plans[model];
const run = join(root, "runs", entry.label);
const lock = join(root, "locks", entry.label + ".txt");
const request = {
  ...entry,
  plan: sha(canonical(plan)),
  inputs: items.map(item => ({ id: item.id, hash: item.hash })),
};
const read = (path: string) => readFile(path, "utf8");

async function check(dir: string) {
  assert.equal(await read(join(dir, "REVIEW.md")), brief(arm));
  assert.deepEqual(await Bun.file(join(dir, "items.json")).json(), tasks(items));
  for (const c of items) assert.equal(await digest(join(dir, c.id + ".png")), c.hash);
  if (arm !== "plain") assert.equal(await fingerprint(dir), plan.protocol.packages[arm]);
}
if (action === "prepare") {
  await mkdir(run);
  const dir = await mkdtemp(join(tmpdir(), "rel-"));
  await writeFile(lock, dir, { flag: "wx" });
  await mkdir(join(dir, "out"));
  await cp("node_modules/pngjs", join(dir, "node_modules", "pngjs"), { recursive: true, dereference: true });
  if (arm !== "plain") await cp(join(root, "arms", arm), dir, { recursive: true });
  for (const { id } of items) await copyFile(join(root, "corpus", id + ".png"), join(dir, id + ".png"));
  await writeFile(join(dir, "REVIEW.md"), brief(arm));
  await save(join(dir, "items.json"), tasks(items));
  await check(dir);
  await save(join(run, "request.json"), request);
  console.log(entry.label, dir);
} else {
  const dir = await read(lock);
  assert.deepEqual(await Bun.file(join(run, "request.json")).json(), request);
  await check(dir);
  const paths = [
    "answers.json",
    "out/answers.json",
    ...items.flatMap(c => ["out/" + c.id + ".json", "out/" + c.id + ".png"]),
  ];
  for (const name of paths)
    if (await Bun.file(join(dir, name)).exists())
      await cp(join(dir, name), join(run, name), { force: false, errorOnExist: true });
  const answers = await Bun.file(join(run, "answers.json"))
    .json()
    .catch(() => null);
  const scores = items.map(c => score(c, answers));
  await save(join(run, "score.json"), scores);
  await writeFile(join(run, "feedback.txt"), (feedback ?? "").trim() + "\n", { flag: "wx" });
  console.log(entry.label, scores.filter(s => s.answer).length, "valid");
}
