import type { Page } from "playwright-core";
import type { PeerGroup, Scenario } from "./types";
import { focus, localPage } from "./site";
import { dirname } from "node:path";
import { execFileSync } from "node:child_process";

function docView(
  name: string,
  route: string,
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
      const root =
        process.env.RUSTDOC_HTML ??
        dirname(execFileSync("rustup", ["doc", "--path"], { encoding: "utf8" }).trim());
      await localPage(page, root, route);
      if (action) await action(page);
    },
  };
}
const sidebar: PeerGroup = {
  label: "Sidebar links within the same level",
  selector: ".sidebar-elems ul.block > li:not(:has(ul))",
  axis: "x",
};
const toolbar: PeerGroup = { label: "Toolbar labels", selector: "rustdoc-toolbar .label", axis: "y" };
export const docs: Scenario[] = [
  docView(
    "Standard library",
    "/std/index.html",
    1315,
    900,
    [
      { label: "Primitive type names", selector: "dt > a.primitive", axis: "x" },
      { label: "Primitive descriptions", selector: "dt:has(>a.primitive)+dd", axis: "x" },
      sidebar,
    ],
    page => focus(page, "dt > a.primitive", 112),
  ),
  docView("Rust all items", "/std/all.html", 1130, 815, [
    sidebar,
    toolbar,
    { label: "Main item names", selector: "ul.all-items>li>a", axis: "x" },
  ]),
  docView(
    "Iterator search",
    "/std/index.html",
    1330,
    790,
    [
      { label: "Result type labels", selector: ".search-results.active .typename", axis: "x" },
      { label: "Result paths", selector: ".search-results.active .path", axis: "x" },
      { label: "Result descriptions", selector: ".search-results.active .desc:not(:empty)", axis: "x" },
    ],
    async page => {
      await page.keyboard.press("s");
      await page.keyboard.type("iterator");
      await page.locator(".search-results.active .path").nth(6).waitFor();
      await page.keyboard.press("Tab");
      await page.getByText("In Parameters", { exact: false }).first().waitFor();
      await page.waitForTimeout(800);
    },
  ),
  docView(
    "Vector methods",
    "/std/vec/struct.Vec.html",
    1220,
    910,
    [
      { label: "Method signatures", selector: "section.method > h4.code-header", axis: "x" },
      { label: "Method source links", selector: "section.method .rightside > .src", axis: "x", edge: "end" },
      sidebar,
    ],
    async page => {
      await page.keyboard.press("-");
      await focus(page, "#implementations", 50);
    },
  ),
  docView("Rust book", "/book/ch01-01-installation.html", 1290, 900, [
    {
      label: "Section navigation links within Installation",
      selector: ".on-this-page ol ol > li > .chapter-link-wrapper > a",
      axis: "x",
    },
    {
      label: "Chapter navigation links in the sidebar at depth two",
      selector: ".chapter>li>ol>li>.chapter-link-wrapper",
      axis: "x",
    },
    { label: "Top menu icons", selector: ".menu-bar .fa-svg > svg", axis: "y" },
  ]),
  docView("Source browser", "/src/core/option.rs.html", 1180, 800, [
    { label: "Source line numbers", selector: "pre code a[id]", axis: "x", edge: "end" },
    toolbar,
  ]),
];
