import assert from "node:assert/strict";
import { copyFile, cp, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { sha } from "../cases";
import { digest, json, read, views } from "./core";
import { brief, fingerprint, issue, lockedPlan, plan } from "./protocol";
import { grade } from "./grade";

const [action, base, ...args] = process.argv.slice(2);
const usage =
  "Usage: bun benchmark/repair/study.ts init STUDY [--model MODEL]\n" +
  "       bun benchmark/repair/study.ts prepare|collect STUDY pilot|repair|repeat ARM ID";
assert(base && (action === "init" || action === "prepare" || action === "collect"), usage);
const root = resolve(base);
const planPath = join(root, "plan.json");
const save = (path: string, value: unknown) =>
  writeFile(path, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
if (action === "init") {
  assert(args.length === 0 || (args.length === 2 && args[0] === "--model"), usage);
  const config = await plan(root, args[1]);
  await mkdir(join(root, "runs"), { recursive: true });
  await save(planPath, config);
  console.log("Locked", await digest(planPath));
  process.exit(0);
}
const [phase, label, id] = args;
assert(args.length === 3 && id, usage);
const config = await lockedPlan(root);
const arm = [config.baseline, ...config.candidates].find(candidate => candidate === label);
assert(arm, "Unknown arm for locked model");
assert(phase === "pilot" || phase === "repair" || phase === "repeat");
assert(
  phase === "pilot"
    ? arm === config.baseline && id === config.protocol.pilot
    : config.workloads[phase].ids.some(value => value === id),
);
const key = phase + "-" + arm + "-" + id;
const run = join(root, "runs", key);
const cases = join(root, "cases", "render1");
const source = join(cases, id);
const manifest = await json(cases, "manifest.json");
const entry = manifest.cases.find((c: { id: string }) => c.id === id);
const artifact = config.protocol.packages[arm];
const identity = {
  key,
  id,
  arm,
  phase,
  artifact,
  plan: await digest(planPath),
  input: sha(JSON.stringify({ entry, brief, renderer: config.protocol.renderer, issue })),
};
const packetFile = join(root, "locks", key + ".txt");
async function check(packet: string) {
  assert.equal(await read(join(packet, "REVIEW.md")), brief);
  assert.equal(await digest(join(packet, "render.cjs")), config.protocol.renderer);
  assert.equal(await digest(join(packet, "page.html")), entry.source);
  if (arm !== "plain") assert.equal(await fingerprint(join(packet, "skills")), artifact);
  for (const [i, view] of views.entries()) {
    assert.equal(await digest(join(packet, "reference", view.name + ".png")), entry.reference[i]);
    assert.equal(await digest(join(packet, "before", view.name + ".png")), entry.frames[i].hash);
  }
}
if (action === "prepare") {
  await mkdir(run);
  const packet = await mkdtemp(join(tmpdir(), "layout-"));
  await mkdir(join(root, "locks"), { recursive: true });
  await writeFile(packetFile, packet, { flag: "wx" });
  for (const name of ["reference", "before", "checks", "skills", "node_modules"])
    await mkdir(join(packet, name));
  for (const name of ["playwright-core", "pngjs"])
    await cp(join("node_modules", name), join(packet, "node_modules", name), {
      recursive: true,
      dereference: true,
    });
  await writeFile(join(packet, "REVIEW.md"), brief);
  await copyFile(join(import.meta.dir, "render.cjs"), join(packet, "render.cjs"));
  await copyFile(join(source, "page.html"), join(packet, "page.html"));
  await copyFile(join(source, "before", "theme.css"), join(packet, "theme.css"));
  for (const view of views)
    for (const folder of ["reference", "before"]) {
      const name = join(folder, view.name + ".png");
      await copyFile(join(source, name), join(packet, name));
    }
  if (arm !== "plain") await cp(join(root, "arms", arm), join(packet, "skills"), { recursive: true });
  await check(packet);
  await save(join(run, "request.json"), identity);
  console.log(key, packet);
} else {
  const packet = await read(packetFile);
  assert.deepEqual(await json(run, "request.json"), identity);
  await check(packet);
  const browser = await chromium.launch();
  try {
    assert.equal(browser.version(), manifest.browser);
    const score = await grade(browser, source, packet, join(run, "final"));
    const names = [
      "theme.css",
      "review.json",
      "current/layout.json",
      ...views.map(v => "current/" + v.name + ".png"),
      ...score.reports.flatMap(f => [join("checks", f), join("checks", f.slice(0, -5) + ".png")]),
    ];
    for (const name of names)
      if (await Bun.file(join(packet, name)).exists())
        await cp(join(packet, name), join(run, name), { force: false, errorOnExist: true });
    await mkdir(join(run, "checks"), { recursive: true });
    await save(join(run, "score.json"), score);
    console.log(key, score.exact, score.reports.length, score.skill, score.feedback);
  } finally {
    await browser.close();
  }
}
