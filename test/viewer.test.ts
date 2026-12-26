import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

test("offline HTML inspector supports modes, pair selection, drag ruler, escape and focus badge", async () => {
  const dir = await mkdtemp(join(tmpdir(), "viewer-e2e-"));
  const prefix = join(dir, "contact.review");
  try {
    const cli = Bun.spawnSync([
      "node",
      "skills/perfectly-aligned/scripts/measure.cjs",
      "test/fixtures/contact.png",
      "--focus",
      "35,195,536,420",
      "--mode",
      "groups",
      "--group",
      "3,4",
      "--html",
      "--out",
      prefix,
    ]);
    expect(cli.exitCode).toBe(0);

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
      const errors: string[] = [];
      page.on("pageerror", err => errors.push(err.message));
      await page.goto(pathToFileURL(prefix + ".html").href, { waitUntil: "load" });

      // Starts in Groups mode with focus metadata and SVG overlay.
      expect(await page.locator('[data-mode="groups"]').getAttribute("aria-pressed")).toBe("true");
      expect(await page.locator("#size").textContent()).toContain("Focus 35,195 to 536,420");
      expect(await page.locator("#layer svg").count()).toBe(1);

      // Focus badge stays visible even at mobile width (<= 761px).
      await page.setViewportSize({ width: 375, height: 800 });
      expect(await page.locator("#size").isVisible()).toBe(true);
      await page.setViewportSize({ width: 1000, height: 900 });

      // Switch to IDs mode and click two regions to verify pair selection and comparison readout.
      await page.click('[data-mode="ids"]');
      expect(await page.locator('[data-mode="ids"]').getAttribute("aria-pressed")).toBe("true");
      const box = await page.locator("#stage").boundingBox();
      expect(box).not.toBeNull();
      const { layout } = await page.evaluate(() => window.initial);
      const clickRegion = async (r: { left: number; top: number; right: number; bottom: number }) => {
        const cx = ((r.left + r.right) / 2 / layout.width) * box!.width;
        const cy = ((r.top + r.bottom) / 2 / layout.height) * box!.height;
        await page.mouse.click(box!.x + cx, box!.y + cy);
      };
      await clickRegion(layout.regions[2]!);
      expect(await page.locator("#status").textContent()).toContain("#3");
      await clickRegion(layout.regions[3]!);
      expect(await page.locator("#status").textContent()).toContain("#3 → #4");
      expect(await page.locator("#status").textContent()).toContain("Vertical gap 29 px");
      await page.keyboard.press("Escape");
      expect(await page.locator("#clear").isHidden()).toBe(true);

      // Switch to Boxes mode and drag a ruler across the stage.
      await page.click('[data-mode="boxes"]');
      expect(await page.locator('[data-mode="boxes"]').getAttribute("aria-pressed")).toBe("true");
      await page.mouse.move(box!.x + 40, box!.y + 40);
      await page.mouse.down();
      await page.mouse.move(box!.x + 180, box!.y + 140, { steps: 4 });
      await page.mouse.up();
      expect(await page.locator("#status").textContent()).toContain("Horizontal");
      expect(await page.locator("#clear").isHidden()).toBe(false);

      // Escape clears the active ruler.
      await page.keyboard.press("Escape");
      expect(await page.locator("#clear").isHidden()).toBe(true);

      // JSON export triggers a Blob download using the input filename stem.
      const downloadPromise = page.waitForEvent("download");
      await page.click("#json");
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe("contact.guides.json");

      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
