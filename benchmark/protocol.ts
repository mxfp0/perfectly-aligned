import assert from "node:assert/strict";
import { shuffled, type Case } from "./cases";

export const model = "gpt-6.2-sol";
export const effort = "low";
export const instructions = `You are reviewing UI screenshots for a developer. Read tasks.json in order. Each intent describes the only relationship under review. Either all peers are correct, or one item was translated along one axis. Do not normalize unrelated differences. Identify the item to move (1-based in the requested order) and the EXACT corrective dx and dy in original image pixels. Positive is right or down. Use item 0 and zero deltas for correct screens. Use item -1 and zero deltas if you cannot decide.
Inspect the original PNGs with view_image. Stay inside this packet. Do not inspect other directories, use the network, call other agents, read source code, or use custom image/pixel processing. Shell, JS and arithmetic for reading or summarizing JSON and writing answers are fine.
{{workflow}}
Write answers.json as a JSON array with exactly one object per task. Each object has id (the task id string), item, dx, dy (integer numbers), evidence (a short concrete observation about the intended peers, with measurements when available) and feedback (one brief relevant tool or task limitation or an empty string). Do not include private reasoning. Finish with one sentence on the most important obstacle. Do not change the inputs.`;
export const assisted =
  "Read perfectly-aligned/SKILL.md. Run its bundled Node CLI on each PNG using --out out/ID with the actual task id. Consult its JSON and inspect the annotations as useful. Its documented features are available. Keep all output inside this packet, with one JSON and PNG for each task under out/.";
export const vision =
  "Use visual inspection alone, including any mental arithmetic. There is no measurement tool in this packet.";
export const prompt = (control: boolean, dense = false) => {
  const task = instructions.replace("{{workflow}}", control ? vision : assisted);
  return dense
    ? task +
        "\nAlso include px in each object. This is the ordered array of all current gaps or insets, even for correct screens, before any correction. Use nonnegative integer image pixels. Measure between outer box edges, including any border in the box. For insets, compare like edges of the container and child. For gaps, compare facing edges. For abstention use an empty px array."
    : task;
};

function category(c: Case) {
  const d = Math.abs(c.solution.dx + c.solution.dy) / c.scale;
  return !d ? 0 : d <= 3 ? 1 : 2;
}

export function schedule(cases: Case[], dense = false) {
  const pilot: Case[] = [];
  function packets(split: Case["split"]) {
    const pool = cases.filter(c => c.split === split);
    const families = shuffled([...new Set(pool.map(c => c.family))], "families");
    assert.equal(families.length, !dense && split === "dev" ? 16 : 8);
    const batches = Array.from({ length: dense ? 3 : 6 }, () => [] as Case[]);
    families.forEach((family, i) => {
      const members = pool.filter(c => c.family === family);
      const rows = [0, 1, 2].flatMap(level => {
        const entries = shuffled(
          members.filter(c => category(c) === level).map(c => c.id),
          dense ? "S2-choices" : "S1-choices",
        );
        if (split === "dev" && i < 8 && i % 3 === level) pilot.push(members.find(c => c.id === entries[1])!);
        return entries.slice(0, dense || split === "dev" ? 1 : 2);
      });
      shuffled(rows, "batch" + i).forEach((id, j) => {
        const k = !dense && split === "dev" ? j * 2 + Math.floor(i / 8) : j;
        batches[k]!.push(members.find(c => c.id === id)!);
      });
    });
    assert(batches.every(b => b.length === 8));
    assert.equal(batches.flat().filter(c => c.solution.item === 0).length, dense ? 8 : 16);
    return batches.map((b, i) =>
      shuffled(
        b.map(c => c.id),
        "order" + i,
      ),
    );
  }
  const dev = packets("dev"),
    holdout = packets("holdout");
  assert.equal(pilot.length, 8);
  const ids = [...dev.flat(), ...holdout.flat(), ...pilot.map(c => c.id)];
  assert.equal(new Set(ids).size, ids.length);
  return {
    pilot: [pilot.map(c => c.id)],
    dev,
    holdout,
    repeat: dense ? [holdout[0]!] : [holdout[0]!, holdout[3]!],
  };
}
