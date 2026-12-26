import assert from "node:assert/strict";
import { pages } from "./pages";
import { sha } from "../cases";
import { digest, json } from "./core";
import { join } from "node:path";

const defaultModel = "gpt-6.2-sol";
const luna = "gpt-6-luna";
const profiles = { [defaultModel]: ["v0", "v4"], [luna]: ["v4", "v5"] } as const;
export type Arm = "plain" | (typeof profiles)[keyof typeof profiles][number];
export const issue =
  "Complete the independent CSS review in PATH. Follow REVIEW.md there. Work only in this packet and do not delegate. Finish with one sentence on the most important obstacle.";
export const brief = `# Match the reference

A developer needs this page to match the supplied reference screenshots at desktop and phone sizes. Find and fix spacing or alignment differences. Preserve intentional differences and leave correct layouts alone. You have the current implementation and reference images. There is no list of issues.

1. Inspect the reference and the current screenshots with view_image. The matching filenames in reference/ and before/ use the same capture settings. Wide is 1140 CSS pixels at 1x. Phone is 390 CSS pixels at 2x.
2. You may read page.html and render.cjs. Only change length values in theme.css. Keep all existing custom properties in one :root rule and use decimal px values between 0 and 256. Do not edit the page, renderer, reference, initial images, dependencies or skills.
3. You may use local scripts, arithmetic, pixel comparisons, and the provided pngjs and playwright-core modules. Local skills, if available, are in skills/. If using one, read its SKILL.md and save its CLI output in checks/ with --out checks/NAME. Use only this packet. No network, other directories, other agents or external services. Write any scratch work in checks/.
4. Run node render.cjs in this directory to check the final CSS, even when no changes are needed. It writes current/wide.png, current/phone.png and current/layout.json. Verify both final screens against the references. Box coordinates are in CSS pixels.
5. Write review.json with the following fields. Keep each text field brief. Include observations only.
   - skill: "used" if you ran a packaged skill, "skipped" if available but not used, or "unavailable" if none was provided
   - evidence: how you verified the result, including any remaining mismatch
   - feedback: the main difficulty, tool limitation or useful feature, or the empty string
`;

export const tasks = pages.slice(1);
export const repeats = [pages[1], pages[4]] as const;
export async function fingerprint(path: string) {
  const files = ["SKILL.md", "agents/openai.yaml", "scripts/measure.cjs"];
  const hashes = await Promise.all(files.map(name => digest(join(path, "perfectly-aligned", name))));
  return sha(hashes.join("/"));
}

export async function plan(dir: string, model: unknown = defaultModel) {
  assert(model === defaultModel || model === luna, "Unknown CSS repair model");
  const baseline = "plain" as const;
  const candidates = profiles[model];
  const packages: Partial<Record<Arm, string | null>> = { [baseline]: null };
  for (const arm of candidates) packages[arm] = await fingerprint(join(dir, "arms", arm));
  const protocol = {
    name: "CSS reference repair",
    model,
    effort: "low",
    history: "none",
    issue,
    brief,
    manifest: await digest(join(dir, "cases", "render1", "manifest.json")),
    renderer: await digest(join(import.meta.dir, "render.cjs")),
    scorer: sha(
      (await Promise.all(["core.ts", "grade.ts"].map(f => digest(join(import.meta.dir, f))))).join("/"),
    ),
    packages,
    pilot: pages[0],
    primary: "Exact final pixels on three viewports and no changes to any original length on clean screens.",
    seedMeaning: "Independent session ordinal, not a model sampling seed",
  };
  const workload = (ids: readonly string[], ordinal: number) => ({
    ids,
    seeds: [ordinal],
    metrics: { accuracy: "%" },
  });
  return {
    baseline,
    candidates,
    protocol,
    workloads: { repair: workload(tasks, 1), repeat: workload(repeats, 2) },
  };
}

export async function lockedPlan(dir: string) {
  const locked = await json(dir, "plan.json");
  const config = await plan(dir, locked?.protocol?.model ?? null);
  assert.deepEqual(config, locked, "Inputs or plan changed");
  return config;
}
