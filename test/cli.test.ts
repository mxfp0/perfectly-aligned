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
      ["--snap", "9999,100"],
      ["--snap", "30,"],
    ] as const) {
      const result = run("example/zero-hops.png", option, value, "--out", out);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr.toString()).toContain(option);
    }
    expect(await Bun.file(out + ".png").exists()).toBeFalse();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
