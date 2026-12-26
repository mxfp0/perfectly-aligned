import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser } from "playwright-core";
import { PNG } from "pngjs";
import { sha } from "../cases";
import { type Lengths } from "./pages";

type View = { name: string; width: number; height: number; scale: number };
const renderer: {
  views: View[];
  render: (browser: Browser, source: string, css: string, output: string, sizes: View[]) => Promise<unknown>;
} = require("./render.cjs");
export const { render, views } = renderer;
export const allViews = [...views, { name: "medium", width: 824, height: 824, scale: 1 }];
export const read = (file: string) => readFile(file, "utf8");
export const digest = async (file: string) => sha(await readFile(file));
export const json = (...parts: string[]) => Bun.file(join(...parts)).json();
export const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function values(css: string, names: string[]): Lengths {
  const block = /^\s*:root\s*\{([^{}]*)\}\s*$/.exec(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  assert(block, "Keep one :root rule");
  const parsed = new Map<string, number>();
  for (const field of block[1]!.split(";")) {
    if (!field.trim()) continue;
    const match = /^\s*--([a-z-]+)\s*:\s*(\d+(?:\.\d+)?)px\s*$/.exec(field);
    assert(match && Number(match[2]) <= 256 && !parsed.has(match[1]!), "Invalid CSS length");
    parsed.set(match[1]!, Number(match[2]));
  }
  assert.deepEqual([...parsed.keys()].sort(), [...names].sort());
  return Object.fromEntries(names.map(name => [name, parsed.get(name)!]));
}

export function pixels(a: Buffer, b: Buffer) {
  if (a.equals(b)) return 0;
  const first = PNG.sync.read(a),
    second = PNG.sync.read(b);
  const width = Math.min(first.width, second.width),
    height = Math.min(first.height, second.height);
  let miss = first.width * first.height + second.width * second.height - 2 * width * height;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (
        first.data.readUInt32BE((y * first.width + x) * 4) !==
        second.data.readUInt32BE((y * second.width + x) * 4)
      )
        miss++;
  return miss;
}

export async function compare(reference: string, candidate: string) {
  const ideal = await json(reference, "layout.json");
  const result = await json(candidate, "layout.json");
  const frames = [];
  for (const { name } of allViews) {
    const files = await Promise.all([reference, candidate].map(dir => readFile(join(dir, name + ".png"))));
    frames.push({
      name,
      pixels: pixels(files[0]!, files[1]!),
      geometry: equal(ideal[name], result[name]),
      hash: sha(files[1]!),
    });
  }
  return frames;
}
