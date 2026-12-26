import type { Page } from "playwright-core";

// Select actual repeated elements. Axis x compares horizontal positions (e.g. left edges).
export type PeerGroup = {
  label: string;
  selector: string;
  axis: "x" | "y";
  edge?: "start" | "center" | "end";
};
export type Scenario = {
  name: string;
  width: number;
  height: number;
  scale?: 1 | 2;
  open(page: Page): Promise<void>;
  groups: PeerGroup[];
};

export type Rect = { left: number; top: number; right: number; bottom: number };
export type Move = {
  group: string;
  index: number;
  text: string;
  before: Rect;
  moved: Rect;
  hit: Rect;
  dx: number;
  dy: number;
  changed: number;
};
export type FieldCase = {
  id: string;
  split: "pilot" | "dev" | "holdout";
  app: string;
  view: string;
  width: number;
  height: number;
  scale: number;
  groups: { label: string; axis: "x" | "y"; edge: string; peers: number }[];
  moves: Move[];
  cleanHash: string;
  hash: string;
};
export type Fix = { x: number; y: number; dx: number; dy: number; label: string };
export type Answer = { id: string; fixes: Fix[]; evidence: string; feedback: string };
