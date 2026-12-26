import { sha } from "../cases";
import type { Box } from "../../src/geometry";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

type Scene = {
  family: string;
  axis: "x" | "y";
  task: string;
  target: string;
  neighbors: [string, string];
  gaps: [number, number];
  enclosure?: boolean;
  html: string;
};

const viewport = { width: 800, height: 540 };
const scenes: Scene[] = [
  {
    family: "preferences",
    axis: "y",
    task: "Which email setting does the explanatory note describe?",
    target: "Used for account notices",
    neighbors: ["Billing email", "Recovery email"],
    gaps: [5, 23],
    html: `
      <header><b>Cedar</b><span>Workspace settings</span><i>LM</i></header>
      <aside><small>WORKSPACE</small><p>Overview</p><p class="selected">Preferences</p><p>Members</p><p>Security</p></aside>
      <main>
        <div class="page-title"><h1>Preferences</h1><p>Manage your workspace details.</p></div>
        <section data-panel>
          <div class="inset"><h2>Notifications</h2><p>Choose where Cedar sends email.</p></div>
          <div class="field">studio@cedar.example</div>
          {{focus}}
          <footer><span>Changes apply to this workspace.</span><button>Save changes</button></footer>
        </section>
      </main>`,
  },
  {
    family: "calendar",
    axis: "y",
    task: "Which event does the time and room belong to?",
    target: "14:30 · Studio B",
    neighbors: ["Design critique", "Release review"],
    gaps: [10, 16],
    enclosure: true,
    html: `
      <header><b>Interval</b><span>Product calendar</span><i>AN</i></header>
      <aside><small>CALENDARS</small><p class="selected">Product team</p><p>Operations</p><p>Offsites</p></aside>
      <main>
        <div class="page-title"><h1>Thursday, April 23</h1><p>3 upcoming events</p></div>
        <section data-panel>
          <div class="inset"><small>AFTERNOON</small><h2>Team agenda</h2></div>
          {{focus}}
          <div class="time">14:00</div><div class="rail"></div>
          <div class="event">Office hours<span>17:00 · Remote</span></div>
          <footer><span>Times shown in your local timezone</span><button>Open week</button></footer>
        </section>
      </main>`,
  },
  {
    family: "canvas",
    axis: "x",
    task: "Which toolbar control displays the current percentage?",
    target: "100%",
    neighbors: ["Scale", "Zoom"],
    gaps: [7, 17],
    html: `
      <header><b>Formwork</b><span>Spring campaign / Story template</span><i>JW</i></header>
      <aside><small>LAYERS</small><p class="selected">Story template</p><p>Headline</p><p>Photography</p><p>Background</p></aside>
      <main>
        <section data-panel>
          <div class="toolbar"><button>Select</button><button>Frame</button><button class="share">Share</button></div>
          {{focus}}
          <div class="art"><div class="art-copy"><small>FIELD NOTES</small><strong>In bloom</strong><span>THE SPRING COLLECTION</span></div></div>
          <footer><span>Story template</span><span>1080 × 1920</span></footer>
        </section>
      </main>`,
  },
  {
    family: "report",
    axis: "x",
    task: "Which report view does the file format apply to?",
    target: "CSV",
    neighbors: ["Summary", "Breakdown"],
    gaps: [23, 8],
    enclosure: true,
    html: `
      <header><b>Ledger</b><span>Reports</span><i>MC</i></header>
      <aside><small>ANALYTICS</small><p>Overview</p><p class="selected">Sales reports</p><p>Customers</p><p>Products</p></aside>
      <main>
        <div class="page-title"><h1>Sales by channel</h1><p>Apr 1–30, 2026</p></div>
        <section data-panel>
          <div class="inset"><h2>Export report</h2></div>
          {{focus}}
          <div class="report-table"><div><b>Channel</b><b>Revenue</b></div><div>Direct<span>€12,470</span></div><div>Retail<span>€9,280</span></div><div>Partners<span>€6,410</span></div></div>
          <footer><span>Monthly figures in EUR</span><button>Download</button></footer>
        </section>
      </main>`,
  },
  {
    family: "inspector",
    axis: "y",
    task: "Which menu action has the description about the side panel?",
    target: "Open in side panel",
    neighbors: ["Inspect", "Activity"],
    gaps: [11, 16],
    html: `
      <header><b>Harbor</b><span>Infrastructure</span><i>RS</i></header>
      <aside><small>PRODUCTION</small><p class="selected">Services</p><p>Deployments</p><p>Incidents</p></aside>
      <main>
        <div class="page-title"><h1>Services</h1><p>Production environment</p></div>
        <div class="service"><strong>Gateway</strong><span>Healthy</span><button aria-label="More actions">•••</button></div>
        <div class="service"><strong>Worker pool</strong><span>Healthy</span></div>
        <div class="service"><strong>Cache</strong><span>Healthy</span></div>
        <section data-panel>
          <div class="menu-name">Gateway</div>
          {{focus}}
          <div class="menu-footer">Copy service ID<span>⌘C</span></div>
        </section>
      </main>`,
  },
];

