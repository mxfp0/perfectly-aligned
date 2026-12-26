import { expect, test } from "bun:test";
import { copyFile, cp, link, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import type { Layout } from "../src/analyze";
import { plot } from "../src/overlay";

async function install() {
  const dir = await mkdtemp(join(tmpdir(), "alignment test "));
  const folder = join(dir, "perfectly-aligned");
  await cp("skills/perfectly-aligned", folder, { recursive: true });
  const input = join(dir, "test image.png");
  await copyFile("example/zero-hops.png", input);
  const run = (...args: string[]) =>
    Bun.spawnSync(["node", join(folder, "scripts", "measure.cjs"), input, ...args], {
      cwd: dir,
      env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir, NODE_PATH: "", NODE_OPTIONS: "" },
    });
  const measureExample = async (file: string, ...args: string[]) => {
    await copyFile(file, input);
    const result = run(...args);
    expect(result.exitCode, file).toBe(0);
    return JSON.parse(result.stdout.toString());
  };
  return { dir, input, run, measureExample, remove: () => rm(dir, { recursive: true, force: true }) };
}

test("copying the skill alone gives an agent a labeled PNG, measured gaps, offsets and an offline inspector", async () => {
  const { dir, input, run, remove } = await install();
  try {
    const result = run("--html");
    expect(result.exitCode).toBe(0);
    const summary = JSON.parse(result.stdout.toString());
    expect(summary.regions).toContainEqual([7, 310, 206, 942, 500]);
    expect(summary.guides[0]).toMatchObject({ edge: "left", at: 307, count: 6, offsets: { 7: 3 } });
    expect(summary.gaps).toContainEqual({ axis: "y", from: 7, to: 9, px: 20 });
    const { json, png, html } = summary.files;
    expect((await readdir(dir)).filter(f => f.endsWith(".png"))).toEqual(["test image.png"]);
    expect(await readFile(input)).toEqual(await readFile("example/zero-hops.png"));
    const layout: Layout = JSON.parse(await readFile(json, "utf8"));
    expect(summary).not.toHaveProperty("groupContext");
    expect(layout).not.toHaveProperty("groupContext");
    expect(layout.regions.length).toBe(summary.regionCount);
    expect(await readFile(html, "utf8")).toContain('src="data:image/png;base64,');
    const { u, marks } = plot(layout, "spacing", 64);
    const label = marks.find(m => m.kind === "tag" && m.text === "1386 px");
    if (label?.kind !== "tag") throw new Error("Missing width label");
    const pixels = await sharp(png)
      .extract({
        left: Math.round(label.x - label.tw / 2 + 5 * u),
        top: Math.round(label.y - 7 * u),
        width: Math.round(label.tw - 10 * u),
        height: Math.round(14 * u),
      })
      .grayscale()
      .raw()
      .toBuffer();
    expect(pixels.filter(v => v < 60).length).toBeGreaterThan(300);
    expect(pixels.filter(v => v > 150).length).toBeGreaterThan(1500);
  } finally {
    await remove();
  }
});

test("the README recipe examples reproduce the measured button positions before and after the fix", async () => {
  const { measureExample, remove } = await install();
  try {
    for (const { stage, tops, delta } of [
      { stage: "before", tops: [770, 820, 831], delta: 61 },
      { stage: "after", tops: [816, 816, 816], delta: 0 },
    ]) {
      const { files, comparison } = await measureExample(`example/recipes-${stage}.png`, "--mode", "boxes", "--pair", "B1,B3");
      const layout: Layout = await Bun.file(files.json).json();
      expect(layout.boxes.map(box => box.top)).toEqual(tops);
      expect(comparison.delta.top).toBe(delta);
    }
  } finally {
    await remove();
  }
});

test("the README examples reproduce track widths, row drift and local offsets", async () => {
  const { measureExample, remove } = await install();
  try {
    for (const [file, pair, expected] of [
      ["example/dispatch-before.png", "B1,B10", { delta: { top: 698 } }],
      ["example/dispatch-after.png", "B1,B10", { delta: { top: 662 } }],
      ["benchmark/examples/7afb1591.png", "B2,B8", { delta: { bottom: 5 } }],
      ["example/presence-after.png", "B2,B7", { delta: { bottom: -2 } }],
      ["example/insets-before.png", "B2,B7", { insets: { bottom: 5 } }],
      ["example/insets-after.png", "B2,B6", { insets: { bottom: 16 } }],
    ] as const) {
      const { comparison } = await measureExample(file, "--mode", "boxes", "--pair", pair);
      expect(comparison).toMatchObject(expected);
    }
    for (const stage of ["before", "after"]) {
      const { files } = await measureExample(`example/speed-${stage}.png`, "--mode", "boxes");
      const layout: Layout = await Bun.file(files.json).json();
      const tracks = layout.boxes.filter(box => box.id === "B3" || box.id === "B4");
      expect(tracks.map(box => box.right - box.left)).toEqual([stage === "before" ? 232 : 242, 242]);
    }
  } finally {
    await remove();
  }
});

test("grouping the request count with its tab preserves the README example's inner gap", async () => {
  const { measureExample, remove } = await install();
  try {
    for (const [stage, focus, group] of [
      ["before", "45,395,675,490", "2,3"],
      ["after", "265,411,646,477", "1,2"],
    ] as const) {
      const { groups, groupContext } = await measureExample(
        `example/library-${stage}.png`, "--focus", focus, "--mode", "groups", "--group", group,
      );
      expect(groups[0].inside[0].px).toBe(51);
      if (stage === "before") expect(groupContext[0].outside.px).toBe(38);
    }
  } finally {
    await remove();
  }
});

