import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

// Exercise the published HTML reporter. The underlying test data is fictitious.
const root = resolve("dist/field-report");
await mkdir(root, { recursive: true });
await writeFile(
  join(root, "package.json"),
  JSON.stringify({ private: true, dependencies: { "@playwright/test": "1.64.1" } }),
);
const install = Bun.spawn(["bun", "install", "--ignore-scripts"], {
  cwd: root,
  stdout: "inherit",
  stderr: "inherit",
});
if ((await install.exited) !== 0) throw Error("Install failed");
await writeFile(
  join(root, "playwright.config.cjs"),
  `module.exports = {
  testDir: './specs', testMatch: '**/*.scenario.js', reporter:[['./timing.cjs'], ['html',{open:'never'}]],
  workers:2, retries:1, projects:[{name:'desktop'},{name:'mobile'}],
  metadata: {environment:'Staging', build:'187.6',branch:'shipping-calculator'}
};`,
);
await writeFile(
  join(root, "timing.cjs"),
  `module.exports = class {
  onTestEnd(test, result) {
    result.duration = 20 + 7 * test.title.length + (test.title.charCodeAt(0)%4) * 452;
    result.startTime = new Date('2026-03-19T10:00:00Z');
    result.steps.forEach((s,i)=>s.duration=i*12+7);
  }
  onEnd(result) {
    result.startTime=new Date('2026-03-19T10:00:00Z');
    result.duration=12700;
  }
};`,
);
const suites = {
  checkout: [
    "Accept a postal code",
    "Change delivery address",
    "Calculate shipping tax",
    "Decline a duplicate charge",
    "Redeem an offer",
    "Swap payment methods",
    "Remember the chosen carrier",
    "Refund an order",
  ],
  catalogue: [
    "Browse collections",
    "Search by keyword",
    "Filter by price",
    "Open product details",
    "Compare two products",
    "Preview all colourways",
    "Select a size",
  ],
  account: [
    "Request an invite",
    "Activate new account",
    "Update the billing contact",
    "Manage notification settings",
    "Switch between shops",
    "Load the previous session",
    "Sign out of all devices",
  ],
  warehouse: [
    "Add a supplier",
    "Confirm stock levels",
    "List outgoing parcels",
    "Process returns",
    "Print a delivery slip",
    "Restore an archived SKU",
    "Transfer inventory between locations",
  ],
  support: [
    "Create a ticket",
    "Add a private note",
    "Cancel a shipment",
    "Assign a support agent",
    "Mark resolved",
    "Find related orders",
    "Close the customer record",
  ],
};
const specs = join(root, "specs");
await mkdir(specs, { recursive: true });
for (const [i, [name, titles]] of Object.entries(suites).entries()) {
  const tests = titles
    .map(
      (
        title,
        j,
      ) => `test(${JSON.stringify(title)}, { tag: ['@${j % 2 ? "critical" : "smoke"}','@${name}'] }, async ({}, info) => {
  ${j === 5 ? "test.skip();" : ""}
  ${["Choose a shop", "Load the basket", "Select delivery", "Check the stock", "Review details", "Save and continue", "Read confirmation"].map(s => `await test.step('${s}', async () => {});`).join("\n  ")}
  expect(${j === 2 ? "'Pending'" : j === 4 ? "info.retry ? 'Complete' : 'Review'" : "'Complete'"}).toBe('Complete');
});`,
    )
    .join("\n\n");
  await writeFile(
    join(specs, `${i + 1}-${name}.scenario.js`),
    "const { test, expect } = require('@playwright/test');\n" + tests + "\n",
  );
}
const run = Bun.spawn(["node", "node_modules/@playwright/test/cli.js", "test"], {
  cwd: root,
  stdout: "inherit",
  stderr: "inherit",
  env: { ...process.env, CI: "", PLAYWRIGHT_HTML_OPEN: "never" },
});
// Fixed failed, flaky and skipped tests populate different filters.
if ((await run.exited) !== 1 || !(await Bun.file(join(root, "playwright-report/index.html")).exists()))
  throw Error("Report missing or unexpected status");
