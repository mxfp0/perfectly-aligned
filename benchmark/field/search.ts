import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import type { PeerGroup, Scenario } from "./types.ts";
import { captureTime, responseFor, timestamp } from "./search/fixture";

const origin = "https://atlas-search.test";
const appDir = fileURLToPath(new URL("../../dist/field-search/app", import.meta.url));

async function open(page: Page, path: string, ready: string) {
  if (!(await Bun.file(resolve(appDir, "index.html")).exists())) {
    throw new Error("Build the offline Meilisearch UI fixture using benchmark/field/search/README.md");
  }
  await page.clock.setFixedTime(new Date(captureTime));
  await page.addInitScript(
    ({ host, updatedTime }) => {
      localStorage.setItem(
        "meilisearch-ui-store",
        JSON.stringify({
          version: 5,
          state: {
            language: "en",
            instances: [{ id: 1, name: "Atlas Archive", host, apiKey: "fixture-key", updatedTime }],
          },
        }),
      );
    },
    { host: `${origin}/api`, updatedTime: timestamp },
  );

  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) {
      const method = request.method();
      const searchRequest = method === "POST" ? request.postDataJSON() : undefined;
      const json = responseFor(url.pathname.slice(4), method, url.searchParams, searchRequest);
      return json === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ json });
    }
    const relativeAsset = request.isNavigationRequest() ? "index.html" : `.${url.pathname}`;
    const asset = resolve(appDir, relativeAsset);
    return asset.startsWith(`${appDir}${sep}`) && (await Bun.file(asset).exists())
      ? route.fulfill({ path: asset })
      : route.abort();
  });

  await page.goto(`${origin}/ins/1${path}`);
  await page.locator(ready).first().waitFor({ state: "visible" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
}

const scenario = (
  name: string,
  path: string,
  ready: string,
  groups: PeerGroup[],
  width = 1440,
  height = 900,
): Scenario => ({ name, width, height, open: page => open(page, path, ready), groups });

const indexCards = 'main .grid:has(> div > a[href*="/index/"]) > div';
const tableRows = ".semi-table-tbody tr";
const resultCards = ".grid.grid-cols-3 > div";

export const search: Scenario[] = [
  scenario(
    "Search administration indexes",
    "",
    'a[href$="/index/resources"]',
    [
      { label: "First column index names", selector: `${indexCards}:nth-child(3n+1) > a > div`, axis: "x" },
      {
        label: "Middle column document counts",
        selector: `${indexCards}:nth-child(3n+2) .semi-tag`,
        axis: "x",
      },
      {
        label: "Last column settings buttons",
        selector: `${indexCards}:nth-child(3n) button.semi-button-warning`,
        axis: "x",
      },
    ],
    1440,
    960,
  ),
  scenario(
    "Search administration task history",
    "/tasks",
    tableRows,
    [
      { label: "Task index links", selector: `${tableRows} td:nth-child(2) > a`, axis: "x" },
      { label: "Task started times", selector: `${tableRows} td:nth-child(7) > div`, axis: "x" },
      { label: "Task detail buttons", selector: `${tableRows} td:last-child button`, axis: "x" },
    ],
    1560,
    1060,
  ),
  scenario(
    "Search administration API keys",
    "/keys",
    tableRows,
    [
      { label: "Key index tags", selector: `${tableRows} td:nth-child(3) .semi-tag`, axis: "x" },
      { label: "Key permission tags", selector: `${tableRows} td:nth-child(4) .semi-tag`, axis: "x" },
      { label: "Key edit buttons", selector: `${tableRows} td:last-child button:nth-child(2)`, axis: "x" },
    ],
    1560,
  ),
  scenario(
    "Search catalog document grid",
    "/index/catalog/documents?listType=grid",
    '.grid.grid-cols-3:has(> div:last-child .semi-tag[aria-label="Tag: FL"])',
    [
      {
        label: "First row document IDs",
        selector: `${resultCards}:nth-child(-n+4) tr:first-child td .cursor-pointer`,
        axis: "y",
        edge: "center",
      },
      {
        label: "Second row ID labels",
        selector: `${resultCards}:nth-child(n+5):nth-child(-n+8) tr:first-child th p`,
        axis: "y",
        edge: "center",
      },
      {
        label: "Third row document IDs",
        selector: `${resultCards}:nth-child(n+9):nth-child(-n+12) tr:first-child td .cursor-pointer`,
        axis: "y",
        edge: "center",
      },
    ],
    1440,
    1160,
  ),
  scenario(
    "Search catalog filtered document table",
    "/index/catalog/documents?listType=table&filter=format%20%3D%20%22PDF%22",
    '.semi-table-row-head:has(.semi-tag[aria-label="Tag: ST"])',
    [
      {
        label: "Document field headers",
        selector: ".semi-table-row-head > div > p",
        axis: "y",
        edge: "center",
      },
      { label: "Document update buttons", selector: "div[role=row] .arco-btn-status-warning", axis: "x" },
    ],
    1600,
    710,
  ),
  scenario(
    "Search catalog settings editor",
    "/index/catalog/setting",
    '.cm-line:has-text("searchableAttributes")',
    [
      {
        label: "Index navigation labels",
        selector: ".grid-cols-5 > div:first-child > div.flex-col > a button > div > div:last-child",
        axis: "x",
      },
      {
        label: "JSON editor line numbers",
        selector: ".cm-lineNumbers > .cm-gutterElement:nth-child(n+9):nth-child(-n+18)",
        axis: "x",
        edge: "end",
      },
    ],
  ),
];