const css = `
  * { box-sizing: border-box }
  html, body { margin: 0; width: 100%; height: 100% }
  body { --text:#192436; --muted:#617088; --surface:#fff; --base:#f3f6fa; --line:#dce4ed; --accent:#215fc0; --wash:#e9f1fc;
    background:var(--base); color:var(--text); font:14px Arial,sans-serif; -webkit-font-smoothing:antialiased }
  header { height:60px; padding:0 24px; display:flex; align-items:center; gap:24px; background:var(--surface); border-bottom:1px solid var(--line) }
  header b { width:127px; font-size:21px; letter-spacing:-.7px }
  header span, .page-title p, .inset p, footer, small { color:var(--muted) }
  header i { margin-left:auto; background:var(--wash); color:var(--accent); border-radius:50%; padding:8px; font:bold 11px Arial,sans-serif }
  aside { position:absolute; inset:60px auto 0 0; width:160px; padding:26px 13px; border-right:1px solid var(--line); background:var(--surface) }
  aside small { display:block; margin:0 10px 12px; font-size:10px; font-weight:bold; letter-spacing:1px }
  aside p { padding:9px 10px; margin:3px 0; border-radius:5px }
  .selected { color:var(--accent); background:var(--wash); font-weight:bold }
  main { position:absolute; inset:88px 28px 28px 185px }
  .page-title { margin-bottom:18px }
  h1, h2, p { margin:0 }
  h1 { font-size:27px; letter-spacing:-.7px; margin-bottom:5px }
  h2 { font-size:17px }
  .inset p { margin-top:4px }
  [data-panel] { position:relative; height:340px; border:1px solid var(--line); border-radius:9px; background:var(--surface) }
  .inset { position:absolute; top:20px; left:22px }
  footer { position:absolute; bottom:0; left:0; right:0; display:flex; align-items:center; justify-content:space-between; height:55px; padding:0 22px; border-top:1px solid var(--line); font-size:12px }
  button { background:var(--wash); border:1px solid transparent; border-radius:5px; padding:7px 11px; font:600 12px Arial,sans-serif; color:var(--accent) }
  [data-focus] { position:absolute; left:var(--focus-left,16px); top:var(--focus-top); width:var(--focus-width); height:var(--focus-height); padding:var(--focus-padding,8px 14px) }
  .cluster { position:relative; display:flex; align-items:center; width:fit-content; line-height:20px }
  .y .cluster { flex-direction:column; align-items:flex-start }
  [data-item] { z-index:1; white-space:nowrap; font-size:15px; font-weight:bold }
  [data-item="1"] { margin-top:var(--gap1); font-size:13px; font-weight:normal; color:var(--muted) }
  [data-item="2"] { margin-top:var(--gap2) }
  .x [data-item="1"] { margin:0 0 0 var(--gap1) }
  .x [data-item="2"] { margin:0 0 0 var(--gap2) }
  .enclosure { position:absolute; background:var(--wash); border:1px solid var(--enclosure-line,var(--line)); border-radius:5px }
  .preferences { --focus-top:133px; --focus-width:375px; --focus-height:105px }
  .field { position:absolute; top:77px; left:22px; width:295px; padding:10px 12px; border:1px solid var(--line); border-radius:5px; color:var(--muted) }
  .calendar { --text:#ecedf4; --muted:#a9b5ca; --surface:#1a2131; --base:#111826; --line:#39455c; --accent:#c2d0ff; --wash:#2b3a5b;
    --focus-left:80px; --focus-top:78px; --focus-width:400px; --focus-height:110px }
  .calendar .inset h2 { margin-top:4px }
  .time { position:absolute; top:88px; left:23px; color:var(--muted); font-size:12px; }
  .rail { position:absolute; top:87px; bottom:70px; left:73px; width:1px; background:var(--line) }
  .event { position:absolute; top:201px; left:94px; font-weight:bold }
  .event span { display:block; font-size:12px; color:var(--muted); font-weight:normal; margin-top:6px }
  .canvas { --text:#edeaf1; --muted:#bcb4c4; --surface:#25212b; --base:#19161e; --line:#423c49; --accent:#dfcdfa; --wash:#3d3053;
    --focus-left:151px; --focus-top:12px; --focus-width:288px; --focus-height:38px; --focus-padding:7px 10px }
  .canvas [data-panel] { height:415px }
  .toolbar { height:59px; display:flex; align-items:center; gap:7px; padding:0 13px; border-bottom:1px solid var(--line) }
  .toolbar .share { margin-left:auto }
  .canvas [data-item="1"] { color:var(--accent); background:var(--wash); padding:1px 5px; border-radius:3px }
  .art { position:absolute; inset:77px 19px 60px; display:grid; place-items:center; background:#141118; border-radius:5px }
  .art-copy { width:157px; height:245px; background:#eedec4; color:#624e3b; padding:26px 11px; display:flex; flex-direction:column; justify-content:center; text-align:center }
  .art-copy small { color:inherit; font-size:9px; letter-spacing:2px }
  .art-copy strong { font:italic 35px Georgia,serif; margin:9px 0 }
  .art-copy span { font-size:8px; letter-spacing:1px }
  .canvas footer { height:44px }
  .report { --accent:#11654d; --wash:#e9f6ec; --enclosure-line:#a9d8bd; --focus-top:56px; --focus-width:445px; --focus-height:41px; --focus-padding:8px 14px }
  .report [data-item="1"] { color:var(--accent); letter-spacing:.3px }
  .report-table { position:absolute; top:109px; left:22px; right:22px; color:var(--text) }
  .report-table div { display:flex; justify-content:space-between; padding:9px 11px; border-bottom:1px solid var(--line) }
  .report-table div:first-child { background:var(--base); border-radius:4px 4px 0 0 }
  .inspector { --accent:#7245a3; --wash:#f3eafd; --focus-top:40px; --focus-left:7px; --focus-width:220px; --focus-height:108px; --focus-padding:7px 9px }
  .service { display:flex; align-items:center; gap:16px; height:56px; margin-bottom:7px; padding:0 13px; background:var(--surface); border:1px solid var(--line); border-radius:6px }
  .service span { margin-left:auto; color:#276b54; font-size:12px }
  .inspector [data-panel] { position:absolute; right:10px; top:118px; width:237px; height:196px; box-shadow:0 8px 25px #24213324 }
  .menu-name { position:absolute; top:0; left:0; right:0; padding:12px 16px 9px; border-bottom:1px solid var(--line); color:var(--muted); font-size:12px }
  .menu-footer { position:absolute; bottom:0; left:0; right:0; padding:13px 16px; border-top:1px solid var(--line) }
  .menu-footer span { float:right; color:var(--muted) }
`;

