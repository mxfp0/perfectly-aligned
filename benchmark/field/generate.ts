import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { sha, shuffled } from "../cases";
import { capture } from "./inject";
import { confirmation, development, pilots } from "./sources";
import type { FieldCase, Scenario } from "./types";

type Job = {
  app: string;
  split: FieldCase["split"];
  scene: Scenario;
  index: number;
  scale: number;
  shifts: number[];
};
function schedule(split: Job["split"], source: Record<string, Scenario[]>): Job[] {
  return Object.entries(source).flatMap(([app, scenes]) => {
    const seed = "field-r1/" + app;
    const counts = shuffled(
      [
        [0, 1],
        [0, 2],
        [0, 3],
        [1, 1],
        [1, 2],
        [2, 2],
      ],
      seed,
    );
    const triple = counts.findIndex(pair => pair.includes(3));
    if (scenes[triple]!.groups.length < 3) {
      const other = scenes.findIndex(s => s.groups.length >= 3);
      [counts[triple], counts[other]] = [counts[other]!, counts[triple]!];
    }
    const bands = shuffled(
      Array.from({ length: 15 }, (_, i) => i),
      seed + "/bands",
    );
    const sizes = [2, 4, 6, 3, 5, 7, 2, 4, 8, 3, 5, 6, 2, 4, 8];
    const signed = shuffled(
      bands.map((b, i) => (i % 2 ? -1 : 1) * sizes[b]!),
      seed + "/order",
    );
    return scenes.flatMap((scene, index) =>
      shuffled([1, 2], seed + "/" + index).map((scale, k) => ({
        app,
        split,
        scene,
        index,
        scale,
        shifts: signed.splice(0, counts[index]![k]!),
      })),
    );
  });
}

const jobs: Job[] = [
  ...pilots.map((scene, index) => ({
    app: "pilot",
    split: "pilot" as const,
    scene,
    index,
    scale: 1,
    shifts: index ? [4, -6] : [-5],
  })),
  ...schedule("dev", development),
  ...schedule("holdout", confirmation),
];
const destination = resolve(process.argv[2] ?? "dist/field-corpus");
const selected = process.argv.slice(3);
await Promise.all(["clean", "screens"].map(d => mkdir(join(destination, d), { recursive: true })));
const browser = await chromium.launch({ args: ["--disable-partial-raster"] });
const records: FieldCase[] = [];
let failures = 0;
async function save(c: FieldCase, clean: Buffer, screen: Buffer) {
  records.push(c);
  await Promise.all([
    writeFile(join(destination, "clean", c.id + ".png"), clean),
    writeFile(join(destination, "screens", c.id + ".png"), screen),
  ]);
}
const hero = await readFile("example/zero-hops.png");
const { width, height } = await sharp(hero).metadata();
await save(
  {
    id: sha("field/hero").slice(0, 8),
    app: "hero",
    view: "Original Snapcompact screenshot",
    split: "pilot",
    width,
    height,
    scale: 1,
    groups: [
      { label: "Header navigation links", axis: "y", edge: "center", peers: 3 },
      { label: "Hero copy and primary action", axis: "x", edge: "start", peers: 4 },
    ],
    moves: [],
    cleanHash: sha(hero),
    hash: sha(hero),
  },
  hero,
  hero,
);
const todo = jobs.filter(
  j => !selected.length || selected.includes(j.app) || selected.includes(j.app + "-" + j.index),
);
async function work() {
  while (todo.length) {
    const { app, index, scene, split, scale, shifts } = todo.shift()!;
    const id = sha(`field-views-v1/${app}/${index}/${scale}`).slice(0, 8);
    const page = await browser.newPage({
      viewport: { width: scene.width, height: scene.height },
      deviceScaleFactor: scale,
      locale: "en-US",
      timezoneId: "UTC",
      colorScheme: index % 2 ? "dark" : "light",
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(7500);
    try {
      const { clean, screen, groups, moves } = await capture(page, scene, scale, id, shifts);
      await save(
        {
          id,
          app,
          view: scene.name,
          split,
          width: scene.width * scale,
          height: scene.height * scale,
          scale,
          groups,
          moves,
          cleanHash: sha(clean),
          hash: sha(screen),
        },
        clean,
        screen,
      );
      console.log("OK", app, index, scale, id, moves.map(m => m.changed).join(","));
    } catch (error) {
      failures++;
      console.error("FAIL", app, index, scale, id, String(error));
    } finally {
      await page.close();
    }
  }
}
try {
  await Promise.all([work(), work(), work()]);
} finally {
  await browser.close();
}
records.sort((a, b) => a.id.localeCompare(b.id));
await writeFile(
  join(destination, selected.length || failures ? "partial.json" : "manifest.json"),
  JSON.stringify(records, null, 2) + "\n",
);
if (failures) throw Error(`${failures} capture checks failed`);
console.log(
  `${records.length} verified screenshots, ${records.flatMap(r => r.moves).length} edits. Chromium ${browser.version()}`,
);
