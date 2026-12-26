import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { digest } from "./protocol";
import { asCsv } from "../analysis";

const [base, output, subset] = process.argv.slice(2);
if (!base || !output || (subset && !["pilot", "dev", "holdout", "repeat"].includes(subset)))
  throw Error("bun benchmark/field/audit-artifacts.ts BASE OUTPUT [pilot|dev|holdout|repeat]");
const dir = resolve(base),
  out = resolve(output);
const read = async (path: string) => JSON.parse(await readFile(path, "utf8"));
const replay = new Map<string, Record<string, string>>();
const rows = [];
await mkdir(out, { recursive: true });
for (const run of (await readdir(join(dir, "runs"))).sort()) {
  const path = join(dir, "runs", run);
  const request = await read(join(path, "request.json"));
  if (!request.artifact || (subset && request.phase !== subset)) continue;
  const { outputs, session } = await read(join(path, "record.json"));
  const skill = request.arm === "focus" ? "v4" : request.arm;
  for (const id of request.ids) {
    const key = skill + "/" + id;
    const prefix = join(out, key);
    if (!replay.has(key)) {
      const script = join(dir, "arms", skill, "perfectly-aligned/scripts/measure.cjs");
      const command = Bun.spawn(
        ["node", script, join(dir, "corpus", "screens", id + ".png"), "--out", prefix],
        { stdout: "ignore", stderr: "inherit" },
      );
      if (await command.exited) throw Error("CLI failed on " + key);
      replay.set(key, { png: await digest(prefix + ".png"), json: await digest(prefix + ".json") });
    }
    const expected = replay.get(key)!;
    rows.push({
      run,
      session,
      id,
      png: outputs[id + ".png"] === expected.png,
      json: outputs[id + ".json"] === expected.json,
    });
  }
}
if (!rows.length) throw Error("No submitted file pairs for the selected runs");
await writeFile(join(out, "audit.csv"), asCsv(rows), { flag: "wx" });
const deviations = rows.filter(r => !r.png || !r.json);
console.log(`${rows.length} submitted file pairs, ${replay.size} replays, ${deviations.length} differences`);
if (deviations.length) {
  console.error(deviations.slice(0, 6));
  process.exitCode = 1;
}
