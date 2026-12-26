import { variants, type Case } from "./types";

type Answer = {
  id: string;
  owner: 1 | 2;
  cue: boolean;
  action: "keep" | "strengthen";
  evidence: string;
};

function answerFor(value: unknown, id: string): Answer | null {
  if (!Array.isArray(value)) return null;
  const matches = value.filter(item => item?.id === id);
  const a = matches[0];
  if (
    matches.length !== 1 ||
    (a.owner !== 1 && a.owner !== 2) ||
    typeof a.cue !== "boolean" ||
    (a.action !== "keep" && a.action !== "strengthen") ||
    typeof a.evidence !== "string" ||
    !a.evidence.trim()
  )
    return null;
  return { id, owner: a.owner, cue: a.cue, action: a.action, evidence: a.evidence.trim() };
}

export function score(item: Pick<Case, "id" | "owner" | "variant">, answers: unknown) {
  const answer = answerFor(answers, item.id);
  const { cue, expected } = variants[item.variant];
  const ownerCorrect = answer?.owner === item.owner + 1;
  const cueCorrect = answer?.cue === cue;
  return {
    id: item.id,
    answer,
    ownerCorrect,
    cueCorrect,
    accurate: ownerCorrect && cueCorrect,
    decision: expected === null ? null : ownerCorrect && answer?.action === expected,
  };
}
