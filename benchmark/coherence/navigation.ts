import type { Scene } from "./types";

function page(title: string, styles: string, body: string) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>
  * { box-sizing: border-box }
  html, body { width: 1000px; height: 720px; margin: 0; overflow: hidden }
  body { font: 14px/1.45 system-ui, sans-serif }
  h1, h2, p { margin: 0 }
  button { font: inherit; color: inherit; cursor: pointer }
  .track { position: relative; isolation: isolate; display: grid; width: max-content; gap: 24px }
  .track > span { position: relative; display: block; line-height: 28px; white-space: nowrap }
  .horizontal { grid-auto-flow: column }
  .horizontal #first { grid-column: 1 }
  .horizontal #detail { grid-column: 2 }
  .horizontal #last { grid-column: 3 }
  .vertical #first { grid-row: 1 }
  .vertical #detail { grid-row: 2 }
  .vertical #last { grid-row: 3 }
  .track:is(.group-first, .group-last)::before {
    content: ""; position: absolute; z-index: -1; inset: -5px -9px; border-radius: 6px;
    background: var(--group-fill); border: 1px solid var(--group-border);
  }
  .horizontal.group-first::before { grid-column: 1 / 3 }
  .horizontal.group-last::before { grid-column: 2 / 4 }
  .vertical.group-first::before { grid-row: 1 / 3 }
  ${styles}
