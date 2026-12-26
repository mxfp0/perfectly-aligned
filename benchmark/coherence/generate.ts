import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { join } from "node:path";
import { sha } from "../cases";
import { variants, type Variant, type Case } from "./types";
import { summaries } from "./summaries";
import { navigation } from "./navigation";

const [dir] = process.argv.slice(2);
if (!dir) throw Error("bun benchmark/coherence/generate.ts NEW_DIR");
await mkdir(dir);
const scenes = [...summaries, ...navigation];
const cases: Case[] = [];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 720 }, deviceScaleFactor: 1 });
  await page.route("**/*", route => route.abort());
  for (const [i, scene] of scenes.entries()) {
    const { html, id: family, owner, axis, ...meta } = scene;
    const positions = new Map<string, Case["bounds"]>();
    for (const [j, key] of Object.keys(variants).entries()) {
      const variant = key as Variant;
      const { inside, outside, cue } = variants[variant];
      const id = sha("relations-1/" + family + "/" + variant).slice(0, 8);
      const shift = (owner === 0 ? 1 : -1) * (inside - 24);
      const slide = (owner === 0 ? 1 : -1) * (inside + outside - 48);
      const other = owner === 0 ? "last" : "first";
      await page.setContent(html(cue));
      await page.addStyleTag({
        content: `#detail{transform:translate${axis.toUpperCase()}(${shift}px)}
         #${other}{transform:translate${axis.toUpperCase()}(${slide}px)}`,
      });
      const { bounds, labels, size } = await page.evaluate(async () => {
        await document.fonts.ready;
        const nodes = ["first", "detail", "last"].map(id => document.getElementById(id)!);
        return {
          bounds: nodes.map(el => {
            const { left, top, right, bottom } = el.getBoundingClientRect();
            return { left, top, right, bottom };
          }),
          labels: nodes.map(el => el.textContent!.replace(/\s+/g, " ").trim()),
          size: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        };
      });
      assert.deepEqual(size, [1000, 720]);
      for (const [k, text] of [meta.neighbors[0], meta.target, meta.neighbors[1]].entries())
        assert(labels[k]!.includes(text), family + " " + text);
      const [start, end, near, far] =
        axis === "x"
          ? (["left", "right", "top", "bottom"] as const)
          : (["top", "bottom", "left", "right"] as const);
      const [a, b, c] = bounds;
      assert(a && b && c);
      assert(Math.max(...bounds.map(r => r[near])) < Math.min(...bounds.map(r => r[far])));
      assert(bounds.every(r => r.left >= 0 && r.top >= 0 && r.right <= 1000 && r.bottom <= 720));
      const gaps = [b[start] - a[end], c[start] - b[end]];
      assert.deepEqual(gaps, owner === 0 ? [inside, outside] : [outside, inside], family + " " + key);
      if (cue) assert.deepEqual(bounds, positions.get(gaps.join()));
      positions.set(gaps.join(), bounds);
      const png = await page.screenshot({ path: join(dir, id + ".png") });
      // No packet repeats a layout. Every packet mixes all six spacing conditions.
      cases.push({
        id,
        family,
        owner,
        axis,
        ...meta,
        variant,
        packet: 1 + ((i + j) % scenes.length),
        bounds,
        hash: sha(png),
      });
    }
  }
  assert.equal(new Set(cases.map(c => c.id)).size, 48);
  assert.equal(new Set(cases.map(c => c.hash)).size, 48);
  const data = JSON.stringify({ browser: browser.version(), cases }, null, 2) + "\n";
  await writeFile(join(dir, "manifest.json"), data, { flag: "wx" });
  console.log(cases.length, "unique screenshots", sha(data));
} finally {
  await browser.close();
}
