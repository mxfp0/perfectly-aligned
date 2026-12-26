import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha, shuffled } from "../cases";
import { canonical } from "../analysis";
import { variants, type Case } from "./types";

export const models = { luna: "gpt-6-luna", sol: "gpt-6.2-sol" } as const;
export type Model = keyof typeof models;
export const arms = ["plain", "v4", "candidate"] as const;
export type Arm = (typeof arms)[number];
export const issue =
  "Complete the independent grouping review in {path}. Follow REVIEW.md there. Work only in this packet and do not delegate. Finish with one sentence on the most important obstacle.";
const common = `# Grouping review

Review the screens in items.json in the listed order before a UI ships. Each has a task, a detail called target and two possible owners called neighbors. Inspect every original ID.png with view_image. Decide which neighbor the detail actually describes and whether a reader can easily tell at a glance. No reference or source page is available.

Write answers.json at the packet root as a JSON array, one object per screenshot. Include these fields in each object.
- id is the string from items.json.
- owner is the number 1 for the first neighbor in the list or 2 for the second.
- cue is true if a visible shared surface, connecting line, bracket or intervening divider specifically groups the detail with its owner apart from the other neighbor. Otherwise use false. Do not count text styling, whitespace or an enclosure shared by all three as that structural cue.
- action is "keep" if the relationship is clear enough or "strengthen" if you would clarify it.
- evidence is a short concrete observation about the layout and, for strengthen, the smallest change you suggest. Use nonempty text. No private reasoning.

Local crops, custom pixel analysis and the provided pngjs module are allowed. Use only this packet. No network, other directories, other agents, external skills or external image services. Do not edit inputs. Use out/ for scratch files.
`;
const useSkill = `
Read perfectly-aligned/SKILL.md. For each screenshot run node perfectly-aligned/scripts/measure.cjs ID.png --mode groups --out out/ID with the actual ID. Consult the JSON and inspect the annotations. Use other documented features as useful. Keep those PNG and JSON files intact. Use different prefixes for additional measurements.
`;
export const brief = (arm: Arm) => common + (arm === "plain" ? "" : useSkill);
export const digest = async (path: string) => sha(await readFile(path));
export async function fingerprint(path: string) {
  const files = ["SKILL.md", "agents/openai.yaml", "scripts/measure.cjs"];
  return sha((await Promise.all(files.map(name => digest(join(path, "perfectly-aligned", name))))).join("/"));
}
const order: Model[] = ["luna", "sol"];
export const enrollment = Array.from({ length: 8 }, (_, i) =>
  order.flatMap((_, j) =>
    arms.map((_, k) => ({
      model: order[(i + j) % 2]!,
      arm: arms[(i + j + k) % 3]!,
      packet: i + 1,
    })),
  ),
)
  .flat()
  .map((entry, i) => ({ ...entry, label: "ga" + String(i + 1).padStart(3, "0") }));

export function packet(cases: Case[], n: number) {
  const block = cases.filter(c => c.packet === n);
  assert.equal(new Set(block.map(c => c.family)).size, 6);
  assert.equal(new Set(block.map(c => c.variant)).size, 6);
  assert.equal(block.length, 6);
  return shuffled(block, "coherence/" + n);
}
export function tasks(items: Case[]) {
  return items.map(({ id, target, neighbors, task }) => ({ id, task, target, neighbors }));
}
export const inputHash = (item: Case) => sha(canonical({ item: tasks([item])[0], png: item.hash, common }));

export async function study(root: string) {
  const manifest = join(root, "corpus", "manifest.json");
  const cases: Case[] = (await Bun.file(manifest).json()).cases;
  const blocks = Array.from({ length: 8 }, (_, i) => packet(cases, i + 1).map(c => c.id));
  assert.equal(cases.length, 48);
  assert.equal(new Set(blocks.flat()).size, 48);
  assert.equal(new Set(cases.map(c => c.hash)).size, 48);
  const protocol = {
    issue,
    common,
    useSkill,
    effort: "low",
    history: "none",
    blocks,
    manifest: await digest(manifest),
    variants,
    packages: {
      plain: null,
      v4: await fingerprint(join(root, "arms", "v4")),
      candidate: await fingerprint(join(root, "arms", "candidate")),
    },
    primary: "Owner and structural cue both correct. Missing, invalid and duplicate answers fail.",
    secondary: "Correct owner and intended action on 32 keyed examples. No action key on even and competing.",
    scorer: await digest(join(import.meta.dir, "score.ts")),
    seedMeaning: "Independent session ordinal, not a sampling seed",
  };
  const plan = (model: Model) => ({
    baseline: "v4",
    candidates: ["plain", "candidate"],
    protocol: { ...protocol, model: models[model] },
    workloads: { coherence: { ids: blocks.flat(), seeds: [1], metrics: { accuracy: "%" } } },
  });
  return { cases, plans: { sol: plan("sol"), luna: plan("luna") } };
}

export async function locked(root: string) {
  const data = await study(root);
  for (const [key, plan] of Object.entries(data.plans))
    assert.deepEqual(await Bun.file(join(root, key + "-plan.json")).json(), plan, "Study inputs changed");
  assert.deepEqual(await Bun.file(join(root, "enrollment.json")).json(), enrollment);
  return data;
}
