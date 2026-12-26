import { expect, test } from "bun:test";
import { compare, passed, summarize, type Result } from "../benchmark/field/analysis";

const page = (i: number, patch: Partial<Result> = {}): Result => ({
  id: String(i),
  packet: Math.floor(i / 3) + 1,
  expected: 1,
  valid: true,
  error: null,
  exact: true,
  near: true,
  located: 1,
  correct: 1,
  extras: 0,
  missed: 0,
  wrongDirection: 0,
  wrongAmount: 0,
  matches: [],
  unmatched: [],
  ...patch,
});
const missed = { exact: false, near: false, correct: 0, located: 0, missed: 1 };
const baseline = Array.from({ length: 36 }, (_, i) => page(i));

test("reports correct fixes independently from whole pages and clean controls", () => {
  const clean = page(2, { expected: 0, located: 0, correct: 0 });
  const result = summarize([
    page(0, { extras: 1, exact: false, near: false }),
    page(1, missed),
    clean,
    page(3, { ...clean, id: "3", exact: false, near: false, extras: 2 }),
  ]);
  expect(result).toMatchObject({
    exact: 1,
    changedExact: 0,
    targets: 2,
    clean: 2,
    cleanFalseAlarms: 1,
    correct: 1,
    proposed: 4,
    missed: 1,
    recall: 0.5,
    precision: 0.25,
  });
  expect(summarize([clean])).toMatchObject({ precision: null, recall: null });
});

test("pairs by image and resamples whole sets of two packets", () => {
  const changed = baseline.map((r, i) => (i < 6 ? page(i, missed) : r));
  const c = compare(changed, baseline.toReversed());
  expect(c).toMatchObject({ gains: 6, losses: 0, net: [6, 0, 0, 0, 0, 0], interval: [0, 50] });
  expect(c.pp).toBeCloseTo(100 / 6);
  expect(compare(baseline, changed)).toMatchObject({ gains: 0, losses: 6, interval: [-50, 0] });
  expect(compare(baseline, baseline)).toMatchObject({ pp: 0, interval: null });
});

test("rejects duplicated, dropped or reassigned observations", () => {
  expect(() => compare([...baseline, page(0)], baseline)).toThrow();
  expect(() => compare(baseline.slice(1), baseline)).toThrow();
  expect(() => compare(baseline, baseline.with(1, page(0)))).toThrow();
  expect(() => compare(baseline, baseline.with(0, page(0, { packet: 2 })))).toThrow();
  const invalid = baseline.with(0, page(0, { packet: 2 }));
  expect(() => compare(invalid, invalid)).toThrow();
});

test("require both gains and no increase in clean false alarms in each stratum", () => {
  const base = summarize([page(0, missed)]);
  const better = summarize([page(0)]);
  expect(passed(base, better)).toBe(true);
  for (const change of [{ correct: 0 }, { exact: 0 }, { cleanFalseAlarms: 1 }])
    expect(passed(base, { ...better, ...change })).toBe(false);
  expect(passed(better, better)).toBe(false);
});
