import assert from "node:assert/strict";
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { canonical, asCsv } from "../analysis";
import { sha, shuffled } from "../cases";
import { brief, digest, fingerprint, models, type Model } from "./protocol";
import type { Case } from "./types";
import type { Box, Region } from "../../src/geometry";

export type Panel = Omit<Case, "packet" | "variant"> & { focus: Box; scale: 1 | 2 };
const arms = ["grouping", "focus"] as const;
const order: Model[] = ["luna", "sol"];
const prompt =
  brief("plain") +
  `
Read perfectly-aligned/SKILL.md. On each original screenshot use the packaged script to investigate the relationship between the detail and both labels. Inspect the result. Keep the most informative unmodified PNG and JSON report pair for each original at out/ID.png and out/ID.json by using --out out/ID with the actual ID. Use different prefixes for scratch work. Where possible, support the answer with measured gaps in original pixels. Report missing evidence honestly.
`;
const issue =
  "Complete the independent panel review in {path}. Follow REVIEW.md there. Work only in this packet and do not delegate. Finish with one sentence on the most important obstacle.";
const enrollment = Array.from({ length: 4 }, (_, i) =>
  order.flatMap((_, j) =>
    arms.map((_, k) => ({
      model: order[(i + j) % 2]!,
      arm: arms[(Math.floor(i / 2) + j + k) % 2]!,
      packet: i + 1,
    })),
  ),
)
  .flat()
  .map((entry, i) => ({ ...entry, label: "pa" + String(i + 1).padStart(2, "0") }));
