import { coordinate, type Case } from "./cases";
import { grade } from "./score";

export function distances(c: Case) {
  if (!c.reference || c.targets.length !== c.anchors.length) throw Error("Expected paired elements");
  return c.targets.map((t, i) => Math.abs(coordinate(t, c.edge) - coordinate(c.anchors[i]!, c.reference!)));
}

export function gradeDistances(c: Case, answers: unknown[]) {
  const decision = grade(c, answers);
  const expected = distances(c);
  const answer = answers.find(a => typeof a === "object" && a !== null && "id" in a && a.id === c.id);
  const px = answer && typeof answer === "object" && "px" in answer ? answer.px : null;
  const wellFormed = Array.isArray(px) && px.every(n => Number.isSafeInteger(n) && n >= 0);
  const validShape =
    wellFormed && (decision === "abstain" ? px.length === 0 : decision === "invalid" || px.length === expected.length);
  const matched =
    decision !== "invalid" &&
    decision !== "abstain" &&
    validShape &&
    expected.every((d, i) => d === px[i]);
  let result: string = decision;
  if (!validShape) result = "invalid";
  else if (decision === "exact" && !matched) result = "wrong gaps";
  return { decision, expected, matched, result };
}
