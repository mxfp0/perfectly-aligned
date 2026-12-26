import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { sha } from "../cases";
import { pages, styles, html, stylesheet } from "./pages";
import { allViews, render, compare, digest } from "./core";

const dir = process.argv[2];
if (!dir) throw Error("Usage: bun benchmark/repair/generate.ts NEW_DIR");
await mkdir(dir);
const browser = await chromium.launch();
const cases = [];
try {
  for (const id of pages) {
    const { initial, target } = styles(id);
    const source = html(id);
    const folder = join(dir, id);
    await mkdir(folder);
    await writeFile(join(folder, "page.html"), source);
    for (const [name, vals] of [
      ["before", initial],
      ["reference", target],
    ] as const) {
      await render(browser, source, stylesheet(vals), join(folder, name), allViews);
      await writeFile(join(folder, name, "theme.css"), stylesheet(vals));
    }
    const frames = await compare(join(folder, "reference"), join(folder, "before"));
    const changes = Object.keys(target).filter(key => target[key] !== initial[key]);
    assert.equal(
      frames.some(f => f.pixels > 0),
      changes.length > 0,
    );
    const reference = await Promise.all(allViews.map(v => digest(join(folder, "reference", v.name + ".png"))));
    cases.push({ id, source: sha(source), initial, target, reference, frames });
    console.log(
      id,
      changes.length,
      frames.map(f => f.pixels),
    );
  }
  await writeFile(
    join(dir, "manifest.json"),
    JSON.stringify({ browser: browser.version(), allViews, cases }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
