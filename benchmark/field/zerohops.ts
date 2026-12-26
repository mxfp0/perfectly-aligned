import type { PeerGroup, Scenario } from "./types";
import { focus, localPage } from "./site";

function article(
  name: string,
  path: string,
  selector: string,
  groups: PeerGroup[],
  width = 1240,
  height = 900,
  offset = 160,
): Scenario {
  return {
    name,
    width,
    height,
    groups,
    async open(page) {
      await localPage(page, process.env.ZERO_HOPS_DIST ?? "../zerohops/website/dist", path);
      await focus(page, selector, offset);
      // Isolate chart labels so their movement does not repaint adjacent antialiased glyphs.
      if (selector === ".pair") await page.addStyleTag({ content: ".pair > strong { will-change: transform }" });
    },
  };
}

const snap = "/blog/omp-snapcompact/";
const muse = "/blog/muse-glimmer-rtx-5090/";

export const zerohops: Scenario[] = [
  article(
    "Recipes directory",
    "/recipes/",
    "li.recipe",
    [
      { label: "Recipe titles", selector: ".recipe-heading h2", axis: "y" },
      { label: "Hardware labels", selector: ".recipe-specs dt:first-of-type", axis: "y" },
      { label: "Get recipe buttons", selector: ".recipe-links a.primary", axis: "y" },
    ],
    1440,
    970,
    490,
  ),
  article(
    "Snapcompact history chart",
    snap,
    ".pair",
    [
      { label: "Log length labels", selector: ".pair > strong", axis: "x" },
      {
        label: "Numeric totals at the ends of the bars",
        selector: ".pair .bar > span:last-child",
        axis: "x",
        edge: "end",
      },
      { label: "Bar tracks", selector: ".pair .track", axis: "x" },
    ],
    1000,
    860,
    195,
  ),
  article(
    "Snapcompact recovery table",
    snap,
    ".benchmark-results:not(.placement)",
    [
      { label: "Log count filters", selector: ".benchmark-results:not(.placement) .choice label", axis: "y" },
      { label: "History row labels", selector: ".benchmark-results:not(.placement) tbody th", axis: "x" },
      {
        label: "Input totals",
        selector: ".benchmark-results:not(.placement) tbody td:last-child",
        axis: "x",
        edge: "end",
      },
    ],
    1130,
    875,
    210,
  ),
  article(
    "Snapcompact retention matrix",
    snap,
    "figure.cycles",
    [
      { label: "Two-frame square clusters", selector: "figure.cycles>div:first-of-type .squares", axis: "y" },
      { label: "80-frame square clusters", selector: "figure.cycles>div:nth-of-type(2) .squares", axis: "y" },
      {
        label: "80-frame round numbers",
        selector: "figure.cycles>div:nth-of-type(2) li>span:last-child",
        axis: "y",
      },
    ],
    905,
    830,
    172,
  ),
  article(
    "Muse request latencies",
    muse,
    ".plot .row",
    [
      { label: "Benchmark names", selector: ".plot .row>span:first-child", axis: "x" },
      { label: "Median latency values", selector: ".plot .row>span:nth-child(3)", axis: "x", edge: "end" },
      { label: "P95 latency values", selector: ".plot .row>span:last-child", axis: "x", edge: "end" },
      { label: "Horizontal time axis labels", selector: ".key .scale>span", axis: "y" },
    ],
    1190,
    960,
    295,
  ),
  article(
    "Muse first token chart",
    muse,
    "figure.recall",
    [
      { label: "Vertical duration tick labels", selector: ".recall .scale > span", axis: "x", edge: "end" },
      { label: "Prompt size labels", selector: ".recall .sample-label", axis: "y" },
    ],
    790,
    880,
    115,
  ),
];
