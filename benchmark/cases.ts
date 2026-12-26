import { createHash } from "node:crypto";
import type { Box } from "../src/geometry";
import type { Edge } from "./scenes";

export const sha = (input: string | Buffer) => createHash("sha256").update(input).digest("hex");
export type Move = { item: number; dx: number; dy: number };
export type Case = {
  id: string;
  split: "dev" | "holdout";
  family: string;
  variant: number;
  intent: string;
  edge: Edge;
  reference?: Edge;
  pitch?: boolean;
  scale: number;
  width: number;
  height: number;
  targets: Box[];
  anchors: Box[];
  solution: Move;
  png: string;
};
export function coordinate(b: Box, edge: Edge) {
  if (edge === "cy") return (b.top + b.bottom) / 2;
  if (edge === "cx") return (b.left + b.right) / 2;
  return b[edge];
}
export const horizontal = (edge: Edge) => ["left", "cx", "right"].includes(edge);

// Compare the relationship, allowing a constant text bearing across all peers.
export function restored(
  rule: Pick<Case, "edge" | "pitch" | "reference" | "solution">,
  targets: Box[],
  anchors: Box[],
) {
  const {
    edge,
    reference,
    pitch,
    solution: { item, dx, dy },
  } = rule;
  const offsets = targets.map(
    (box, i) =>
      coordinate(box, edge) +
      (item === i + 1 ? dx + dy : 0) -
      (reference ? coordinate(anchors[i]!, reference) : 0),
  );
  const values = pitch ? offsets.slice(1).map((v, i) => v - offsets[i]!) : offsets;
  return values.length >= 3 && new Set(values).size === 1 && (!pitch || values[0]! > 0);
}

export function shuffled<T>(items: T[], salt: string) {
  return items
    .map(value => ({ value, key: sha(salt + "/" + JSON.stringify(value)) }))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(e => e.value);
}
