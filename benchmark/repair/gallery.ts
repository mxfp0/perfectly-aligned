import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sha } from "../cases";
import { allViews, json } from "./core";
import { lockedPlan } from "./protocol";

const [root, file] = process.argv.slice(2);
if (!root || !file) throw Error("bun benchmark/repair/gallery.ts STUDY OUTPUT.html");
const plan = await lockedPlan(root);
const model = plan.protocol.model === "gpt-6-luna" ? "Luna" : "Sol 6.2";
const arms = [plan.baseline, ...plan.candidates];
const cases = join(root, "cases/render1");
const manifest = await json(cases, "manifest.json");
const images: Record<string, string> = {};
async function frames(dir: string, hashes: string[]) {
  const keys = [];
  for (const [i, v] of allViews.entries()) {
    const data = await readFile(join(dir, v.name + ".png"));
    const key = sha(data);
    assert.equal(key, hashes[i]);
    images[key] ??= "data:image/png;base64," + data.toString("base64");
    keys.push(key);
  }
  return keys;
}
const tasks = [];
for (const id of plan.workloads.repair.ids) {
  const entry = manifest.cases.find((c: { id: string }) => c.id === id);
  const { initial, target } = entry;
  const before = await frames(
    join(cases, id, "before"),
    entry.frames.map((f: { hash: string }) => f.hash),
  );
  const reference = await frames(join(cases, id, "reference"), entry.reference);
  const answers = [];
  for (const arm of arms) {
    const run = join(root, "runs", `repair-${arm}-${id}`);
    const score = await json(run, "score.json");
    const final = score.valid
      ? await frames(
          join(run, "final"),
          score.frames.map((f: { hash: string }) => f.hash),
        )
      : [];
    answers.push({ ...score, arm, final });
  }
  tasks.push({ id, initial, target, before, reference, answers });
}
const template = await readFile(join(import.meta.dir, "gallery.html"), "utf8");
const data = JSON.stringify({ model, arms, tasks, images }).replaceAll("<", "\\u003c");
await writeFile(
  file,
  template.replace("/*DATA*/", () => data),
);
console.log(tasks.length, "tasks,", Object.keys(images).length, "unique screenshots");
