import { test, expect } from "bun:test";
import { grade, readAnswers, coverage } from "../benchmark/score";
import { gradeDistances } from "../benchmark/distances";
import { restored, type Case } from "../benchmark/cases";
import { paired, auditBoxes, canonical, asCsv } from "../benchmark/analysis";

const targets = [0, 1, 2, 3].map(i => ({ left: 30, top: 50 + 100 * i, right: 110, bottom: 80 + 100 * i }));
const anchors = [0, 1, 2, 3].map(i => ({ left: 10, top: 10 + 100 * i, right: 130, bottom: 100 + 100 * i }));
const scene: Case = {
  id: "check",
  split: "dev",
  family: "cards",
  variant: 0,
  intent: "Bottom inset",
  edge: "bottom",
  reference: "bottom",
  scale: 1,
  width: 140,
  height: 420,
  targets: targets.map((r, i) => (i === 1 ? { ...r, top: r.top + 4, bottom: r.bottom + 4 } : r)),
  anchors,
  solution: { item: 2, dx: 0, dy: -4 },
  png: "test",
};
const answer = {
  id: "check",
  item: 2,
  dx: 0,
  dy: -4,
  evidence: "16 instead of 20",
  feedback: "",
  px: [20, 16, 20, 20],
};

test("scoring keeps wrong signs, distances, clean cases and abstentions separate", () => {
  expect(grade(scene, [answer])).toBe("exact");
  expect(grade(scene, [{ ...answer, dy: 4 }])).toBe("wrong direction");
  expect(grade(scene, [{ ...answer, dy: -5 }])).toBe("wrong distance");
  expect(grade(scene, [{ ...answer, item: 1 }])).toBe("wrong item");
  expect(grade(scene, [{ ...answer, item: -1, dy: 0 }])).toBe("abstain");
  const clean = { item: 0, dx: 0, dy: 0 };
  expect(grade(scene, [{ ...answer, ...clean }])).toBe("miss");
  expect(grade({ ...scene, solution: clean }, [answer])).toBe("false alarm");
  expect(grade({ ...scene, solution: clean }, [{ ...answer, ...clean }])).toBe("exact");
  for (const rows of [
    [],
    [answer, answer],
    readAnswers("[{}, "),
    readAnswers("{}"),
    [{ ...answer, dx: "0" }],
    [{ ...answer, dx: 3 }],
    [{ ...answer, evidence: "" }],
  ])
    expect(grade(scene, rows)).toBe("invalid");
});

test("dense scoring checks every original gap as well as the correction", () => {
  expect(gradeDistances(scene, [answer])).toMatchObject({ result: "exact", matched: true });
  expect(gradeDistances(scene, [{ ...answer, px: [20, 20, 20, 20] }])).toMatchObject({
    result: "wrong gaps",
    decision: "exact",
  });
  expect(gradeDistances(scene, [{ ...answer, dy: 4 }])).toMatchObject({
    result: "wrong direction",
    matched: true,
  });
  expect(gradeDistances(scene, [{ ...answer, px: [null] }]).result).toBe("invalid");
  expect(gradeDistances(scene, [{ ...answer, item: -1, dy: 0, px: [20] }]).result).toBe("invalid");
  expect(gradeDistances(scene, [{ ...answer, item: -1, dy: 0, px: [] }]).result).toBe("abstain");
  expect(gradeDistances(scene, [{ ...answer, item: 1, px: [20] }]).result).toBe("invalid");
});

test("the oracle requires distinct detections and exact geometry after correction", () => {
  expect(coverage(scene, [...scene.targets, ...anchors]).exact).toBe(true);
  expect(coverage(scene, [...targets, ...anchors])).toMatchObject({ complete: true, exact: false });
  expect(coverage(scene, scene.targets).complete).toBe(false);
  expect(coverage({ ...scene, targets: [targets[0]!, targets[0]!], anchors: [] }, [targets[0]!]).found).toBe(1);
  expect(restored({ edge: "top", pitch: true, solution: scene.solution }, scene.targets, [])).toBe(true);
  expect(restored({ edge: "top", pitch: true, solution: scene.solution }, targets, [])).toBe(false);
});

test("paired intervals use whole packets and distinguish ties from precision", async () => {
  const packet = (value: number) => Array(8).fill(value);
  expect(paired([packet(0)])).toMatchObject({ gains: 0, losses: 0, interval: null });
  expect(paired([packet(1), packet(-1), packet(0)])).toEqual({
    net: [8, -8, 0],
    total: 24,
    gains: 8,
    losses: 8,
    interval: [-100, 100],
  });
  expect(() => paired([[1, 0]])).toThrow();
  expect(() => paired([packet(2)])).toThrow();
  const { bootstrapInterval } = await import("../benchmark/shared");
  expect(() => bootstrapInterval([1, 2, 3, 4, 5, 6, 7], 56)).toThrow(/1 to 6 blocks/);
});

test("secondary box audit distinguishes near matches, missed controls and clutter", () => {
  const a = { left: 0, top: 0, right: 16, bottom: 16 };
  expect(
    auditBoxes([a, { ...a, left: 1 }], [a, { ...a, left: 3 }, { ...a, top: 4 }, { ...a, right: 40 }]),
  ).toEqual({ smallExpected: 2, smallCandidates: 3, unmatched: 1, smallExact: 1, allExact: 1 });
  expect(canonical({ z: 1, b: [{ c: 2, a: 3 }] })).toBe('{"b":[{"a":3,"c":2}],"z":1}');
  expect(asCsv([{ note: '"4", 5\n6' }])).toBe('note\r\n"""4"", 5\n6"\r\n');
  expect(asCsv([], ["id", "result"])).toBe("id,result\r\n");
  expect(asCsv([])).toBe("\r\n");
  expect(asCsv([{ a: null, b: undefined, c: 1 }])).toBe('a,b,c\r\n"","","1"\r\n');
});
