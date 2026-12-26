import { expect, test } from "bun:test";
import { score } from "../benchmark/coherence/score";
import { arms, enrollment, models } from "../benchmark/coherence/protocol";

const item = { id: "field", owner: 1, variant: "bounded" } as const;
const answer = {
  id: item.id,
  owner: 2,
  cue: true,
  action: "keep",
  evidence: "A shared background ties the two together.",
};
test("ownership, visible cues and proposed changes are distinct judgments", () => {
  expect(score(item, [answer])).toMatchObject({ accurate: true, decision: true });
  expect(score(item, [{ ...answer, owner: 1 }])).toMatchObject({ accurate: false, decision: false });
  expect(score(item, [{ ...answer, cue: false }])).toMatchObject({ accurate: false, decision: true });
  expect(score(item, [{ ...answer, action: "strengthen" }])).toMatchObject({ accurate: true, decision: false });
  expect(
    score({ ...item, variant: "reversed" }, [{ ...answer, cue: false, action: "strengthen" }]),
  ).toMatchObject({ accurate: true, decision: true });
});
test("unbounded ties and weak conflicts have no prescribed action", () => {
  for (const variant of ["even", "competing"] as const)
    for (const action of ["keep", "strengthen"])
      expect(score({ ...item, variant }, [{ ...answer, cue: false, action }])).toMatchObject({
        accurate: true,
        decision: null,
      });
});
test("missing, duplicate or invalid responses fail just the affected item", () => {
  for (const value of [
    null,
    [],
    [answer, answer],
    [{ ...answer, cue: "true" }],
    [{ ...answer, evidence: " " }],
    [{ ...answer, owner: 0 }],
  ])
    expect(score(item, value)).toMatchObject({ answer: null, accurate: false, decision: false });
  expect(score(item, [{ ...answer, id: "other" }, answer])).toMatchObject({ accurate: true, decision: true });
});
test("each packet runs once per profile and setup", () => {
  expect(new Set(enrollment.map(e => e.label)).size).toBe(48);
  for (const model of Object.keys(models))
    for (const arm of arms)
      expect(enrollment.filter(e => e.model === model && e.arm === arm).map(e => e.packet)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8,
      ]);
});

test("panel checks separate a genuine visual boundary from a shorter gap", async () => {
  const { judge, units } = await import("../benchmark/coherence/panels");
  const item = { id: "field", owner: 1, family: "report" } as const;
  expect(judge(item, [answer])).toMatchObject({ both: true });
  expect(judge({ ...item, family: "preferences" }, [answer])).toMatchObject({
    correctOwner: true,
    correctCue: false,
  });
  expect(judge(item, [answer, answer]).valid).toBeFalse();
  const bounds = [0, 24, 52].map(left => ({ left, right: left + 12, top: 2, bottom: 15 }));
  const regions = bounds.map((b, i) => ({ ...b, id: i + 1 }));
  expect(units({ bounds }, regions)).toEqual([1, 2, 3]);
  expect(units({ bounds }, [{ id: 1, left: 0, right: 64, top: 1, bottom: 20 }])).toEqual([null, null, null]);
});

test("Python panel verifier agrees with TypeScript judge on valid and invalid answers", async () => {
  const { judge } = await import("../benchmark/coherence/panels");
  const item = { id: "field", owner: 1, family: "report" } as const;
  const cases: unknown[] = [
    [answer],
    [{ ...answer, owner: true }],
    [{ ...answer, action: "invalid" }],
    [{ ...answer, evidence: "   " }],
    [{ ...answer, cue: "true" }],
    [answer, answer],
    [],
    null,
    ["not-an-object"],
  ];
  const py = Bun.spawnSync(
    [
      "python3",
      "-B",
      "-c",
      `import json, sys, importlib.util
spec = importlib.util.spec_from_file_location("vp", "benchmark/coherence/verify-panels.py")
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
payload = json.loads(sys.stdin.read())
out = [list(mod.judge_panel(c, payload["item"])) for c in payload["cases"]]
print(json.dumps(out))`,
    ],
    { stdin: Buffer.from(JSON.stringify({ item, cases })) },
  );
  expect(py.exitCode).toBe(0);
  const pyResults = JSON.parse(py.stdout.toString()) as [boolean, boolean, boolean, boolean][];
  cases.forEach((raw, i) => {
    const ts = judge(item, raw);
    expect(pyResults[i]).toEqual([ts.valid, ts.correctOwner, ts.correctCue, ts.both]);
  });
});
