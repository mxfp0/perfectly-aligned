import { expect, test } from "bun:test";
import { grade } from "../benchmark/field/score";
import { fullBox, scoreChecks } from "../benchmark/field/analysis";
import type { Answer, FieldCase, Fix } from "../benchmark/field/types";

const page: FieldCase = {
  id: "page",
  split: "dev",
  app: "fixture",
  view: "list",
  width: 120,
  height: 100,
  scale: 1,
  groups: [],
  moves: [
    {
      group: "labels",
      index: 2,
      text: "Label",
      before: { left: 12, top: 20, right: 32, bottom: 30 },
      moved: { left: 20, top: 20, right: 40, bottom: 30 },
      hit: { left: 20, top: 20, right: 40, bottom: 30 },
      dx: -8,
      dy: 0,
      changed: 10,
    },
  ],
  cleanHash: "fixture-clean",
  hash: "fixture",
};
const clean: FieldCase = { ...page, id: "clean", moves: [] };
test("the full-box diagnostic admits padding without redefining official targets", () => {
  const padded = { ...page, moves: [{ ...page.moves[0]!, hit: { left: 28, top: 21, right: 33, bottom: 29 } }] };
  const checks = [{ x: 21, y: 25, dx: -8, dy: 0 }];
  expect(scoreChecks(padded, checks)).toMatchObject({ exact: false, extras: 1 });
  expect(scoreChecks(fullBox(padded), checks)).toMatchObject({ exact: true, extras: 0 });
  expect(padded.moves[0]!.hit.left).toBe(28);
  expect(() => fullBox({ ...page, moves: [...page.moves, ...page.moves] })).toThrow(/Overlapping/);
});
const fix: Fix = { x: 23, y: 25, dx: -8, dy: 0, label: "Label" };
const answer: Answer = {
  id: page.id,
  fixes: [fix],
  evidence: "One label is 8 px right of its peers.",
  feedback: "The short label makes checking its edge harder.",
};
const cleanAnswer: Answer = {
  id: clean.id,
  fixes: [],
  evidence: "All labels share the same left edge.",
  feedback: answer.feedback,
};

test("grades each requested page in order and credits clean pages only with no guesses", () => {
  expect(grade([page, clean], [cleanAnswer, answer])).toEqual([
    {
      id: page.id,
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
      matches: [{ move: 0, fix: 0, outcome: "exact" }],
      unmatched: [],
    },
    {
      id: clean.id,
      valid: true,
      error: null,
      exact: true,
      near: true,
      located: 0,
      correct: 0,
      extras: 0,
      missed: 0,
      wrongDirection: 0,
      wrongAmount: 0,
      matches: [],
      unmatched: [],
    },
  ]);
  expect(grade([clean], [{ ...cleanAnswer, fixes: [fix] }])[0]).toMatchObject({
    valid: true,
    exact: false,
    near: false,
    extras: 1,
    unmatched: [0],
  });
});

test("matches multiple moved targets one-to-one and counts duplicate guesses as extras", () => {
  const multiple = {
    ...page,
    moves: [
      ...page.moves,
      {
        group: "rows",
        index: 3,
        text: "Row",
        before: { left: 70, top: 73, right: 90, bottom: 83 },
        moved: { left: 70, top: 70, right: 90, bottom: 80 },
        hit: { left: 70, top: 70, right: 90, bottom: 80 },
        dx: 0,
        dy: 3,
        changed: 10,
      },
    ],
  };
  const duplicateGuesses = {
    ...answer,
    fixes: [{ ...fix, dx: -7 }, { x: 80, y: 75, dx: 0, dy: 3, label: "Row" }, fix, fix],
  };
  expect(grade([multiple], [duplicateGuesses])[0]).toMatchObject({
    valid: true,
    exact: false,
    near: false,
    located: 2,
    correct: 2,
    extras: 2,
    missed: 0,
    matches: [
      { move: 0, fix: 2, outcome: "exact" },
      { move: 1, fix: 1, outcome: "exact" },
    ],
    unmatched: [0, 3],
  });
});

test("prefers the nearest amount among guesses with the correct axis and sign", () => {
  const fixes = [
    { ...fix, dx: 8 },
    { ...fix, dx: -20 },
    { ...fix, dx: -6 },
  ];
  expect(grade([page], [{ ...answer, fixes }])[0]).toMatchObject({
    valid: true,
    exact: false,
    near: false,
    extras: 2,
    wrongDirection: 0,
    wrongAmount: 1,
    matches: [{ move: 0, fix: 2, outcome: "amount" }],
    unmatched: [0, 1],
  });
});

