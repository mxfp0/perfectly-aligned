import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const run = (...args: string[]) => Bun.spawnSync([process.execPath, "src/cli.ts", ...args]);

test("CLI exports a snapped PNG, the same report to JSON and stdout, and a portable viewer", async () => {
  const dir = await mkdtemp(join(tmpdir(), "perfectly-aligned-"));
  const out = join(dir, "nested", "demo");
  try {
    const result = run("example/zero-hops.png", "--snap", "310,206", "--html", "--out", out);
    expect(result.exitCode).toBe(0);
    const report = JSON.parse(result.stdout.toString());
    expect(report.selection.point).toMatchObject({ x: 307, y: 206, snapX: { offset: 3 } });
    expect(await Bun.file(out + ".json").json()).toEqual(report);
    const image = sharp(out + ".png");
    expect(await image.metadata()).toMatchObject({ width: 2000, height: 1083, format: "png" });
    const pixel = await image.extract({ left: 307, top: 2, width: 1, height: 1 }).raw().toBuffer();
    expect(pixel.readUInt8(1)).toBeGreaterThan(180);
    const html = await Bun.file(out + ".html").text();
    expect(html).toContain('src="data:image/png;base64,');
    expect(html).not.toContain("__SCRIPT__");
    expect(html).not.toContain("example/zero-hops.png");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("CLI rejects invalid grid and pin coordinates without writing output", async () => {
  const dir = await mkdtemp(join(tmpdir(), "perfectly-aligned-"));
  const out = join(dir, "invalid");
  try {
    for (const [option, value] of [
      ["--grid", "-42"],
      ["--grid", "0x10"],
      ["--snap", "9999,100"],
      ["--snap", "30,"],
    ] as const) {
      const result = run("example/zero-hops.png", option, value, "--out", out);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr.toString()).toContain(option);
    }
    const incompatible = run("example/zero-hops.png", "--mode", "groups", "--snap", "310,206", "--out", out);
    expect(incompatible.exitCode).not.toBe(0);
    expect(incompatible.stderr.toString()).toContain("--snap");
    expect(await Bun.file(out + ".png").exists()).toBeFalse();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("CLI reports version and dense portable summary keeps offsets past region 40 with truncation info", async () => {
  const ver = run("--version");
  expect(ver.exitCode).toBe(0);
  expect(ver.stdout.toString().trim()).toMatch(/^perfectly-aligned \d+\.\d+\.\d+$/);

  const dir = await mkdtemp(join(tmpdir(), "perfectly-aligned-dense-"));
  try {
    // 45 stacked boxes: first 44 at x=40, 45th misaligned at x=43 (+3 px).
    const rects = Array.from({ length: 45 }, (_, i) => {
      const x = i === 44 ? 43 : 40;
      return `<rect x="${x}" y="${10 + i * 24}" width="120" height="14" fill="#111"/>`;
    }).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="1120"><rect width="240" height="1120" fill="#fff"/>${rects}</svg>`;
    const input = join(dir, "dense.png");
    await sharp(Buffer.from(svg)).png().toFile(input);
    const out = Bun.spawnSync(["node", "skills/perfectly-aligned/scripts/measure.cjs", input, "--html", "--out", join(dir, "dense.out")]);
    expect(out.exitCode).toBe(0);
    const summary = JSON.parse(out.stdout.toString());
    expect(summary.regionCount).toBe(45);
    expect(summary.regions).toHaveLength(40);
    expect(summary.truncated.regions).toEqual({ shown: 40, total: 45 });
    const leftGuide = summary.guides.find((g: { edge: string; at: number }) => g.edge === "left" && g.at === 40);
    expect(leftGuide.offsets["45"]).toBe(3);

    // Ensure HTML embeds the unmodified original image (portable draw() does not mutate frame).
    const html = await Bun.file(join(dir, "dense.out.html")).text();
    expect(html).toContain('"stem":"dense"');
    const match = html.match(/src="data:image\/png;base64,([^"]+)"/);
    expect(match).not.toBeNull();
    const embedded = Buffer.from(match![1]!, "base64");
    const { data: orig } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { data: embed } = await sharp(embedded).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(embed.equals(orig)).toBe(true);

    // Reject corrupt IHDR and zero-dimension PNG headers cleanly.
    const badChunk = Buffer.alloc(24);
    Buffer.from("89504e470d0a1a0a", "hex").copy(badChunk, 0);
    badChunk.write("XXXX", 12, "ascii");
    const badChunkPath = join(dir, "bad-ihdr.png");
    await Bun.write(badChunkPath, badChunk);
    expect(
      Bun.spawnSync(["node", "skills/perfectly-aligned/scripts/measure.cjs", badChunkPath]).exitCode,
    ).not.toBe(0);

    const zeroDim = Buffer.alloc(24);
    Buffer.from("89504e470d0a1a0a", "hex").copy(zeroDim, 0);
    zeroDim.write("IHDR", 12, "ascii");
    const zeroDimPath = join(dir, "zero-dim.png");
    await Bun.write(zeroDimPath, zeroDim);
    const zeroRes = Bun.spawnSync(["node", "skills/perfectly-aligned/scripts/measure.cjs", zeroDimPath]);
    expect(zeroRes.exitCode).not.toBe(0);
    expect(zeroRes.stderr.toString()).toContain("non-zero dimensions");

    // Portable rasterizer handles --mode grid --grid 1 and thin vertical outlines cleanly.
    const thinSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#fff"/><rect x="18" y="4" width="1" height="30" fill="#111"/></svg>`;
    const thinPath = join(dir, "thin.png");
    await sharp(Buffer.from(thinSvg)).png().toFile(thinPath);
    expect(
      Bun.spawnSync([
        "node",
        "skills/perfectly-aligned/scripts/measure.cjs",
        thinPath,
        "--mode",
        "grid",
        "--grid",
        "1",
        "--out",
        join(dir, "thin-grid"),
      ]).exitCode,
    ).toBe(0);
    expect(
      Bun.spawnSync([
        "node",
        "skills/perfectly-aligned/scripts/measure.cjs",
        thinPath,
        "--mode",
        "ids",
        "--out",
        join(dir, "thin-ids"),
      ]).exitCode,
    ).toBe(0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