function render(scene: Scene, owner: 0 | 1) {
  const firstGap = scene.gaps[owner];
  const lastGap = scene.gaps[1 - owner];
  const labels = [scene.neighbors[0], scene.target, scene.neighbors[1]];
  const focus = `<div data-focus class="${scene.axis}" style="--gap1:${firstGap}px;--gap2:${lastGap}px">
    <div class="cluster">${scene.enclosure ? '<div class="enclosure" aria-hidden="true"></div>' : ""}
    ${labels.map((label, index) => `<div data-item="${index}">${label}</div>`).join("")}</div></div>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>${css}</style>
    <body class="${scene.family}">${scene.html.replace("{{focus}}", focus)}</body></html>`;
}

function contains(outer: Box, inner: Box) {
  return (
    outer.left < inner.left && outer.top < inner.top && outer.right > inner.right && outer.bottom > inner.bottom
  );
}

const output = Bun.argv[2];
if (!output || Bun.argv.length !== 3) throw new Error("Usage: bun benchmark/coherence/focus-cases.ts NEW_DIR");
await mkdir(output);

const browser = await chromium.launch();
const cases = [];
try {
  for (const scale of [1, 2]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: scale, offline: true });
    for (const scene of scenes) {
      for (const owner of [0, 1] as const) {
        const id = sha(`focus-v1:${scene.family}:${owner}:${scale}`).slice(0, 16);
        await page.setContent(render(scene, owner));
        const geometry = await page.evaluate(
          ({ owner, scale }) => {
            const panel = document.querySelector<HTMLElement>("[data-panel]");
            const focus = document.querySelector<HTMLElement>("[data-focus]");
            const cluster = document.querySelector<HTMLElement>(".cluster");
            const plate = document.querySelector<HTMLElement>(".enclosure");
            const items = [...document.querySelectorAll<HTMLElement>("[data-item]")];
            const [first, detail, last] = items;
            if (
              !panel ||
              !focus ||
              !cluster ||
              !first ||
              !detail ||
              !last ||
              items.length !== 3 ||
              !items.every(item => item.checkVisibility() && item.parentElement === cluster)
            ) {
              throw new Error("The focus region must have three visible sibling items");
            }
            if (plate) {
              const parent = cluster.getBoundingClientRect();
              const a = (owner === 0 ? first : last).getBoundingClientRect();
              const b = detail.getBoundingClientRect();
              Object.assign(plate.style, {
                left: `${Math.min(a.left, b.left) - parent.left - 5}px`,
                top: `${Math.min(a.top, b.top) - parent.top - 3}px`,
                width: `${Math.max(a.right, b.right) - Math.min(a.left, b.left) + 10}px`,
                height: `${Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top) + 6}px`,
              });
            }
            const box = (element: HTMLElement): Box => {
              const { left, top, right, bottom } = element.getBoundingClientRect();
              return { left: left * scale, top: top * scale, right: right * scale, bottom: bottom * scale };
            };
            return {
              panel: box(panel),
              focus: box(focus),
              bounds: [box(first), box(detail), box(last)] as [Box, Box, Box],
              labels: items.map(item => item.textContent?.trim()),
            };
          },
          { owner, scale },
        );

        const { focus, bounds, panel, labels } = geometry;
        const start = scene.axis === "x" ? "left" : "top";
        const end = scene.axis === "x" ? "right" : "bottom";
        const crossStart = scene.axis === "x" ? "top" : "left";
        const crossEnd = scene.axis === "x" ? "bottom" : "right";
        const screenshot = { left: 0, top: 0, right: viewport.width * scale, bottom: viewport.height * scale };
        if (
          !Object.values(focus).every(Number.isInteger) ||
          !contains(screenshot, panel) ||
          !contains(panel, focus) ||
          bounds.some(box => !contains(focus, box) || box.left >= box.right || box.top >= box.bottom) ||
          bounds[0][end] >= bounds[1][start] ||
          bounds[1][end] >= bounds[2][start] ||
          Math.max(...bounds.map(box => box[crossStart])) >= Math.min(...bounds.map(box => box[crossEnd])) ||
          new Set(labels).size !== 3 ||
          labels.join("|") !== [scene.neighbors[0], scene.target, scene.neighbors[1]].join("|")
        ) {
          throw new Error(`Invalid focus geometry or labels for ${id} (${scene.family})`);
        }

        const png = await page.screenshot({ animations: "disabled" });
        if (png.readUInt32BE(16) !== screenshot.right || png.readUInt32BE(20) !== screenshot.bottom) {
          throw new Error(`Unexpected screenshot dimensions for ${id}`);
        }
        await writeFile(join(output, `${id}.png`), png, { flag: "wx" });
        cases.push({
          id,
          family: scene.family,
          scale,
          axis: scene.axis,
          owner,
          task: scene.task,
          target: scene.target,
          neighbors: scene.neighbors,
          focus,
          bounds,
          hash: sha(png),
        });
      }
    }
    await page.close();
  }
  await writeFile(
    join(output, "manifest.json"),
    JSON.stringify({ browser: browser.version(), cases }, null, 2) + "\n",
    { flag: "wx" },
  );
} finally {
  await browser.close();
}
