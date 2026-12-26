import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { sha, horizontal, restored, shuffled, type Case } from "./cases";
import { suites } from "./suites";

const args = process.argv.slice(2);
const suite = args.includes("--layered") ? "S3" : args.includes("--dense") ? "S2" : "S1";
const dense = suite !== "S1";
const { scene, developmentFamilies, totalFamilies, variants, folder } = suites[suite];
const dir = args.find(a => !a.startsWith("--")) ?? join("dist", folder);
const screens = join(dir, "screens");
await mkdir(screens, { recursive: true });

function rectangles() {
  const boxes = (selector: string) =>
    Array.from(document.querySelectorAll(selector), el => {
      const { left, top, right, bottom } = el.getBoundingClientRect();
      const px = (n: number) => n * window.devicePixelRatio;
      return { left: px(left), top: px(top), right: px(right), bottom: px(bottom) };
    });
  return { targets: boxes("[data-item]"), anchors: boxes("[data-ref]") };
}

async function generate(page: Page, f: number, rank: number, v: number, scale: number): Promise<Case> {
  const { family, intent, edge, reference, pitch, width, height, html } = scene(f, v);
  const id = sha(`perfectly-aligned/${suite.toLowerCase()}/${family}/${v}`).slice(0, 8);
  const random = (kind: string, n: number) => parseInt(sha(kind + id).slice(0, 8), 16) % n;
  await page.setViewportSize({ width, height });
  await page.setContent(html);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const clean = await page.evaluate(rectangles);
  const count = clean.targets.length;
  assert(count >= 4);
  assert.equal(clean.anchors.length, reference ? count : 0);
  const zero = { item: 0, dx: 0, dy: 0 };
  assert(restored({ edge, reference, pitch, solution: zero }, clean.targets, clean.anchors), family);
  const item = rank % 3 === 0 ? 0 : 1 + random("element", count);
  const delta = rank % 3 === 1 ? 1 + random("small", 3) : 4 + random("medium", 6);
  const shift = item ? delta * (random("direction", 2) ? 1 : -1) : 0;
  const [x, y] = horizontal(edge) ? [shift, 0] : [0, shift];
  const solution = { item, dx: -x * scale, dy: -y * scale };
  if (item)
    await page
      .locator("[data-item]")
      .nth(item - 1)
      .evaluate((target, transform) => {
        (target as HTMLElement).style.transform = transform;
      }, `translate(${x}px,${y}px)`);
  const { targets, anchors } = await page.evaluate(rectangles);
  assert.deepEqual(anchors, clean.anchors);
  if (suite === "S3") {
    assert(edge !== "cx" && edge !== "cy" && edge === reference);
    for (const [i, t] of targets.entries()) {
      const a = anchors[i]!;
      const inset: number = (t[edge] - a[edge]) * (edge === "left" || edge === "top" ? 1 : -1);
      assert(inset >= 0, family);
      assert(
        Math.min(a.right, t.right) > Math.max(a.left, t.left) &&
          Math.min(a.bottom, t.bottom) > Math.max(a.top, t.top),
        family,
      );
    }
  }
  targets.forEach((box, i) => {
    const original = clean.targets[i]!;
    for (const key of ["left", "top", "right", "bottom"] as const) {
      const offset = horizontal(key) ? x : y;
      assert.equal(box[key], original[key] + (i === item - 1 ? scale * offset : 0));
    }
  });
  for (const b of [...targets, ...anchors]) {
    assert(b.left >= 0 && b.top >= 0 && b.right <= width * scale && b.bottom <= height * scale, family);
  }
  assert(restored({ edge, reference, pitch, solution }, targets, anchors));
  assert.equal(restored({ edge, reference, pitch, solution: zero }, targets, anchors), !item);
  const bytes = await page.screenshot({ path: join(screens, id + ".png"), type: "png" });
  assert.equal(bytes.readUInt32BE(16), width * scale);
  assert.equal(bytes.readUInt32BE(20), height * scale);
  return {
    id,
    split: f < developmentFamilies ? "dev" : "holdout",
    family,
    variant: v,
    intent,
    edge,
    reference,
    pitch,
    scale,
    width: width * scale,
    height: height * scale,
    targets,
    anchors,
    solution,
    png: sha(bytes),
  };
}

const browser = await chromium.launch();
try {
  const cases: Case[] = [];
  await Promise.all(
    [1, 2].map(async scale => {
      const page = await browser.newPage({ deviceScaleFactor: scale });
      for (let f = 0; f < totalFamilies; f++) {
        const order = shuffled(
          Array.from({ length: variants }, (_, v) => v),
          "layout-" + suite.toLowerCase() + "-" + f,
        );
        for (const [rank, v] of order.entries()) {
          const high = (rank + Math.floor(rank / 3) + f) % 3 === 0;
          if (scale !== (high !== dense ? 2 : 1)) continue;
          cases.push(await generate(page, f, rank, v, scale));
        }
      }
    }),
  );
  assert.equal(cases.length, totalFamilies * variants);
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  assert.equal(new Set(cases.map(c => c.png)).size, cases.length, "duplicate screenshots");
  cases.sort((a, b) => a.id.localeCompare(b.id));
  const manifest =
    JSON.stringify({ suite: dense ? suite : undefined, browser: browser.version(), cases }, null, 2) + "\n";
  await writeFile(join(dir, "manifest.json"), manifest);
  console.log(`${cases.length} verified screenshots, ${totalFamilies} families. Manifest ${sha(manifest)}`);
} finally {
  await browser.close();
}
