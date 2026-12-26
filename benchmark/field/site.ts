import type { Page } from "playwright-core";
import { resolve, sep } from "node:path";

// Serve an already built tree directly to this page. Block telemetry and remote requests.
export async function localPage(page: Page, directory: string, route: string) {
  const base = resolve(directory);
  const domain = "https://local.invalid";
  await page.route("**/*", async request => {
    const url = new URL(request.request().url());
    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return request.abort();
    }
    // The static build's srcset uses a CDN transform. Serve the original local artwork offline.
    const local = pathname.replace(/^\/cdn-cgi\/image\/[^/]+\//, "/");
    const path = resolve(base, "." + local + (local.endsWith("/") ? "index.html" : ""));
    if (url.origin !== domain || !path.startsWith(base + sep) || !(await Bun.file(path).exists()))
      return request.abort();
    await request.fulfill({ path });
  });
  await page.goto(domain + route, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
}

export async function focus(page: Page, selector: string, offset = 48, index = 0) {
  await page
    .locator(selector)
    .nth(index)
    .evaluate((element, dy) => {
      scrollTo({ top: window.scrollY + element.getBoundingClientRect().top - dy, behavior: "instant" });
    }, offset);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter(img => img.getBoundingClientRect().top < innerHeight && img.getBoundingClientRect().bottom >= 0)
        .map(img => img.decode()),
    );
  });
}
