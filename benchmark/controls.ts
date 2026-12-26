import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type { Box } from "../src/geometry";
import type { Case, Move } from "./cases";
import { suites, type Suite } from "./suites";

// Auxiliary inventory for diagnosing stray boxes. This never contributes to a Sol score.
function inventory({ item, dx, dy, scale }: Move & { scale: number }) {
  const target = document.querySelectorAll<HTMLElement>("[data-item]")[item - 1];
  if (target) target.style.transform = `translate(${-dx / scale}px,${-dy / scale}px)`;
  function bounds(el: Element) {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left: left * scale, top: top * scale, right: right * scale, bottom: bottom * scale };
  }
  const hasBorder = (style: CSSStyleDeclaration) =>
    [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].some(
      width => Number.parseFloat(width) > 0,
    );
  const controls = Array.from(document.querySelectorAll("div")).filter(el => {
    const style = getComputedStyle(el);
    return style.backgroundColor !== "rgba(0, 0, 0, 0)" || hasBorder(style);
  });
  return {
    targets: Array.from(document.querySelectorAll("[data-item]"), bounds),
    controls: controls.map(bounds),
  };
}

async function main() {
  const [source = "dist/benchmark", split = "dev"] = process.argv.slice(2);
  assert(["dev", "holdout"].includes(split));
  const {
    cases,
    suite,
    browser: version,
  }: { cases: Case[]; suite?: Suite; browser: string } = await Bun.file(join(source, "manifest.json")).json();
  const { scene: render, totalFamilies } = suites[suite ?? "S1"];
  const indices = new Map(Array.from({ length: totalFamilies }, (_, i) => [render(i, 0).family, i]));
  const browser = await chromium.launch();
  const result: Record<string, Box[]> = {};
  try {
    assert.equal(browser.version(), version);
    const pagesByScale = new Map<number, Awaited<ReturnType<typeof browser.newPage>>>();
    for (const c of cases.filter(c => c.split === split)) {
      let page = pagesByScale.get(c.scale);
      if (!page) {
        page = await browser.newPage({ deviceScaleFactor: c.scale });
        pagesByScale.set(c.scale, page);
      }
      const { width, height, html } = render(indices.get(c.family)!, c.variant);
      await page.setViewportSize({ width, height });
      await page.setContent(html);
      const { targets, controls } = await page.evaluate(inventory, { ...c.solution, scale: c.scale });
      assert.deepEqual(targets, c.targets);
      result[c.id] = controls.filter(
        r =>
          r.right - r.left >= 12 &&
          r.bottom - r.top >= 12 &&
          r.right - r.left < c.width &&
          r.bottom - r.top < c.height,
      );
    }
    const path = join(source, "controls-" + split + ".json");
    await Bun.write(path, JSON.stringify(result));
    console.log(Object.keys(result).length, "screens inventoried in", path);
  } finally {
    await browser.close();
  }
}

if (import.meta.main) await main();
