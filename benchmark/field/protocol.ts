import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha, shuffled } from "../cases";
import { model, effort } from "../protocol";
import type { FieldCase } from "./types";

export const arms = ["vision", "plain", "v4", "focus"] as const;
export type Arm = (typeof arms)[number] | "v5";
export const assisted = (arm: Arm) => arm !== "plain" && arm !== "vision";
export const wrapper =
  "Complete the independent screenshot review in {path}. Follow REVIEW.md there. Work only in this packet and do not delegate. Finish with one sentence on the most important obstacle.";
export const common = `Review the screenshots in tasks.json in order before a UI ships. Find individual items shifted out of alignment with their peers in repeated rows or columns, even slightly. Some screens may be fine. Others may have several issues. Preserve intentional indentation, different hierarchy levels, RTL, optical differences between glyphs and other deliberate variation. No reference or DOM is available.

Inspect each original PNG with view_image. All coordinates and distances are in ORIGINAL PNG pixels, even if a preview is scaled. The origin is top left. For each issue give a point (x,y) on the visible item in its CURRENT location, a short label identifying that item and the EXACT translation to correct it. Use integer dx,dy with exactly one nonzero component. Positive dx moves right and positive dy moves down. Report each item once. Use an empty fixes array if no correction is warranted.

Write answers.json as a JSON array, one object per screenshot. Each object must have id (the task ID string), fixes (array of objects with numeric x, y, dx, dy and string label), evidence (a brief concrete observation, with measurements if available) and feedback (a short limitation you encountered or "none"). Supply nonempty text. Do not include private reasoning. Do not edit the inputs. Stay in this packet. No network, other directories, other agents, external skills or external image services. You may use shell or JS for JSON, arithmetic and writing answers.`;

export function brief(arm: Arm) {
  const visual = "Use visual inspection alone. Do not run image processing, crops or pixel analysis.";
  const tools =
    "Local crops and custom pixel analysis are allowed. A local copy of pngjs is available for Node if useful. Keep all work in this packet.";
  const skill =
    "Read perfectly-aligned/SKILL.md. For each task run node perfectly-aligned/scripts/measure.cjs ID.png --out out/ID with the actual task ID. Consult the JSON and inspect the annotations. Use other documented features as useful. Keep the default JSON and PNG for each task under out/ and use other prefixes for extra measurements.";
  const hint =
    "The candidate peer groups in tasks.json indicate where to check. A group can be perfectly aligned. The edge is the coordinate to compare on the given axis, with start meaning left or top and end meaning right or bottom.";
  return (
    [common, arm === "vision" ? visual : tools, assisted(arm) && skill, arm === "focus" && hint]
      .filter(Boolean)
      .join("\n\n") + "\n"
  );
}
export function taskList(cases: FieldCase[], arm: Arm) {
  return cases.map(({ id, width, height, groups }) => ({
    id,
    file: id + ".png",
    width,
    height,
    ...(arm === "focus" ? { groups: groups.map(({ label, axis, edge }) => ({ label, axis, edge })) } : {}),
  }));
}

export function packets(cases: FieldCase[]) {
  function split(name: "dev" | "holdout") {
    const views = cases.filter(c => c.split === name);
    const apps = [...new Set(views.map(c => c.app))].sort();
    assert.equal(apps.length, 3);
    const slots = Array.from({ length: 12 }, () => [] as string[]);
    for (const app of apps) {
      const pool = views.filter(c => c.app === app);
      const names = shuffled([...new Set(pool.map(c => c.view))], "field-blocks/" + app);
      assert.equal(names.length, 6);
      names.forEach((view, block) => {
        const ids = pool.filter(c => c.view === view).map(c => c.id);
        assert.equal(ids.length, 2);
        shuffled(ids, "field-slots/" + view).forEach((id, j) => slots[block * 2 + j]!.push(id));
      });
    }
    return slots.map((ids, i) => shuffled(ids, "field-packet/" + i));
  }
  const dev = split("dev");
  const holdout = split("holdout");
  const pilot = [
    shuffled(
      cases.filter(c => c.split === "pilot").map(c => c.id),
      "field-pilot",
    ),
  ];
  assert.equal(pilot[0]!.length, 3);
  assert.equal(cases.length, 75);
  assert.equal(new Set(cases.map(c => c.hash)).size, 75);
  // Three distinct blocks, with two clean pages, three singles, three doubles and one triple.
  return { pilot, dev, holdout, repeat: [holdout[2]!, holdout[4]!, holdout[8]!] };
}

export type Phase = keyof ReturnType<typeof packets>;
export const digest = async (path: string) => sha(await readFile(path));
export async function fingerprint(path: string) {
  const files = ["SKILL.md", "agents/openai.yaml", "scripts/measure.cjs"];
  return sha((await Promise.all(files.map(f => digest(join(path, "perfectly-aligned", f))))).join("/"));
}
export const models = { sol: model, luna: "gpt-6-luna" } as const;
export const config = {
  effort,
  history: "none",
  wrapper,
  common,
  notes:
    "Sessions are independent. Seeds are run ordinals, not sampling seeds. Two packets share a block of three application views at two scales. Repeat is secondary, pilot is excluded.",
  gate: "For each model compare a candidate to v4 separately. To promote by default require higher exact page and exact correction counts on both splits with no increase in clean false-alarm pages on either, for both models. Report extra suggestions, precision, location and signed errors, protocol compliance, repeat disagreement and uncertainty separately.",
};