test("region IDs, pair differences and snaps agree on the same screenshot", async () => {
  const { run, remove } = await install();
  try {
    const measured = (...args: string[]) => {
      const result = run(...args);
      expect(result.exitCode).toBe(0);
      return JSON.parse(result.stdout.toString());
    };
    const ids = measured("--mode", "ids", "--out", "nested/review");
    expect(ids.regions[11]).toEqual([12, 307, 709, 602, 797]);
    const pair = measured("--pair", "7,12");
    expect(pair.comparison).toMatchObject({
      from: 7,
      to: 12,
      gap: { x: 0, y: 209 },
      delta: { left: -3, top: 503, centerX: -171.5, centerY: 400 },
    });
    expect(measured("--snap", "310,206").snap).toMatchObject({ x: 307, y: 206, snapX: { offset: 3 } });
    const full = measured("--pair", "12,7", "--full");
    expect(full.comparison.delta.left).toBe(3);
    expect(full.comparison.gap.y).toBe(209);
    expect(full.regions[6].lines).toHaveLength(3);
  } finally {
    await remove();
  }
});

test("an agent can replace grouping suggestions and compare the resulting bounds", async () => {
  const { run, remove } = await install();
  try {
    const standard = run("--mode", "groups", "--pair", "G2,11");
    expect(standard.exitCode).toBe(0);
    const summary = JSON.parse(standard.stdout.toString());
    expect(summary.groupContext).toBeArray();
    expect(summary.comparison).toMatchObject({ from: "G2", to: 11, gap: { x: 0, y: 35 } });
    expect(summary.groups[1]).toMatchObject({ source: "suggested", members: [9, 10] });
    const result = run("--group", "7,9,10", "--group", "11,12,13", "--pair", "G1,G2", "--html");
    expect(result.exitCode).toBe(0);
    const custom = JSON.parse(result.stdout.toString());
    expect(custom.regions).toEqual(summary.regions);
    expect(custom.gaps).toEqual(summary.gaps);
    expect(custom.groups).toHaveLength(2);
    expect(custom.groups[0]).toMatchObject({ id: "G1", source: "specified", members: [7, 9, 10] });
    expect(custom.comparison).toMatchObject({
      from: "G1",
      to: "G2",
      gap: { x: 0, y: 35 },
      delta: { left: -1 },
    });
    expect(JSON.parse(await readFile(custom.files.json, "utf8")).groups[0]).toMatchObject({
      left: 308,
      right: 942,
      top: 206,
      bottom: 538,
    });
  } finally {
    await remove();
  }
});

test("the packaged skill compares the inside and outside of a specified group", async () => {
  const { input, run, remove } = await install();
  try {
    await copyFile("test/fixtures/contact.png", input);
    const result = run("--group", "6,7", "--html");
    expect(result.exitCode).toBe(0);
    const { files, groupContext } = JSON.parse(result.stdout.toString());
    const inside = { axis: "y", from: 6, to: 7, px: 29 };
    expect(groupContext).toEqual([
      { group: "G1", side: "before", inside, outside: { axis: "y", from: 5, to: 6, px: 7 } },
      { group: "G1", side: "after", inside, outside: { axis: "y", from: 7, to: 8, px: 27 } },
    ]);
    expect(JSON.parse(await readFile(files.json, "utf8")).groupContext).toEqual(groupContext);
    const focused = run("--focus", "35,195,536,420", "--group", "3,4");
    expect(focused.exitCode).toBe(0);
    const local = JSON.parse(focused.stdout.toString());
    expect(local.focus).toEqual({ left: 35, top: 195, right: 536, bottom: 420 });
    expect(local.regions[2]).toEqual([3, 57, 287, 164, 299]);
    expect(local.groupContext[0]).toMatchObject({
      inside: { from: 3, to: 4, px: 29 },
      outside: { from: 2, to: 3, px: 7 },
    });
    expect(JSON.parse(await readFile(local.files.json, "utf8")).focus).toEqual(local.focus);
  } finally {
    await remove();
  }
});

test("invalid inputs and conflicting options leave the screenshot untouched", async () => {
  const { dir, input, run, remove } = await install();
  try {
    await link(input, join(dir, "alias.png"));
    for (const args of [
      ["--out", "alias"],
      ["--out", ""],
      ["--pair", "7,7"],
      ["--pair", "7,100"],
      ["--pair", "G1,G999"],
      ["--group", "7"],
      ["--group", "1,1"],
      ["--group", "1,2", "--group", "2,3"],
      ["--group", "1,999"],
      ["--group", "1,,2"],
      ["--focus", "1,2,3"],
      ["--focus", "1,2,3,4,5"],
      ["--focus", "1,,3,4"],
      ["--focus", "1,0,9.5,12"],
      ["--focus", "1,0,9999,12"],
      ["--pair", "1,2", "--snap", "5,5"],
      ["--mode", "grid", "--grid", "0"],
      ["--out", input.slice(0, -4)],
    ])
      expect(run(...args).exitCode).not.toBe(0);
    expect(await readFile(input)).toEqual(await readFile("example/zero-hops.png"));
    await writeFile(input, "bad image");
    expect(run().stderr.toString()).toContain("Expected a PNG");
  } finally {
    await remove();
  }
});
