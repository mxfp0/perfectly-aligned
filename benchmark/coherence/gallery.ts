import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sha } from "../cases";
import { variants, type Case } from "./types";

const [corpus, output] = process.argv.slice(2);
assert(corpus && output, "bun benchmark/coherence/gallery.ts CORPUS NEW_FILE.html");
const { cases }: { cases: Case[] } = await Bun.file(join(corpus, "manifest.json")).json();
const images = await Promise.all(
  cases.map(async c => {
    const data = await readFile(join(corpus, c.id + ".png"));
    assert.equal(sha(data), c.hash);
    return { ...c, ...variants[c.variant], source: "data:image/png;base64," + data.toString("base64") };
  }),
);
const template = await readFile(join(import.meta.dir, "gallery.html"), "utf8");
const html = template.replace("__DATA__", () => JSON.stringify(images).replaceAll("<", "\\u003c"));
await writeFile(output, html, { flag: "wx" });
console.log(images.length, "grouping screens", output);
