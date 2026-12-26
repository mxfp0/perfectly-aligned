import type { Box } from "../src/geometry";
import { restored, type Case, type Move } from "./cases";

export type Answer = Move & { id: string; evidence: string; feedback: string };
export function readAnswers(raw: string): unknown[] {
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function grade(c: Pick<Case, "id" | "solution" | "targets">, answers: unknown[]) {
  const matches = answers.filter(
    (a): a is Answer => typeof a === "object" && a !== null && "id" in a && a.id === c.id,
  );
  const a = matches[0];
  if (
    matches.length !== 1 ||
    !a ||
    ![a.item, a.dx, a.dy].every(Number.isSafeInteger) ||
    a.item < -1 ||
    a.item > c.targets.length ||
    typeof a.evidence !== "string" ||
    !a.evidence.trim() ||
    typeof a.feedback !== "string" ||
    (a.item <= 0 ? a.dx !== 0 || a.dy !== 0 : (a.dx === 0) === (a.dy === 0))
  )
    return "invalid";
  const expected = c.solution;
  if (a.item === -1) return "abstain";
  if (a.item !== expected.item) {
    if (expected.item === 0) return "false alarm";
    if (a.item === 0) return "miss";
    return "wrong item";
  }
  if (Math.sign(a.dx) !== Math.sign(expected.dx) || Math.sign(a.dy) !== Math.sign(expected.dy))
    return "wrong direction";
  return a.dx === expected.dx && a.dy === expected.dy ? "exact" : "wrong distance";
}

function overlap(a: Box, b: Box) {
  const area = (r: Box) => (r.right - r.left) * (r.bottom - r.top);
  const shared =
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return shared / (area(a) + area(b) - shared);
}

// Independent oracle diagnostic. Do not send these matches to participants.
export function coverage(c: Case, regions: Box[]) {
  const used = new Set<Box>();
  function find(box: Box) {
    let best: Box | undefined,
      score = 0;
    for (const r of regions) {
      const o = overlap(box, r);
      if (o > score && !used.has(r)) {
        best = r;
        score = o;
      }
    }
    if (!best || score < 0.5) return [];
    used.add(best);
    return [best];
  }
  const targets = c.targets.flatMap(find);
  const anchors = c.anchors.flatMap(find);
  const found = targets.length + anchors.length;
  const required = c.targets.length + c.anchors.length;
  const complete = found === required;
  return { found, required, complete, exact: complete && restored(c, targets, anchors) };
}
