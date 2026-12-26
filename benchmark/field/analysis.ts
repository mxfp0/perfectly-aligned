import assert from "node:assert/strict";
import { grade, type PageScore } from "./score";
import type { FieldCase, Fix } from "./types";

export function scoreChecks(page: FieldCase, checks: Omit<Fix, "label">[]) {
  const fixes = checks.map(h => ({ ...h, label: "detector" }));
  const [score] = grade([page], [{ id: page.id, fixes, evidence: "CLI", feedback: "n/a" }]);
  assert(score?.valid, "Invalid peer checks for " + page.id);
  return score;
}

export type Result = PageScore & { packet: number; expected: number };

export function summarize(rows: Result[]) {
  const count = (f: (r: Result) => boolean) => rows.filter(f).length;
  const sum = (f: (r: Result) => number) => rows.reduce((s, r) => s + f(r), 0);
  const expected = sum(r => r.expected);
  const proposed = sum(r => r.located + r.extras);
  const correct = sum(r => r.correct);
  return {
    pages: rows.length,
    valid: count(r => r.valid),
    exact: count(r => r.exact),
    near: count(r => r.near),
    clean: count(r => !r.expected),
    cleanFalseAlarms: count(r => !r.expected && r.extras > 0),
    changedExact: count(r => r.expected > 0 && r.exact),
    targets: expected,
    proposed,
    located: sum(r => r.located),
    correct,
    missed: sum(r => r.missed),
    wrongDirection: sum(r => r.wrongDirection),
    wrongAmount: sum(r => r.wrongAmount),
    extras: sum(r => r.extras),
    precision: proposed ? correct / proposed : null,
    recall: expected ? correct / expected : null,
  };
}

// Each block contains a pair of sessions covering the same three application views at two scales.
export function compare(before: Result[], after: Result[]) {
  const lookup = new Map(before.map(r => [r.id, r]));
  assert.equal(before.length, 36);
  assert.equal(lookup.size, 36);
  assert.equal(after.length, 36);
  const counts = Array<number>(12).fill(0);
  const net = Array<number>(6).fill(0);
  let gains = 0,
    losses = 0;
  for (const a of after) {
    const b = lookup.get(a.id);
    assert(b && b.packet === a.packet && a.expected === b.expected);
    assert(Number.isInteger(a.packet) && a.packet >= 1 && a.packet <= counts.length);
    counts[a.packet - 1]!++;
    lookup.delete(a.id);
    const diff = Number(a.exact) - Number(b.exact);
    if (diff === 1) gains++;
    if (diff === -1) losses++;
    const block = Math.floor((a.packet - 1) / 2);
    net[block] = net[block]! + diff;
  }
  assert.equal(lookup.size, 0);
  assert(counts.every(n => n === 3));
  const pp = (100 * (gains - losses)) / after.length;
  if (new Set(net).size === 1) return { gains, losses, net, pp, interval: null };
  let sums = [0];
  for (const _ of net) sums = sums.flatMap(sum => net.map(d => sum + d));
  sums.sort((a, b) => a - b);
  const percentile = (p: number) => (100 * sums[Math.ceil(sums.length * p) - 1]!) / after.length;
  return { gains, losses, net, pp, interval: [percentile(0.025), percentile(0.975)] };
}
export function passed(a: ReturnType<typeof summarize>, b: ReturnType<typeof summarize>) {
  return b.exact > a.exact && b.correct > a.correct && b.cleanFalseAlarms <= a.cleanFalseAlarms;
}

export function fullBox(c: FieldCase) {
  const gap = c.scale * 6;
  for (const [i, { moved: a }] of c.moves.entries())
    for (const { moved: b } of c.moves.slice(i + 1)) {
      assert(
        a.right + gap < b.left || b.right + gap < a.left || a.bottom + gap < b.top || b.bottom + gap < a.top,
        "Overlapping padded boxes at " + c.id,
      );
    }
  return { ...c, moves: c.moves.map(m => ({ ...m, hit: m.moved })) };
}