const enclosed = ["calendar", "report"];
const save = (path: string, data: unknown) =>
  writeFile(path, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
const read = (path: string) => readFile(path, "utf8");
const json = (...parts: string[]) => Bun.file(join(...parts)).json();
const task = ({ id, task, neighbors, target }: Panel) => ({ id, task, neighbors, target });
const packages = { grouping: "../arms/candidate", focus: "package" };

export function units(item: Pick<Panel, "bounds">, regions: Region[]) {
  // Do not credit one merged panel, a rule, or several unrelated fragments as three items.
  return item.bounds.map(b => {
    const candidates = regions.filter(
      r =>
        r.left >= b.left - 2 &&
        r.top >= b.top - 2 &&
        r.right <= b.right + 2 &&
        r.bottom <= b.bottom + 2 &&
        r.right - r.left > 2 &&
        r.bottom - r.top > 2,
    );
    return candidates.length === 1 ? candidates[0]!.id : null;
  });
}
export function judge(item: Pick<Panel, "id" | "owner" | "family">, data: unknown) {
  const found = Array.isArray(data) ? data.filter(v => v?.id === item.id) : [];
  const v = found[0];
  const valid =
    found.length === 1 &&
    [1, 2].includes(v.owner) &&
    typeof v.cue === "boolean" &&
    ["keep", "strengthen"].includes(v.action) &&
    typeof v.evidence === "string" &&
    !!v.evidence.trim();
  const correctOwner = valid && v.owner === item.owner + 1;
  const correctCue = valid && v.cue === enclosed.includes(item.family);
  return {
    valid,
    correctOwner,
    correctCue,
    both: correctOwner && correctCue,
    action: valid ? (v.action as string) : "",
    evidence: valid ? (v.evidence as string) : "",
  };
}

async function main() {
  const [action, base, arg, feedback] = process.argv.slice(2);
  assert(
    base && (action === "init" || action === "prepare" || action === "collect" || action === "report"),
    "bun benchmark/coherence/panels.ts init|prepare|collect|report ROOT [LABEL|OUTPUT] [FEEDBACK]",
  );
  const root = resolve(base);
  const corpus = join(root, "corpus");
  const cases: Panel[] = (await json(corpus, "manifest.json")).cases;
  const families = [...new Set(cases.map(c => c.family))];
  assert.equal(families.length, 5);
  assert.equal(new Set(cases.map(c => c.hash)).size, 20);
  const blocks = Array.from({ length: 4 }, (_, i) =>
    shuffled(
      families.map((family, j) => {
        const n = (i + j) % 4;
        return cases.find(c => c.family === family && c.scale === 1 + Math.floor(n / 2) && c.owner === n % 2)!;
      }),
      "panels/" + i,
    ),
  );
  assert.equal(new Set(blocks.flat().map(c => c.id)).size, 20);
  const protocol = {
    issue,
    prompt,
    effort: "low",
    history: "none",
    enclosed,
    blocks: blocks.map(b => b.map(c => c.id)),
    manifest: await digest(join(corpus, "manifest.json")),
    code: await digest(import.meta.path),
    packages: {
      grouping: await fingerprint(join(root, packages.grouping)),
      focus: await fingerprint(join(root, packages.focus)),
    },
    primary: "Intended owner and structural cue both correct. Missing, invalid and duplicate answers fail.",
    diagnostic:
      "One distinct detected region per unit within two image pixels of its box on the submitted report. No action key.",
  };
  const plans = order.map(model => ({
    model,
    plan: {
      baseline: "grouping",
      candidates: ["focus"],
      protocol: { ...protocol, model: models[model] },
      workloads: { panels: { ids: protocol.blocks.flat(), seeds: [1], metrics: { accuracy: "%" } } },
    },
  }));
  if (action === "init") {
    for (const name of ["runs", "locks"]) await mkdir(join(root, name));
    await save(join(root, "enrollment.json"), enrollment);
    for (const { model, plan } of plans) {
      await save(join(root, model + "-plan.json"), plan);
      console.log(model, sha(canonical(plan)));
    }
    return;
  }
  for (const { model, plan } of plans) assert.deepEqual(await json(root, model + "-plan.json"), plan);
  assert.deepEqual(await json(root, "enrollment.json"), enrollment);
  const request = (entry: (typeof enrollment)[number]) => ({
    ...entry,
    plan: sha(canonical(plans.find(p => p.model === entry.model)!.plan)),
    ids: protocol.blocks[entry.packet - 1]!,
  });
  if (action === "report") {
    assert(arg);
    assert.deepEqual(
      (await readdir(join(root, "runs"))).sort(),
      enrollment.map(e => e.label),
    );
    for (const c of cases) assert.equal(await digest(join(corpus, c.id + ".png")), c.hash);
    const rows = [];
    for (const entry of enrollment) {
      const run = join(root, "runs", entry.label);
      const req = request(entry);
      assert.deepEqual(await json(run, "request.json"), req);
      const answers = await json(run, "answers.json").catch(() => null);
      for (const c of blocks[entry.packet - 1]!) {
        const file = join(run, "out", c.id);
        const result = await json(file + ".json").catch(() => null);
        const saved = !!result && (await Bun.file(file + ".png").exists());
        const ids = saved && Array.isArray(result.regions) ? units(c, result.regions) : [];
        const covered = new Set(ids).size === 3 && !ids.includes(null);
        rows.push({
          ...entry,
          id: c.id,
          family: c.family,
          scale: c.scale,
          ...judge(c, answers),
          saved,
          localized: !!result?.focus,
          covered,
          input: sha(canonical({ item: task(c), png: c.hash, prompt })),
          plan: req.plan,
        });
      }
    }
    assert.equal(rows.length, 80);
    await mkdir(arg);
    await writeFile(join(arg, "reviews.csv"), asCsv(rows));
    for (const model of order) {
      const records = rows.filter(r => r.model === model);
      await writeFile(
        join(arg, model + ".jsonl"),
        records
          .map(r =>
            JSON.stringify({
              arm: r.arm,
              workload: "panels",
              id: r.id,
              seed: 1,
              plan_sha256: r.plan,
              input_hash: r.input,
              status: "ok",
              metrics: { accuracy: r.both },
            }),
          )
          .join("\n") + "\n",
      );
      for (const arm of arms) {
        const selected = records.filter(r => r.arm === arm);
        console.log(
          model,
          arm,
          ...(["valid", "correctOwner", "correctCue", "both", "saved", "localized", "covered"] as const).map(
            key => key + "=" + selected.filter(r => r[key]).length,
          ),
        );
      }
    }
    return;
  }
  const entry = enrollment.find(e => e.label === arg);
  assert(entry);
  const items = blocks[entry.packet - 1]!;
  const run = join(root, "runs", entry.label),
    lock = join(root, "locks", entry.label + ".txt");
  const dir = action === "prepare" ? await mkdtemp(join(tmpdir(), "panel-")) : await read(lock);
  if (action === "prepare") {
    await mkdir(run);
    await writeFile(lock, dir, { flag: "wx" });
    await mkdir(join(dir, "out"));
    await cp(join(root, packages[entry.arm]), dir, { recursive: true });
    await cp("node_modules/pngjs", join(dir, "node_modules/pngjs"), { recursive: true, dereference: true });
    await writeFile(join(dir, "REVIEW.md"), prompt);
    await save(join(dir, "items.json"), items.map(task));
    for (const { id } of items) await copyFile(join(corpus, id + ".png"), join(dir, id + ".png"));
  }
  assert.equal(await read(join(dir, "REVIEW.md")), prompt);
  assert.deepEqual(await json(dir, "items.json"), items.map(task));
  assert.equal(await fingerprint(dir), protocol.packages[entry.arm]);
  for (const c of items) assert.equal(await digest(join(dir, c.id + ".png")), c.hash);
  if (action === "prepare") {
    await save(join(run, "request.json"), request(entry));
    console.log(entry.label, dir);
  } else {
    assert.deepEqual(await json(run, "request.json"), request(entry));
    for (const name of [
      "answers.json",
      "out/answers.json",
      ...items.flatMap(c => ["out/" + c.id + ".json", "out/" + c.id + ".png"]),
    ])
      if (await Bun.file(join(dir, name)).exists())
        await cp(join(dir, name), join(run, name), { force: false, errorOnExist: true });
    await writeFile(join(run, "feedback.txt"), (feedback ?? "").trim() + "\n", { flag: "wx" });
    const answers = await json(run, "answers.json").catch(() => null);
    console.log(entry.label, items.filter(c => judge(c, answers).valid).length, "valid");
  }
}
if (import.meta.main) await main();
