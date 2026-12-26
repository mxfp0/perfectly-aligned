import { chromium } from "playwright-core";
import { search } from "../search";
import { capture } from "../inject";
import { sha } from "../../cases";
import { digest } from "../protocol";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const [lab, output] = process.argv.slice(2);
if (!lab || !output) throw Error("bun benchmark/field/search/index-control.ts BASE OUTPUT_JSON");
const scene = search[0]!,
  id = "31ca0c60";
const browser = await chromium.launch({ args: ["--disable-partial-raster"] });
try {
  const page = await browser.newPage({
    viewport: { width: scene.width, height: scene.height },
    deviceScaleFactor: 2,
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "light",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const { clean } = await capture(page, scene, 2, id, []);
  assert.equal(sha(clean), await digest(lab + "/corpus/clean/" + id + ".png"));
  const rows = await page.locator('main .grid:has(> div > a[href*="/index/"]) > div').evaluateAll(cards =>
    cards.map(card => ({
      name: card.querySelector("a")?.innerText,
      measurements: [...card.querySelectorAll(".semi-tag,button")].map(b => {
        const r = b.getBoundingClientRect();
        return {
          role: b.matches(".semi-tag") ? "count" : b.matches(".semi-button-warning") ? "settings" : "action",
          // Convert each CSS center to original 2× image pixels.
          x: r.x + r.right,
          y: r.y + r.bottom,
          width: r.width * 2,
          height: r.height * 2,
        };
      }),
    })),
  );
  await writeFile(output, JSON.stringify({ id, sha: sha(clean), rows }, null, 2), { flag: "wx" });
  for (const r of rows) console.log(r.name, r.measurements.map(x => [x.role, x.y].join(" ")).join(" / "));
} finally {
  await browser.close();
}
