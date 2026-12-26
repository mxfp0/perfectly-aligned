import type { Page } from "playwright-core";
import { localPage } from "./site";
import type { Scenario, PeerGroup } from "./types";

function runner(
  name: string,
  width: number,
  height: number,
  groups: PeerGroup[],
  action?: (p: Page) => Promise<void>,
): Scenario {
  return {
    name,
    width,
    height,
    groups,
    async open(page) {
      await localPage(page, "dist/field-report/playwright-report", "/index.html");
      await page.locator(".test-file-title").first().waitFor();
      if (action) await action(page);
      await page.mouse.move(1, 1);
    },
  };
}
const labels: PeerGroup = { label: "Test status filter labels", selector: ".subnav-item-label", axis: "y" };
const counters: PeerGroup = { label: "Status count pills", selector: ".subnav-item .counter", axis: "y" };
const paths: PeerGroup = { label: "Source file paths", selector: ".test-file-path", axis: "x" };
const titles: PeerGroup = { label: "Test titles", selector: ".test-file-title", axis: "x" };
const durations: PeerGroup = {
  label: "Test durations",
  selector: ".test-file-test > .hbox > span:last-child",
  axis: "x",
  edge: "end",
};
const icons: PeerGroup = {
  label: "Test result icons",
  selector: ".test-file-test-status-icon > svg",
  axis: "x",
};
const steps: PeerGroup[] = [
  { label: "Step names", selector: ".step-title-text", axis: "x" },
  { label: "Step pass icons", selector: ".step-title-container > svg", axis: "x" },
  { label: "Waterfall tracks", selector: ".step-waterfall", axis: "x" },
  { label: "Step durations", selector: ".step-duration", axis: "x", edge: "end" },
];
export const runnerViews: Scenario[] = [
  runner("Test overview", 1380, 925, [labels, titles, paths, durations]),
  runner("Metadata and environment", 1190, 850, [icons, counters, paths], p =>
    p.locator(".metadata-toggle").click(),
  ),
  runner("Failed checks", 1140, 825, [icons, durations, labels], async p => {
    await p.locator(".subnav-item-label", { hasText: "Failed" }).click();
    await p.locator(".test-file-test-outcome-expected").first().waitFor({ state: "detached" });
  }),
  runner("Slowest tests", 1260, 850, [counters, titles, durations], p =>
    p.locator("a.subnav-item").last().click(),
  ),
  runner("Passing test detail", 1120, 940, [labels, ...steps], async p => {
    await p.locator(".test-file-test-outcome-expected .test-file-title").first().click();
    await p.locator(".step-duration").first().waitFor();
  }),
  runner("Failed test detail", 1050, 795, steps, async p => {
    await p.locator(".test-file-test-outcome-unexpected .test-file-title").first().click();
    await p.locator(".step-title-text").first().waitFor();
    await p.evaluate(() => scrollBy(0, document.documentElement.scrollHeight));
  }),
];
