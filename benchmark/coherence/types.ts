export type Scene = {
  id: string;
  task: string;
  target: string;
  neighbors: [string, string];
  owner: 0 | 1;
  axis: "x" | "y";
  html: (cue: boolean) => string;
};

export const variants = {
  near: { cue: false, inside: 12, outside: 36, expected: "keep" },
  reversed: { cue: false, inside: 36, outside: 12, expected: "strengthen" },
  even: { cue: false, inside: 24, outside: 24, expected: null },
  bounded: { cue: true, inside: 24, outside: 24, expected: "keep" },
  competing: { cue: false, inside: 24, outside: 18, expected: null },
  connected: { cue: true, inside: 24, outside: 18, expected: "keep" },
} as const;

export type Variant = keyof typeof variants;
export type Case = Omit<Scene, "html" | "id"> & {
  id: string;
  family: string;
  variant: Variant;
  packet: number;
  hash: string;
  bounds: { left: number; top: number; right: number; bottom: number }[];
};
