import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { asCsv } from "../analysis";
import { units, type Panel } from "./panels";
import { digest, fingerprint } from "./protocol";
import type { groupContext } from "../../src/context";
import type { Layout } from "../../src/analyze";

const [base, destination] = process.argv.slice(2);
assert(base && destination, "bun benchmark/coherence/measure-panels.ts STUDY NEW_OUTPUT");
const output = resolve(destination);
const root = resolve(base);
const plan = (await Bun.file(join(root, "sol-plan.json")).json()).protocol;
const manifest = join(root, "corpus", "manifest.json");
assert.equal(await digest(manifest), plan.manifest);
assert.equal(await fingerprint(join(root, "package")), plan.packages.focus);
const items: Panel[] = (await Bun.file(manifest).json()).cases;
const script = join(root, "package/perfectly-aligned/scripts/measure.cjs");
await mkdir(output);

async function measure(c: Panel, focused: boolean, group?: string) {
  const { left, top, right, bottom } = c.focus;
  const area = focused ? ["--focus", [left, top, right, bottom].join(",")] : [];
  const explicit = group ? ["--group", group] : [];
  const prefix = join(output, focused ? "focus" : "whole", group ? "specified" : "suggested", c.id);
  const args = [join(root, "corpus", c.id + ".png"), "--mode", "groups", ...area, ...explicit, "--out", prefix];
  const cmd = Bun.spawn(["node", script, ...args], { stdout: "ignore", stderr: "inherit" });
  assert.equal(await cmd.exited, 0);
  const layout: Layout & { groupContext: ReturnType<typeof groupContext> } = await Bun.file(
    prefix + ".json",
  ).json();
  assert.deepEqual(layout.focus, focused ? c.focus : undefined);
  assert.deepEqual([layout.width, layout.height], [800 * c.scale, 540 * c.scale]);
  return layout;
}

const rows = [];
for (const item of items) {
  assert.equal(await digest(join(root, "corpus", item.id + ".png")), item.hash);
  for (const focused of [false, true]) {
    const layout = await measure(item, focused);
    const ids = units(item, layout.regions);
    const covered = new Set(ids).size === 3 && !ids.includes(null);
    const [first, detail, last] = ids;
    const owner = item.owner === 0 ? first : last;
    const explicit = covered ? await measure(item, focused, [owner, detail].join(",")) : null;
    if (explicit) assert.deepEqual(layout.regions, explicit.regions);
    const observed = (report: typeof layout) =>
      report.groupContext.find(
        ({ inside, outside }) =>
          inside.axis === item.axis &&
          outside.axis === item.axis &&
          (item.owner === 0
            ? inside.from === first && inside.to === detail && outside.from === detail && outside.to === last
            : inside.from === detail && inside.to === last && outside.from === first && outside.to === detail),
      );
    const boundary = explicit && observed(explicit);
    rows.push({
      id: item.id,
      family: item.family,
      scale: item.scale,
      owner: item.owner + 1,
      focused,
      covered,
      suggested: covered && !!observed(layout),
      specified: !!boundary,
      inside: boundary?.inside.px ?? "",
      outside: boundary?.outside.px ?? "",
    });
  }
}
await writeFile(join(output, "coverage.csv"), asCsv(rows));
for (const focused of [false, true]) {
  const sample = rows.filter(r => r.focused === focused);
  console.log(
    focused ? "Known rectangle" : "Full image",
    sample.length,
    "screens",
    sample.filter(r => r.covered).length,
    "resolved triples",
    sample.filter(r => r.suggested).length,
    "suggested boundaries",
    sample.filter(r => r.specified).length,
    "supplied boundaries",
  );
}
