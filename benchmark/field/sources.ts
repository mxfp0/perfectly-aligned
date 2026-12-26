import type { Scenario } from "./types";
import { django } from "./django";
import { calendar } from "./calendar";
import { search } from "./search";
import { docs } from "./docs";
import { zerohops } from "./zerohops";
import { runnerViews } from "./runner";
import { localPage, focus } from "./site";

export const development = { django, runner: runnerViews, zerohops };
export const confirmation = { calendar, search, docs };
export const pilots: Scenario[] = [
  {
    name: "Muse accuracy",
    width: 1280,
    height: 940,
    groups: [
      { label: "Benchmark labels", selector: ".scores tbody th", axis: "x" },
      { label: "Correct counts", selector: ".scores tbody td:last-child", axis: "x", edge: "end" },
    ],
    async open(page) {
      await localPage(
        page,
        process.env.ZERO_HOPS_DIST ?? "../zerohops/website/dist",
        "/blog/muse-glimmer-rtx-5090/",
      );
      await focus(page, "table.scores", 192);
    },
  },
  {
    name: "Playwright skipped tests",
    width: 1200,
    height: 860,
    groups: [
      { label: "File links", selector: ".test-file-path", axis: "x" },
      { label: "Status badges", selector: ".subnav-item .counter", axis: "y" },
      { label: "Test titles", selector: ".test-file-title", axis: "x" },
    ],
    async open(page) {
      await localPage(page, "dist/field-report/playwright-report", "/index.html");
      await page.locator(".subnav-item-label", { hasText: "Skipped" }).click();
      await page.locator(".test-file-test-outcome-skipped").first().waitFor();
      await page.mouse.move(1, 1);
    },
  },
];
