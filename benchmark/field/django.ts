import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import type { Scenario } from "./types";

const assets = new URL("../../dist/field-django/", import.meta.url);
const assetsDir = resolve(fileURLToPath(assets));
const fixtureOrigin = "https://django-fixture.invalid";

function render(name: string, url: string, colorScheme: "light" | "dark" = "light") {
  return async (page: Page) => {
    const html = Bun.file(new URL(`${name}.html`, assets));
    if (!(await html.exists())) {
      throw new Error("Run uv run --script benchmark/field/django/prepare.py to render the Django fixtures.");
    }

    await page.emulateMedia({ colorScheme });
    await page.route("**/*", async route => {
      const request = new URL(route.request().url());
      if (request.origin !== fixtureOrigin) {
        await route.abort();
      } else if (request.pathname === url) {
        await route.fulfill({ contentType: "text/html; charset=utf-8", body: await html.text() });
      } else if (request.pathname === "/admin/jsi18n/") {
        await route.fulfill({ path: fileURLToPath(new URL("jsi18n.js", assets)) });
      } else if (request.pathname.startsWith("/static/")) {
        const target = resolve(assetsDir, "." + request.pathname);
        if (!target.startsWith(assetsDir + sep) || !(await Bun.file(target).exists())) {
          await route.abort();
        } else {
          await route.fulfill({ path: target });
        }
      } else {
        await route.abort();
      }
    });
    await page.goto(new URL(url, fixtureOrigin).href, { waitUntil: "load" });
  };
}

export const django: Scenario[] = [
  {
    name: "django-dashboard",
    width: 1180,
    height: 840,
    open: render("dashboard", "/admin/"),
    groups: [
      { label: "Bookstore model links", selector: "#content-main .app-django th a", axis: "x" },
      { label: "Dashboard add links", selector: "#content-main .app-django .addlink", axis: "x" },
      { label: "Recent activity links", selector: "#recent-actions-module .actionlist li > a", axis: "x" },
    ],
  },
  {
    name: "django-inventory",
    width: 1400,
    height: 1040,
    open: render("inventory", "/admin/django/book/"),
    groups: [
      {
        label: "Inventory title links",
        selector: "#result_list tbody tr:nth-child(-n+14) .field-title a",
        axis: "x",
      },
      { label: "Inventory column labels", selector: "#result_list thead th .text a", axis: "y" },
      {
        label: "Category filter options",
        selector: "#changelist-filter details:nth-of-type(2) li:not(.selected) a",
        axis: "x",
      },
      {
        label: "Inventory row checkboxes",
        selector: "#result_list tbody tr:nth-child(-n+14) .action-select",
        axis: "x",
      },
    ],
  },
  {
    name: "django-purchase-order",
    width: 1380,
    height: 1340,
    open: render("order", "/admin/django/purchaseorder/1/change/"),
    groups: [
      {
        label: "Line-item quantities",
        selector: ".inline-related tr.has_original .field-ordered input",
        axis: "x",
      },
      {
        label: "Line-item book selectors",
        selector: ".inline-related tr.has_original .field-book select",
        axis: "x",
      },
      {
        label: "First line-item fields",
        selector: "tr#orderline_set-0 select, tr#orderline_set-0 input[type=number]",
        axis: "y",
      },
    ],
  },
  {
    name: "django-publisher-form",
    width: 1060,
    height: 1010,
    open: render("publisher", "/admin/django/publisher/1/change/"),
    groups: [
      { label: "Account inputs", selector: "#publisher_form fieldset:nth-of-type(1) input", axis: "x" },
      { label: "Mailing address inputs", selector: "#publisher_form fieldset:nth-of-type(2) input", axis: "x" },
      { label: "Publisher form labels", selector: "#publisher_form fieldset:nth-of-type(2) label", axis: "x" },
    ],
  },
  {
    name: "django-dark-audit",
    width: 1024,
    height: 840,
    open: render("history", "/admin/django/purchaseorder/1/history/", "dark"),
    groups: [
      {
        label: "Change history timestamps",
        selector: "#change-history tbody tr:nth-child(-n+10) > th",
        axis: "x",
      },
      {
        label: "Change history accounts",
        selector: "#change-history tbody tr:nth-child(-n+10) > td:nth-child(2)",
        axis: "x",
      },
      { label: "Audit sidebar add links", selector: "#nav-sidebar .app-django .addlink", axis: "x" },
    ],
  },
  {
    name: "django-deletion-review",
    width: 980,
    height: 780,
    open: render("delete", "/admin/django/publisher/1/delete/"),
    groups: [
      { label: "Related book links", selector: "#deleted-objects > li > ul > li > a", axis: "x" },
      { label: "Review sidebar model links", selector: "#nav-sidebar .app-django th a", axis: "x" },
      { label: "Review sidebar add links", selector: "#nav-sidebar .app-django .addlink", axis: "x" },
    ],
  },
];
