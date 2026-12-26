import { test, expect } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { pixels, values } from "../benchmark/repair/core";
import { edits } from "../benchmark/repair/grade";
import { pages, stylesheet, styles } from "../benchmark/repair/pages";
import { lockedPlan } from "../benchmark/repair/protocol";

test("CSS repair benchmark scores only the allowed length values", () => {
  for (const name of pages) {
    const { initial, target } = styles(name);
    expect(values(stylesheet(initial), Object.keys(target))).toEqual(initial);
    expect(edits(initial, target, target).wrong).toEqual([]);
  }
  expect(values(":root { --a: 1.5px; /* spacing */ --b:0px }", ["b", "a"])).toEqual({ a: 1.5, b: 0 });
  for (const css of [
    "",
    ":root { --a: 0px; --a: 9px }",
    ":root { --a: 1px } div { display:none }",
    ":root { --a: 8em }",
    ":root { --a: 257px }",
    ":root { --b: 10px }",
    ":root { --a: url(invalid) }",
  ])
    expect(() => values(css, ["a"])).toThrow();
  expect(edits({ a: 2, b: 5 }, { a: 1, b: 5 }, { a: 1, b: 6 })).toEqual({
    clean: false,
    required: ["a"],
    changed: ["a", "b"],
    unnecessary: ["b"],
    wrong: ["b"],
  });
  expect(edits({ a: 1 }, { a: 1 }, { a: 2 })).toMatchObject({ clean: true, unnecessary: ["a"] });
});

test("repair audit ignores commented CSS custom properties and readdirDirs skips dotfiles", async () => {
  const { parseLengths } = await import("../benchmark/repair/audit");
  const { readdirDirs } = await import("../benchmark/shared");
  const commented =
    "/* --old: 99px; */ :root {\n" +
    Array.from({ length: 11 }, (_, i) => `  --p${i}: ${i + 1}px;`).join("\n") +
    "\n}";
  expect(Object.keys(parseLengths(commented))).toHaveLength(11);

  const dir = await mkdtemp(join(tmpdir(), "readdir-dirs-"));
  try {
    await mkdir(join(dir, "run-a"));
    await mkdir(join(dir, ".hidden"));
    await writeFile(join(dir, ".DS_Store"), "junk");
    await writeFile(join(dir, "notes.txt"), "junk");
    expect(await readdirDirs(dir)).toEqual(["run-a"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("pixel comparison counts changed RGBA and missing area exactly", () => {
  function frame(width: number, height: number, color = 0) {
    const pic = new PNG({ width, height });
    pic.data.fill(0);
    pic.data[0] = color;
    return PNG.sync.write(pic);
  }
  expect(pixels(frame(3, 2), frame(3, 2))).toBe(0);
  expect(pixels(frame(3, 2), frame(3, 2, 1))).toBe(1);
  expect(pixels(frame(3, 2), frame(2, 3, 1))).toBe(5);
});

test("repair studies use the model and arms in their locked plan", async () => {
  const root = await mkdtemp(join(tmpdir(), "repair-profile-"));
  const command = (...args: string[]) =>
    Bun.spawnSync([process.execPath, "benchmark/repair/study.ts", ...args], { stderr: "pipe" });
  const writeInputs = async (dir: string, arms: string[]) => {
    const cases = join(dir, "cases", "render1");
    await mkdir(cases, { recursive: true });
    await writeFile(join(cases, "manifest.json"), "{}");
    for (const arm of arms) {
      const skill = join(dir, "arms", arm, "perfectly-aligned");
      for (const folder of ["agents", "scripts"]) await mkdir(join(skill, folder), { recursive: true });
      for (const file of ["SKILL.md", "agents/openai.yaml", "scripts/measure.cjs"])
        await writeFile(join(skill, file), arm);
    }
  };
  try {
    const sol = join(root, "sol");
    await writeInputs(sol, ["v0", "v4"]);
    expect(command("init", sol).exitCode).toBe(0);
    const previous = await lockedPlan(sol);
    expect(previous.protocol.model).toBe("gpt-6.2-sol");
    expect(previous.candidates).toEqual(["v0", "v4"]);

    const luna = join(root, "luna");
    await writeInputs(luna, ["v4", "v5"]);
    expect(command("init", luna, "--model", "unknown").stderr.toString()).toContain("Unknown CSS repair model");
    expect(command("init", luna, "--model", "gpt-6-luna").exitCode).toBe(0);
    const current = await lockedPlan(luna);
    expect(current.protocol).toMatchObject({ model: "gpt-6-luna", effort: "low" });
    expect(current.baseline).toBe("plain");
    expect(current.candidates).toEqual(["v4", "v5"]);
    expect(Object.keys(current.protocol.packages)).toEqual(["plain", "v4", "v5"]);
    expect(current.protocol.packages.v4).toBe(previous.protocol.packages.v4);
    expect(current.workloads).toEqual(previous.workloads);

    for (const action of ["prepare", "collect"]) {
      expect(command(action, sol, "repair", "v5", "briefs").stderr.toString()).toContain(
        "Unknown arm for locked model",
      );
      expect(command(action, luna, "repair", "v0", "briefs").stderr.toString()).toContain(
        "Unknown arm for locked model",
      );
    }
    await writeFile(join(luna, "plan.json"), JSON.stringify({ ...current, candidates: ["v0", "v4"] }));
    await expect(lockedPlan(luna)).rejects.toThrow("Inputs or plan changed");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
