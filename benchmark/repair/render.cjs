const { readFile, mkdir, writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const { chromium } = require("playwright-core");

const views = [
  { name: "wide", width: 1140, height: 760, scale: 1 },
  { name: "phone", width: 390, height: 780, scale: 2 },
];

async function render(browser, pageHtml, stylesheet, output, sizes = views) {
  await mkdir(output, { recursive: true });
  const result = {};
  for (const { name, width, height, scale } of sizes) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    try {
      await page.setContent(pageHtml);
      await page.addStyleTag({ content: stylesheet });
      const boxes = await page.evaluate(async () => {
        await document.fonts.ready;
        return Array.from(document.querySelectorAll("body *"), element => {
          const { left, top, right, bottom } = element.getBoundingClientRect();
          return [element.localName, element.className, left, top, right, bottom];
        });
      });
      if (boxes.some(([, , left, , right]) => left < 0 || right > width))
        throw new Error("Page overflow at " + name);
      await page.screenshot({ path: join(output, name + ".png"), fullPage: true });
      result[name] = { width, height, scale, boxes };
    } finally {
      await page.close();
    }
  }
  await writeFile(join(output, "layout.json"), JSON.stringify(result, null, 2) + "\n");
  return result;
}

async function main() {
  const page = await readFile("page.html", "utf8");
  const theme = await readFile("theme.css", "utf8");
  const browser = await chromium.launch();
  try {
    await render(browser, page, theme, "current");
    console.log("Saved current/wide.png, current/phone.png and current/layout.json. Box edges use CSS pixels.");
  } finally {
    await browser.close();
  }
}

if (require.main === module)
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
module.exports = { render, views };
