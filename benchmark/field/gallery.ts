import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { models, arms, packets } from "./protocol";
import type { FieldCase, Answer } from "./types";
import { fullBox } from "./analysis";
import { grade, type PageScore } from "./score";

const [dir, out, stage = "final"] = process.argv.slice(2);
if (!dir || !out || !["candidate", "final"].includes(stage))
  throw Error("bun benchmark/field/gallery.ts BASE OUT [candidate|final]");
const read = (...path: string[]) => Bun.file(join(dir, ...path)).json();
const cases: FieldCase[] = await read("corpus", "manifest.json");
const schedule = packets(cases);
const splits = stage === "final" ? (["holdout", "dev"] as const) : (["dev"] as const);
const { summaries } = await read("results", stage, "summary.json");
const images = join(out, "images");
await mkdir(images, { recursive: true });
const pages = [];
for (const split of splits) {
  for (const [i, ids] of schedule[split].entries()) {
    for (const id of ids) {
      const t = cases.find(t => t.id === id)!;
      const reviews: Record<string, unknown> = {};
      const folder = (model: string, arm: string) => join("runs", `${model}-${split}-${arm}-${i + 1}`);
      for (const model of Object.keys(models))
        for (const arm of [...arms, "v5"]) {
          const run = folder(model, arm);
          const scores: PageScore[] = await read(run, "scores.json");
          const score = scores.find(s => s.id === id)!;
          const answers: Answer[] = score.valid ? await read(run, "answers.json") : [];
          const answer = answers.find(a => a.id === id);
          const alt = grade([fullBox(t)], answer ? [answer] : [])[0]!;
          reviews[model + "-" + arm] = { ...score, ...answer, fullExact: alt.exact, fullFixes: alt.correct };
        }
      const filename = id + ".png";
      const save = (source: string, name: string) =>
        copyFile(join(dir, source, filename), join(images, id + "-" + name + ".png"));
      await save("corpus/screens", "screen");
      await save("corpus/clean", "clean");
      const guidesOut = join(folder("sol", "v4"), "out");
      if (await Bun.file(join(dir, guidesOut, filename)).exists()) await save(guidesOut, "guides");
      const v5Report = await read(folder("sol", "v5"), "out", id + ".json").catch(() => null);
      pages.push({ ...t, checks: Array.isArray(v5Report?.peerChecks) ? v5Report.peerChecks : [], reviews });
    }
  }
}
assert.equal(pages.length, splits.length * 36);
const template = await readFile(join(import.meta.dir, "gallery.html"), "utf8");
const json = JSON.stringify({ pages, summaries, models, splits }).replaceAll("<", "\\u003c");
await writeFile(
  join(out, "index.html"),
  template.replace("/*DATA*/", () => json),
);
console.log(pages.length, "screens, each with", Object.keys(pages[0]!.reviews).length, "reviews");