test("distinguishes wrong axis and sign from wrong amount", () => {
  for (const guess of [
    { ...fix, dx: 8 },
    { ...fix, dx: 0, dy: -8 },
  ]) {
    expect(grade([page], [{ ...answer, fixes: [guess] }])[0]).toMatchObject({
      valid: true,
      exact: false,
      near: false,
      located: 1,
      correct: 0,
      missed: 0,
      wrongDirection: 1,
      wrongAmount: 0,
      matches: [{ move: 0, fix: 0, outcome: "direction" }],
    });
  }
  expect(grade([page], [{ ...answer, fixes: [{ ...fix, dx: -6 }] }])[0]).toMatchObject({
    valid: true,
    exact: false,
    near: true,
    wrongDirection: 0,
    wrongAmount: 1,
    matches: [{ move: 0, fix: 0, outcome: "amount" }],
  });
});

test("uses moved PNG coordinates, scaling the halo while keeping a 2 px near threshold", () => {
  const offTarget = [{ ...answer, fixes: [{ ...fix, x: 14, y: 25.5 }] }];
  expect(grade([page], offTarget)[0]).toMatchObject({
    valid: true,
    exact: false,
    near: false,
    located: 0,
    extras: 1,
    missed: 1,
    matches: [{ move: 0, fix: null, outcome: "missed" }],
    unmatched: [0],
  });
  const doubled = { ...page, scale: 2 };
  expect(grade([doubled], offTarget)[0]).toMatchObject({ exact: true, near: true });
  const wrongAmount = [{ ...answer, fixes: [{ ...fix, dx: -5 }] }];
  expect(grade([doubled], wrongAmount)[0]).toMatchObject({ exact: false, near: false, wrongAmount: 1 });
});

test("marks missing and duplicate answers on their pages and rejects unexpected rows", () => {
  expect(grade([page, clean], [answer, answer])).toMatchObject([
    { valid: false, error: "Duplicate ID", missed: 1 },
    { valid: false, error: "Missing answer", missed: 0, near: false, exact: false },
  ]);
  expect(grade([page, clean], [answer, answer, cleanAnswer])).toMatchObject([
    { valid: false, missed: 1 },
    { valid: true, exact: true },
  ]);
  for (const raw of [null, {}, [answer, cleanAnswer, null], [answer, cleanAnswer, { id: "extra" }]]) {
    expect(grade([page, clean], raw)).toMatchObject([
      { id: page.id, valid: false, exact: false, near: false, missed: 1 },
      { id: clean.id, valid: false, exact: false, near: false, missed: 0 },
    ]);
  }
});

test("rejects incomplete answers and malformed fixes without giving partial credit", () => {
  for (const bad of [
    { evidence: " " },
    { feedback: "" },
    { fixes: {} },
    ...[
      { x: Infinity },
      { x: -0.5 },
      { x: page.width },
      { y: NaN },
      { y: page.height },
      { x: "23" },
      { dx: -1.5 },
      { dx: -Infinity },
      { dx: 0 },
      { dy: 1 },
      { label: " " },
    ].map(fields => ({ fixes: [fix, { ...fix, ...fields }] })),
  ]) {
    expect(grade([page], [{ ...answer, ...bad }])[0]).toMatchObject({
      valid: false,
      exact: false,
      near: false,
      located: 0,
      correct: 0,
      extras: 0,
      missed: 1,
      matches: [{ move: 0, fix: null, outcome: "missed" }],
      unmatched: [],
    });
  }
  const zeroMove = { ...cleanAnswer, fixes: [{ ...fix, dx: 0 }] };
  expect(grade([clean], [zeroMove])[0]).toMatchObject({ valid: false, exact: false, near: false });
});

test("ignores stationary text sharing a block with a translated signature", () => {
  const block = {
    ...page,
    width: 1200,
    moves: [{ ...page.moves[0]!, moved: { left: 20, top: 20, right: 1180, bottom: 30 } }],
  };
  const stationary = { ...answer, fixes: [{ ...fix, x: 1150, label: "Source" }] };
  expect(grade([block], [stationary])[0]).toMatchObject({ exact: false, extras: 1, missed: 1 });
  expect(grade([block], [answer])[0]?.exact).toBe(true);
});
