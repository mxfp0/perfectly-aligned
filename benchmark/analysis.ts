import assert from "node:assert/strict";
import { widthOf, heightOf, type Box } from "../src/geometry";

export function auditBoxes(expected: Box[], boxes: Box[]) {
  const small = (b: Box) => widthOf(b) >= 12 && widthOf(b) < 40 && heightOf(b) >= 12 && heightOf(b) < 40;
  const near = (a: Box, b: Box, tolerance: number) =>
    Math.max(
      Math.abs(a.left - b.left),
      Math.abs(a.top - b.top),
      Math.abs(a.right - b.right),
      Math.abs(a.bottom - b.bottom),
    ) <= tolerance;
  const exact = expected.filter(r => boxes.some(b => near(b, r, 0)));
  const candidates = boxes.filter(small);
  return {
    smallCandidates: candidates.length,
    unmatched: candidates.filter(b => !expected.some(a => near(a, b, 2))).length,
    smallExpected: expected.filter(small).length,
    smallExact: exact.filter(small).length,
    allExact: exact.length,
  };
}

// Resample whole 8-screen sessions to preserve within-session dependence.
// For at most six packets the entire bootstrap distribution fits in memory.
export function paired(packets: number[][]) {
  assert(packets.length >= 1 && packets.length <= 6);
  assert(packets.every(p => p.length === 8 && p.every(x => x === 1 || x === -1 || x === 0)));
  const net = packets.map(p => p.reduce((a, b) => a + b, 0));
  const values = packets.flat();
  const result = {
    total: values.length,
    gains: values.filter(x => x === 1).length,
    losses: values.filter(x => x === -1).length,
    net,
  };
  if (new Set(net).size === 1) return { ...result, interval: null };
  let sums = [0];
  for (const _ of net) sums = sums.flatMap(sum => net.map(n => sum + n));
  sums.sort((a, b) => a - b);
  const percentile = (p: number) => (100 * sums[Math.ceil(p * sums.length) - 1]!) / values.length;
  return { ...result, interval: [percentile(0.025), percentile(0.975)] };
}

export function canonical(data: unknown) {
  return JSON.stringify(data, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map(key => [key, v[key]]),
        )
      : v,
  );
}

export function asCsv(rows: Record<string, string | number | boolean>[], fields = Object.keys(rows[0]!)) {
  const escape = (value: unknown) => '"' + String(value).replaceAll('"', '""') + '"';
  return (
    [fields.join(","), ...rows.map(row => fields.map(k => escape(row[k])).join(","))].join("\r\n") + "\r\n"
  );
}