</style></head><body>${body}</body></html>`;
}

function track(scene: Scene, cue: boolean) {
  const axis = scene.axis === "x" ? "horizontal" : "vertical";
  const grouping = cue ? (scene.owner === 0 ? " group-first" : " group-last") : "";
  return `<div class="track ${axis}${grouping}">
    <span id="first">${scene.neighbors[0]}</span><span id="detail">${scene.target}</span><span id="last">${scene.neighbors[1]}</span>
  </div>`;
}

const proofEditor: Scene = {
  id: "proof-editor",
  task: "Find the keyboard shortcut for exporting the PDF proof.",
  target: "PDF shortcut ⌘⇧E",
  neighbors: ["Export PDF", "Share proof"],
  owner: 0,
  axis: "x",
  html: cue =>
    page(
      "Folio Studio",
      `
    body { background: #232229; color: #eeedf3; --group-fill: #41404f; --group-border: #8d87b3 }
    header { height: 66px; padding: 0 30px; background: #2b2a34; border-bottom: 1px solid #44424e; display: flex; align-items: center; justify-content: space-between }
    header b { font-size: 15px; letter-spacing: -.025em }
    header small { color: #bdb8c8; margin-left: 12px }
    .track { font-weight: 650 }
    #detail { color: #c9c4da; font: 12px/28px ui-monospace, monospace }
    .workspace { display: grid; grid-template-columns: 196px 1fr 188px; height: 608px }
    aside { padding: 21px 17px; background: #2d2b35 }
    aside h2 { font-size: 13px; margin-bottom: 14px }
    .pages { border-right: 1px solid #43404b }
    .properties { border-left: 1px solid #43404b }
    .thumbnail { display: flex; gap: 12px; align-items: center; margin: 0 0 9px; padding: 9px; border-radius: 6px; color: #ccc8d5; font-size: 12px }
    .thumbnail.selected { background: #423c54; color: #f0e9fb }
    .thumbnail i { width: 33px; height: 44px; background: #ead9f2; border-radius: 2px }
    .thumbnail:nth-of-type(2) i { background: #c2d6c9 }
    .thumbnail:nth-of-type(3) i { background: #c6b3db }
    .stage { display: grid; place-items: center; background: radial-gradient(circle at center, #3c3747, #24232b 75%) }
    .proof { position: relative; width: 348px; height: 470px; background: #eadbf1; color: #34284c; padding: 30px 28px; overflow: hidden; box-shadow: 0 12px 35px #18162099 }
    .proof h1 { font: normal 58px/.88 Georgia, serif; letter-spacing: -.08em; margin-top: 40px }
    .proof strong { font-size: 11px; letter-spacing: .12em; text-transform: uppercase }
    .proof footer { position: absolute; bottom: 23px; left: 28px; font-size: 11px }
    .ornament { position: absolute; width: 260px; height: 235px; right: -25px; bottom: 39px; border-radius: 47% 60% 41% 71%; transform: rotate(-25deg); background: repeating-radial-gradient(ellipse at 38% 64%,#ad83c9 0 1px,#674c93 3px 6px,#58417c 7px 9px) }
    dl { display: grid; grid-template-columns: 1fr auto; margin: 0; font-size: 12px }
    dt, dd { border-bottom: 1px solid #484553; padding: 9px 0 }
    dt { color: #c2bdcc }
    dd { margin: 0 }
    .status { height: 46px; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #44424e; padding: 0 24px; color: #c7c2d0; font-size: 12px }
  `,
      `
    <header>
      <div><b>Folio Studio</b><small>Library / Night Garden.indd</small></div>
      ${track(proofEditor, cue)}
    </header>
    <div class="workspace">
      <aside class="pages"><h2>Pages</h2>
        <div class="thumbnail selected"><i></i>1. Cover</div>
        <div class="thumbnail"><i></i>2. Contents</div>
        <div class="thumbnail"><i></i>3. Field notes</div>
      </aside>
      <main class="stage">
        <article class="proof"><strong>Field notes / 03</strong><h1>Night<br>Garden</h1><div class="ornament"></div><footer>Studies in evening light<br>Vol. 03 / Autumn 2026</footer></article>
      </main>
      <aside class="properties"><h2>Page properties</h2><dl>
        <dt>Preset</dt><dd>A5 Portrait</dd><dt>Width</dt><dd>148 mm</dd><dt>Height</dt><dd>210 mm</dd><dt>Bleed</dt><dd>3 mm</dd>
      </dl></aside>
    </div>
    <div class="status"><span>Page 1 of 3</span><span>Ready for review</span><span>− &nbsp; 75% &nbsp; +</span></div>
  `,
    ),
};

const libraryAccount: Scene = {
  id: "library-account",
  task: "Find which account section shows your requests for books.",
  target: "12 requests",
  neighbors: ["Checked out", "Hold queue"],
  owner: 1,
  axis: "x",
  html: cue =>
    page(
      "Alder Public Library",
      `
    body { background: #f5f4ed; color: #20362e; --group-fill: #dee9d9; --group-border: #80967c }
    header { height: 80px; padding: 0 48px; display: flex; justify-content: space-between; align-items: center; color: #f6f7ec; background: #234a3c }
    header b { font: normal 24px/1 Georgia, serif }
    header nav { display: flex; align-items: center; gap: 30px; font-size: 13px }
    header nav span:last-child { padding: 8px 12px; border: 1px solid #8da597; border-radius: 4px }
    main { padding: 34px 48px 0 }
    h1 { font: normal 48px/1.08 Georgia, serif; letter-spacing: -.045em; margin: 0 0 10px }
    .intro { color: #5b6b5c }
    .account-nav { display: flex; align-items: center; gap: 82px; height: 77px; border-bottom: 1px solid #cad4c6; margin-bottom: 26px; font-size: 15px; font-weight: 650 }
    #detail { font-size: 13px; font-weight: 500; color: #405d4c }
    .section-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px }
    h2 { font: normal 25px/1 Georgia, serif }
    .section-heading button { background: transparent; padding: 7px 11px; border: 1px solid #aeb9aa; border-radius: 5px }
    .loan { display: grid; grid-template-columns: 56px 1fr 123px 83px; gap: 20px; align-items: center; padding: 13px 0; border-top: 1px solid #d5dacd }
    .loan small { color: #556757 }
    .loan button { border: 1px solid #95ab99; background: #eff3ea; padding: 6px; border-radius: 5px }
    .loan button:disabled { opacity: .55 }
    .cover { display: flex; justify-content: center; align-items: center; width: 48px; height: 63px; border-radius: 2px 3px 3px 2px; padding: 5px; text-align: center; font: 9px/1.1 Georgia, serif; box-shadow: inset 3px 0 #0002 }
    .river { background: linear-gradient(165deg, #dce5da 40%, #a9cec2 41%, #076a6a 72%); color: #16392e }
    .orchard { background: radial-gradient(circle at 72% 21%, #efb46f 14%, transparent 15%), #932d45; color: #fff3e7 }
    .weather { background: repeating-linear-gradient(45deg, #e1decb 0 4px, #ebe4cf 4px 10px); color: #514742 }
  `,
      `
    <header><b>Alder Public Library</b><nav><span>Catalog</span><span>Branches</span><span>My account</span></nav></header>
    <main>
      <h1>My library</h1><p class="intro">Manage loans and requests across all Alder branches.</p>
      <nav class="account-nav">${track(libraryAccount, cue)}<span>Reading history</span></nav>
      <div class="section-heading"><h2>Current loans</h2><button>Renew eligible items</button></div>
      <div class="loan"><div class="cover river">RIVER MOUTH</div><div><b>River Mouth</b><br><small>Jon Bell</small></div><div>Due Jan 8<br><small>West Branch</small></div><button>Renew</button></div>
      <div class="loan"><div class="cover orchard">WINTER ORCHARD</div><div><b>Winter Orchard</b><br><small>Elin Ross</small></div><div>Due Jan 11<br><small>Oak Avenue</small></div><button>Renew</button></div>
      <div class="loan"><div class="cover weather">WEATHER NOTES</div><div><b>Weather Notes</b><br><small>Marin Swift</small></div><div>Due Jan 23<br><small>West Branch</small></div><button disabled>Renewed</button></div>
    </main>
  `,
    ),
};

const freightDispatch: Scene = {
  id: "freight-dispatch",
  task: "Check where the driver should report for the 10:30 appointment.",
  target: "10:30 gate slot",
  neighbors: ["Dock assignment", "Gate check-in"],
  owner: 1,
  axis: "x",
  html: cue =>
    page(
      "Harbor Dispatch",
      `
    body { background: #eaf0f6; color: #192b47; --group-fill: #e0ecff; --group-border: #7d9ecc }
    header { height: 60px; padding: 0 30px; display: flex; align-items: center; justify-content: space-between; background: #183354; color: #f1f5fd }
    header b { font-size: 17px; letter-spacing: -.02em }
    header nav { display: flex; gap: 26px; font-size: 13px }
    header nav span:first-child { color: #b5d2ff }
    main { padding: 24px 30px }
    .breadcrumb { color: #536884; font-size: 13px; margin-bottom: 11px }
    .heading { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px }
    h1 { font-size: 34px; letter-spacing: -.04em }
    .heading p { color: #506782 }
    .heading button { border-radius: 5px; padding: 8px 13px; background: #f8fbff; border: 1px solid #a6b8cf; font-weight: 600 }
    .board { border: 1px solid #bccbdb; border-radius: 8px; overflow: hidden; background: #fff }
    .board-top { height: 63px; padding: 0 22px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #ccd8e5 }
    .track { font-weight: 700 }
    #detail { color: #395c8c; font-weight: 500; font-size: 13px }
    .board-top > span { color: #536884; font-size: 13px }
    .board-content { display: grid; grid-template-columns: 320px 1fr; min-height: 368px }
    .information { padding: 24px 22px; border-right: 1px solid #cbd6e1 }
    .information h2 { font-size: 21px }
    .information > p { color: #536884; margin-top: 6px }
    .information dl { margin: 22px 0 }
    .information dl div { display: grid; grid-template-columns: 102px 1fr; border-top: 1px solid #dce4ec; padding: 10px 0 }
    dt { color: #4a627e }
    dd { margin: 0; font-weight: 650 }
    .terminal { position: relative; overflow: hidden; background: repeating-linear-gradient(0deg,#dce7ee 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg,#dce7ee 0 1px,#edf3f7 1px 28px) }
    .terminal span { position: absolute }
    .water { background: #b7d5e5; width: 265px; height: 400px; right: -98px; top: -68px; transform: rotate(-24deg); border: 3px solid #a8c9da }
    .building { display: grid; place-items: center; color: #375570; background: #c7d6e2; border: 1px solid #8faac0; border-radius: 4px; font-size: 12px }
    .warehouse { left: 58px; top: 91px; width: 222px; height: 64px }
    .cold { left: 360px; top: 207px; width: 98px; height: 86px }
    .road { width: 240px; height: 155px; left: 146px; top: 169px; border-left: 5px solid #5379a9; border-bottom: 5px solid #5379a9; border-radius: 0 0 0 18px }
    .gate { left: 376px; top: 306px; border-radius: 4px; padding: 4px 8px; background: #224b83; color: #fff; font-size: 12px; font-weight: 650 }
    .map-label { left: 18px; top: 17px; padding: 4px 8px; background: #f8fbff; border: 1px solid #aebfce; border-radius: 4px; font-size: 12px }
  `,
      `
    <header><b>Harbor Dispatch</b><nav><span>Arrivals</span><span>Yard map</span><span>Drivers</span></nav><span>North Terminal</span></header>
    <main>
      <div class="breadcrumb">Arrivals / Saturday, Dec 26</div>
      <div class="heading"><div><h1>Delivery HD-4612</h1><p>Northline Freight &nbsp;·&nbsp; Palletized goods</p></div><button>Print arrival pass</button></div>
      <section class="board">
        <div class="board-top">${track(freightDispatch, cue)}<span>Local time (CET)</span></div>
        <div class="board-content">
          <div class="information">
            <h2>Driver instructions</h2><p>Have the arrival pass and photo ID ready at the gate.</p>
            <dl><div><dt>Entry</dt><dd>Gate C, Service Road 2</dd></div><div><dt>Vehicle</dt><dd>NL 86-PX-4</dd></div><div><dt>Unload</dt><dd>Warehouse 4, Door 7</dd></div><div><dt>Contact</dt><dd>Yard control, channel 3</dd></div></dl>
          </div>
          <div class="terminal" role="img" aria-label="Terminal diagram from Gate C to Warehouse 4">
            <span class="water"></span><span class="building warehouse">Warehouse 4</span><span class="building cold">Cold storage</span>
            <span class="road"></span><span class="gate">Gate C</span><span class="map-label">North Terminal</span>
          </div>
        </div>
      </section>
    </main>
  `,
    ),
};

const rolloutTimeline: Scene = {
  id: "rollout-timeline",
  task: "Confirm which rollout stage passed the traffic health check.",
  target: "Canary health check passed",
  neighbors: ["Canary deployed", "Production deployed"],
  owner: 0,
  axis: "y",
  html: cue =>
    page(
      "Switchyard Deployments",
      `
    body { background: #f4f2f8; color: #29233d; --group-fill: #ece5fa; --group-border: #a297c4 }
    header { height: 58px; padding: 0 29px; display: flex; align-items: center; justify-content: space-between; background: #3a2b58; color: #f6f3ff }
    header b { font-size: 19px; letter-spacing: -.035em }
    header nav { display: flex; gap: 25px; color: #e4d7f6; font-size: 13px }
    header span { font-size: 13px }
    main { width: 910px; margin: 27px auto 0 }
    .breadcrumb { color: #665782; font-size: 13px }
    .heading { display: flex; justify-content: space-between; align-items: center; margin: 13px 0 21px }
    h1 { font-size: 35px; letter-spacing: -.045em }
    .heading p { color: #685c7d }
    .heading button { background: #fbf9ff; border: 1px solid #c3b6d6; border-radius: 5px; padding: 8px 13px }
    .summary { display: grid; grid-template-columns: repeat(4, 1fr); background: #eae3f4; border: 1px solid #d8cde6; border-radius: 6px; margin-bottom: 24px }
    .summary div { padding: 13px 17px; border-right: 1px solid #d8cde6 }
    .summary div:last-child { border: 0 }
    .summary small { display: block; color: #66577d; padding-bottom: 3px }
    .panels { display: grid; grid-template-columns: 1.65fr 1fr; gap: 17px }
    section { border: 1px solid #d5c9e3; border-radius: 7px; background: #fcfbff; min-height: 306px; padding: 18px }
    section h2 { font-size: 18px; margin-bottom: 16px }
    .history { position: relative; margin-left: 91px }
    .track { font-weight: 700 }
    .track > span { width: 234px }
    #detail { color: #4c715e; font-weight: 600; font-size: 13px }
    .history time { position: absolute; top: 0; left: -89px; color: #665b79; font: 12px/28px ui-monospace, monospace }
    .history time:last-child { top: 104px }
    .complete { padding-top: 13px; margin-top: 23px; border-top: 1px solid #e1d9e9; color: #665b79; font-size: 13px }
    .readout { display: flex; justify-content: space-between; padding: 11px 0; border-top: 1px solid #e2dce9 }
    .readout span { color: #514664 }
    .good { color: #38624a }
    .release { font-family: ui-monospace, monospace }
  `,
      `
    <header><b>Switchyard</b><nav><span>Services</span><span>Deployments</span><span>Audit log</span></nav><span>Operations</span></header>
    <main>
      <div class="breadcrumb">Services / checkout-api / Deployments</div>
      <div class="heading"><div><h1>Production rollout</h1><p>Deploying release <span class="release">2026.12.26.3</span> to eu-west</p></div><button>Open release notes</button></div>
      <div class="summary">
        <div><small>Deployment</small><b>#681</b></div><div><small>Status</small><b class="good">Healthy</b></div><div><small>Started by</small><b>Lea Morgan</b></div><div><small>Duration</small><b>4 min 22 sec</b></div>
      </div>
      <div class="panels">
        <section>
          <h2>Activity timeline</h2>
          <div class="history"><time>14:22:05</time>${track(rolloutTimeline, cue)}<time>14:26:27</time></div>
          <div class="complete">Rollout complete. Release receives all production traffic.</div>
        </section>
        <section>
          <h2>Service health</h2>
          <div class="readout"><span>HTTP 5xx rate</span><b>0.02%</b></div>
          <div class="readout"><span>p95 latency</span><b>182 ms</b></div>
          <div class="readout"><span>Healthy instances</span><b class="good">12 / 12</b></div>
          <div class="readout"><span>Region</span><b>eu-west</b></div>
        </section>
      </div>
    </main>
  `,
    ),
};

export const navigation: Scene[] = [proofEditor, libraryAccount, freightDispatch, rolloutTimeline];
