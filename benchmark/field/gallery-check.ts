import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import assert from "node:assert/strict";

const [folder, save] = process.argv.slice(2);
if (!folder) throw Error("bun benchmark/field/gallery-check.ts GALLERY [SCREENSHOT_DIR]");
const browser = await chromium.launch();
const failed: string[] = [];
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  page.on("pageerror", err => failed.push(err.message));
  page.on("requestfailed", req => {
    if (req.failure()?.errorText !== "net::ERR_ABORTED") failed.push(req.url());
  });
  await page.goto(pathToFileURL(join(folder, "index.html")).href);
  const loaded = () =>
    page.locator("#image").evaluate(async img => {
      await (img as HTMLImageElement).decode();
    });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await loaded();
  for (const width of [1280, 790, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert(await fits(), "Horizontal overflow at " + width);
    if (save) await page.screenshot({ path: join(save, "layout-" + width + ".png") });
  }
  await page.setViewportSize({ width: 1060, height: 800 });
  const click = async (id: string, k: string) => page.locator(`#${id} [data-key="${k}"]`).click();
  for (const m of ["sol", "luna"]) {
    await click("models", m);
    for (const arm of ["vision", "plain", "v4", "focus", "v5"]) {
      await click("board", arm);
      assert.equal(await page.locator("#board [aria-pressed=true]").count(), 1);
      assert(await fits());
    }
  }
  for (const layer of ["screen", "clean", "guides", "boxes", "marked"]) {
    await click("layers", layer);
    await loaded();
  }
  const filters = await page
    .locator("#filter option")
    .evaluateAll(items => items.map(o => (o as HTMLOptionElement).value));
  for (const f of filters) {
    await page.locator("#filter").selectOption(f);
    if (await page.locator("#zero").isVisible()) await page.locator("#reset").click();
    await loaded();
  }
  await page.locator("#filter").selectOption("all");
  for (const split of await page.locator("#splits button").all()) {
    await split.click();
    assert.equal(await page.locator("#which option").count(), 36);
    await page.evaluate(() => {
      const buttons = (id: string) => document.querySelectorAll<HTMLButtonElement>("#" + id + " button");
      const select = document.querySelector<HTMLSelectElement>("#which")!;
      for (const model of buttons("models")) {
        model.click();
        for (const arm of buttons("board")) {
          arm.click();
          let exact = 0;
          for (const option of select.options) {
            select.value = option.value;
            select.dispatchEvent(new Event("change"));
            const review = document.querySelector<HTMLElement>("#review")!;
            if (!document.querySelector("#size")!.textContent!.includes(option.value))
              throw Error("Stale screenshot " + option.value);
            if (review.querySelector(".status")?.textContent === "Exact page") exact++;
            if (review.querySelectorAll(".item strong").length !== document.querySelectorAll(".pin").length)
              throw Error("Missing proposal marker on " + option.value);
          }
          if (arm.querySelector(".bar b")?.textContent !== exact + "/36")
            throw Error("Inconsistent exact count for " + arm.dataset.key);
        }
      }
    });
    for (let i = 0; i < 36; i++) {
      await page.locator("#which").selectOption({ index: i });
      await loaded();
      assert(await fits());
    }
  }
  await page.locator("#which").selectOption("40212373");
  await loaded();
  await page.locator("aside .item").first().click();
  assert.equal(await page.locator("#zoom [aria-pressed=true]").innerText(), "2×");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#zoom [aria-pressed=true]").innerText(), "Fit");
  await page.locator("#next").click();
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("#which").inputValue(), "40212373");
  assert.deepEqual(failed, []);
  console.log("Verified screenshot navigation, controls, zoom and responsive layout.");
} finally {
  await browser.close();
}
