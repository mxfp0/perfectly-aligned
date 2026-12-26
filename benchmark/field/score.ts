import type { FieldCase, Fix } from "./types";

export type PageScore = {
  id: string;
  valid: boolean;
  error: string | null;
  exact: boolean;
  near: boolean;
  located: number;
  correct: number;
  extras: number;
  missed: number;
  wrongDirection: number;
  wrongAmount: number;
  matches: { move: number; fix: number | null; outcome: "exact" | "missed" | "direction" | "amount" }[];
  unmatched: number[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function isFix(value: unknown, { width, height }: FieldCase): value is Fix {
  if (!isRecord(value)) return false;
  const { x, y, dx, dy, label } = value;
  return (
    typeof x === "number" &&
    x >= 0 &&
    x < width &&
    typeof y === "number" &&
    y >= 0 &&
    y < height &&
    Number.isSafeInteger(dx) &&
    Number.isSafeInteger(dy) &&
    (dx === 0) !== (dy === 0) &&
    hasText(label)
  );
}

function scorePage(page: FieldCase, fixes: Fix[], error: string | null): PageScore {
  const halo = 3 * page.scale;
  const used = new Set<number>();
  let correct = 0;
  let missed = 0;
  let wrongDirection = 0;
  let wrongAmount = 0;
  let worstError = 0;

  const matches = page.moves.map((move, index): PageScore["matches"][number] => {
    const {
      hit: { left, top, right, bottom },
      dx,
      dy,
    } = move;
    let bestFix: number | null = null;
    let bestError = Infinity;

    fixes.forEach((fix, i) => {
      if (
        used.has(i) ||
        fix.x < left - halo ||
        fix.x > right + halo ||
        fix.y < top - halo ||
        fix.y > bottom + halo
      )
        return;
      const sameDirection = Math.sign(fix.dx) === Math.sign(dx) && Math.sign(fix.dy) === Math.sign(dy);
      const amountError = sameDirection ? Math.abs(fix.dx - dx) + Math.abs(fix.dy - dy) : Infinity;
      if (bestFix === null || amountError < bestError) {
        bestFix = i;
        bestError = amountError;
      }
    });

    if (bestFix === null) {
      missed++;
      return { move: index, fix: null, outcome: "missed" };
    }
    used.add(bestFix);
    worstError = Math.max(worstError, bestError);
    if (bestError === 0) {
      correct++;
      return { move: index, fix: bestFix, outcome: "exact" };
    }
    if (bestError === Infinity) {
      wrongDirection++;
      return { move: index, fix: bestFix, outcome: "direction" };
    }
    wrongAmount++;
    return { move: index, fix: bestFix, outcome: "amount" };
  });

  const unmatched = Array.from(fixes.keys()).filter(i => !used.has(i));
  const valid = error === null;
  const complete = valid && !missed && !unmatched.length;
  return {
    id: page.id,
    valid,
    error,
    exact: complete && worstError === 0,
    near: complete && worstError <= 2,
    located: used.size,
    correct,
    extras: unmatched.length,
    missed,
    wrongDirection,
    wrongAmount,
    matches,
    unmatched,
  };
}

export function grade(cases: FieldCase[], raw: unknown): PageScore[] {
  const failAll = (error: string) => cases.map(page => scorePage(page, [], error));
  if (!Array.isArray(raw)) return failAll("Expected an array of answers");

  const expected = new Set(cases.map(page => page.id));
  const answers = new Map<string, Record<string, unknown> | null>();
  const entries: unknown[] = raw;
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id.trim())
      return failAll(`Missing or invalid ID at answer index ${index}`);
    if (!expected.has(entry.id)) return failAll(`Unexpected ID ${JSON.stringify(entry.id)}`);
    answers.set(entry.id, answers.has(entry.id) ? null : entry);
  }

  return cases.map(page => {
    const answer = answers.get(page.id);
    if (answer === undefined) return scorePage(page, [], "Missing answer");
    if (answer === null) return scorePage(page, [], "Duplicate ID");
    if (!hasText(answer.evidence) || !hasText(answer.feedback))
      return scorePage(page, [], "Expected nonempty evidence and feedback");
    if (!Array.isArray(answer.fixes)) return scorePage(page, [], "Expected an array of fixes");

    const fixes: Fix[] = [];
    const guesses: unknown[] = answer.fixes;
    for (const [index, guess] of guesses.entries()) {
      if (!isFix(guess, page)) return scorePage(page, [], `Invalid fix at index ${index}`);
      fixes.push(guess);
    }
    return scorePage(page, fixes, null);
  });
}
