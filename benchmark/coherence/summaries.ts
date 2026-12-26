import type { Scene } from "./types";

function page(cue: boolean, title: string, css: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; }
    body { font: 14px/1.5 system-ui, sans-serif; }
    h1, h2, p { margin: 0; }
    button { font: inherit; color: inherit; }
    .run { position: relative; display: grid; gap: 24px; isolation: isolate; }
    .cue .run::before { content: ""; position: absolute; z-index: -1; pointer-events: none; }
    ${css}
  </style>
</head>
<body${cue ? ' class="cue"' : ""}>${body}</body>
</html>`;
}

export const summaries: Scene[] = [
  {
    id: "cold-chain-inspection",
    task: "Review the cold-chain inspection before releasing pallet CL-2081.",
    target: "Probe 2 stayed above 8 °C for 18 minutes.",
    neighbors: ["Temperature hold", "Seal integrity"],
    owner: 0,
    axis: "y",
    html: cue =>
      page(
        cue,
        "Pallet CL-2081 · Northerly",
        `
      body { background: #edf2f3; color: #172f34; }
      header { height: 66px; padding: 0 34px; background: #12363b; color: #fff; display: flex; align-items: center; gap: 44px; }
      .wordmark { font-size: 19px; font-weight: 750; letter-spacing: -.5px; }
      .wordmark::before { content: "✳"; margin-right: 9px; color: #9ce0d4; }
      nav { display: flex; gap: 26px; color: #c1d5d5; }
      nav strong { color: #fff; }
      .site { margin-left: auto; font-size: 13px; color: #c1d5d5; }
      main { margin: 28px 44px; }
      .crumbs { color: #495f64; font-size: 13px; }
      .intro { margin: 13px 0 23px; display: flex; align-items: center; justify-content: space-between; }
      h1 { font-size: 35px; letter-spacing: -1.3px; line-height: 44px; }
      .intro p { color: #495f64; margin-top: 4px; }
      button { background: #fff; border: 1px solid #afc1c4; border-radius: 6px; padding: 8px 14px; font-weight: 650; }
      .inspection { background: #fff; border: 1px solid #cbd9db; border-radius: 10px; padding: 20px 24px 23px; }
      .caption { display: flex; justify-content: space-between; align-items: center; margin-bottom: 22px; color: #495f64; }
      .caption h2 { font-size: 16px; color: #172f34; }
      .run { grid-template-rows: 36px 24px 36px; margin: 0 12px; }
      .run > * { display: flex; align-items: center; }
      .cue .run::before { inset: -10px -12px 48px; background: #fff2d6; border-left: 4px solid #c48620; border-radius: 5px; }
      .heading { font-size: 20px; font-weight: 700; }
      #detail { color: #544016; font-size: 15px; }
      .flag { margin-left: auto; font-size: 12px; font-weight: 700; border-radius: 20px; padding: 4px 11px; }
      .hold { background: #f9e3b2; color: #60430b; }
      .pass { background: #dceddf; color: #25513b; }
      .log { margin: 23px 0 0; }
      .log h2 { font-size: 16px; margin-bottom: 9px; }
      table { width: 100%; border-collapse: collapse; background: #f7faf9; }
      th, td { padding: 8px 14px; text-align: left; border-bottom: 1px solid #d5e0e0; }
      th { font-size: 12px; color: #495f64; }
      td:first-child { font-variant-numeric: tabular-nums; width: 120px; }
    `,
        `
      <header><span class="wordmark">Northerly</span><nav><span>Inventory</span><strong>Inspections</strong><span>Dispatch</span></nav><span class="site">Rotterdam depot ▾</span></header>
      <main>
        <p class="crumbs">Inbound / Inspection log</p>
        <div class="intro"><div><h1>Pallet CL-2081</h1><p>Chilled dairy from Maasland Foods</p></div><button>Download report</button></div>
        <section class="inspection">
          <div class="caption"><h2>Arrival inspection</h2><span>26 Dec · Dock 4</span></div>
          <div class="run">
            <div class="heading" id="first"><span>Temperature hold</span><span class="flag hold">Action required</span></div>
            <p id="detail">Probe 2 stayed above 8 °C for 18 minutes.</p>
            <div class="heading" id="last"><span>Seal integrity</span><span class="flag pass">Passed</span></div>
          </div>
        </section>
        <section class="log">
          <h2>Chain of custody</h2>
          <table><thead><tr><th>Time</th><th>Event</th><th>Recorded by</th></tr></thead><tbody>
            <tr><td>07:18</td><td>Arrived at dock</td><td>J. van Dijk</td></tr>
            <tr><td>07:24</td><td>Probe log uploaded</td><td>S. Demir</td></tr>
            <tr><td>07:31</td><td>Moved to cold storage</td><td>J. van Dijk</td></tr>
          </tbody></table>
        </section>
      </main>`,
      ),
  },
  {
    id: "publishing-editions",
    task: "Check who signed off on the press proof for Field Notes No. 8.",
    target: "Press proof signed by Mara Lewis on 17 November.",
    neighbors: ["Digital edition", "Print edition"],
    owner: 1,
    axis: "y",
    html: cue =>
      page(
        cue,
        "Field Notes No. 8 · Fold House",
        `
      body { background: #f7f5ed; color: #222b4d; }
      header { height: 72px; border-bottom: 1px solid #ccc9be; padding: 0 44px; display: flex; align-items: center; gap: 45px; }
      .wordmark, h1, .edition { font-family: Georgia, serif; }
      .wordmark { font-size: 24px; font-weight: 700; letter-spacing: -1px; }
      nav { display: flex; gap: 25px; color: #545970; }
      nav strong { color: #222b4d; }
      .initials { margin-left: auto; display: grid; place-items: center; background: #e5e9f4; width: 34px; height: 34px; border-radius: 50%; font-weight: 650; }
      main { margin: 34px 62px; }
      .catalog { color: #4a5478; }
      .intro { display: flex; align-items: end; justify-content: space-between; margin: 8px 0 25px; }
      h1 { font-size: 48px; line-height: 56px; font-weight: 400; letter-spacing: -2px; }
      .intro p { margin-top: 4px; color: #545970; }
      button { border: 1px solid #222b4d; background: #222b4d; color: white; padding: 9px 16px; }
      .run { border-top: 1px solid #bbb9ae; padding: 19px 13px 20px; grid-template-rows: 38px 24px 38px; }
      .run > * { display: flex; align-items: center; }
      .cue .run::before { inset: 69px 0 auto; height: 2px; background: #9aa8ce; }
      .edition { font-size: 29px; line-height: 38px; font-weight: 400; letter-spacing: -.6px; }
      .edition small { margin-left: auto; font: 13px/1.5 system-ui, sans-serif; color: #545970; }
      #detail { font-size: 15px; color: #3e4c75; }
      .production { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 22px; }
      .production > div { border-top: 1px solid #bbb9ae; padding-top: 15px; }
      .production h2 { font-size: 15px; margin-bottom: 12px; }
      dl { display: grid; grid-template-columns: 105px 1fr; row-gap: 9px; margin: 0; }
      dt { color: #545970; } dd { margin: 0; }
      .file { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #dedbd0; font-size: 13px; }
      .file span:last-child { color: #545970; }
    `,
        `
      <header><span class="wordmark">Fold House</span><nav><strong>Titles</strong><span>Production</span><span>Sales</span></nav><span class="initials">ML</span></header>
      <main>
        <p class="catalog">Back to titles</p>
        <div class="intro"><div><h1>Field Notes No. 8</h1><p>Winter field journal · Edited by Rosa Silva</p></div><button>Open title record</button></div>
        <section class="run" aria-label="Editions">
          <h2 class="edition" id="first"><span>Digital edition</span><small>EPUB ready</small></h2>
          <p id="detail">Press proof signed by Mara Lewis on 17 November.</p>
          <h2 class="edition" id="last"><span>Print edition</span><small>Ready for press</small></h2>
        </section>
        <section class="production">
          <div><h2>Print specifications</h2><dl><dt>Trim</dt><dd>148 × 210 mm</dd><dt>Paper</dt><dd>Munken Pure, 120 gsm</dd><dt>Run</dt><dd>850 copies</dd></dl></div>
          <div><h2>Production files</h2><p class="file"><span>field-notes-08-interior.pdf</span><span>72 MB</span></p><p class="file"><span>field-notes-08-cover.pdf</span><span>18 MB</span></p></div>
        </section>
      </main>`,
      ),
  },
  {
    id: "receipt-email-settings",
    task: "Find where to fix the verification problem before sending receipt emails.",
    target: "The sender domain still needs DNS verification.",
    neighbors: ["Sender address", "Reply-to address"],
    owner: 0,
    axis: "y",
    html: cue =>
      page(
        cue,
        "Receipt email · Postling",
        `
      body { background: #fff; color: #302640; }
      header { height: 62px; background: #39294c; color: #fff; padding: 0 30px; display: flex; align-items: center; gap: 17px; }
      .mark { width: 29px; height: 23px; border: 2px solid #ceb0f0; border-radius: 4px; position: relative; overflow: hidden; }
      .mark::after { content: ""; position: absolute; width: 17px; height: 17px; border-right: 2px solid #ceb0f0; border-bottom: 2px solid #ceb0f0; rotate: 45deg; top: -9px; left: 3px; }
      .wordmark { font-size: 20px; font-weight: 720; }
      .workspace { margin-left: auto; color: #eee1fa; font-size: 13px; }
      .shell { display: flex; min-height: 658px; }
      aside { width: 195px; flex: none; background: #f5f0f9; padding: 30px 19px; border-right: 1px solid #e8dfef; }
      aside h2 { margin: 0 10px 11px; font-size: 14px; }
      aside nav { display: grid; gap: 3px; }
      aside nav > * { padding: 8px 10px; border-radius: 5px; }
      .selected { color: #4b2977; background: #e8dcf5; }
      main { flex: 1; padding: 34px 38px; }
      h1 { font-size: 38px; line-height: 46px; letter-spacing: -1.5px; }
      .intro { color: #63566e; margin: 6px 0 27px; }
      .form-title { font-size: 17px; padding-bottom: 9px; border-bottom: 1px solid #e4dbe8; margin-bottom: 16px; }
      .run { margin: 0 9px; grid-template-rows: 46px 24px 46px; }
      .run > * { display: flex; align-items: center; }
      .cue .run::before { inset: 21px auto 81px -9px; width: 5px; border: 2px solid #9a4272; border-right: 0; border-radius: 4px 0 0 4px; }
      .field-label { flex: 0 0 168px; font-size: 15px; font-weight: 700; }
      .address { color: #574763; }
      .edit { border: none; background: none; color: #613886; font-weight: 650; padding: 5px 0 5px 14px; margin-left: auto; }
      #detail { color: #832e60; font-size: 14px; }
      .preview { margin-top: 26px; padding: 16px 18px; border: 1px solid #e5dbe9; border-radius: 9px; }
      .preview h2 { font-size: 15px; margin-bottom: 6px; }
      .preview p { color: #63566e; margin-top: 4px; }
      .preview strong { display: inline-block; font-weight: 600; width: 70px; color: #302640; }
      .actions { margin-top: 24px; display: flex; justify-content: flex-end; gap: 10px; }
      .actions button { padding: 7px 12px; border-radius: 6px; background: #fff; border: 1px solid #cbbbd5; }
      .actions .save { background: #613886; border-color: #613886; color: #fff; }
    `,
        `
      <header><span class="mark" aria-hidden="true"></span><span class="wordmark">Postling</span><span class="workspace">West Quay Books ▾</span></header>
      <div class="shell">
        <aside><h2>Settings</h2><nav><span>Workspace</span><span>Customers</span><strong class="selected">Receipt email</strong><span>Billing</span></nav></aside>
        <main>
          <h1>Receipt email</h1>
          <p class="intro">Choose the addresses customers see on receipts from West Quay Books.</p>
          <h2 class="form-title">Delivery settings</h2>
          <div class="run">
            <div id="first"><span class="field-label">Sender address</span><span class="address">receipts@westquaybooks.com</span><button class="edit" aria-label="Edit sender address">Edit</button></div>
            <p id="detail">The sender domain still needs DNS verification.</p>
            <div id="last"><span class="field-label">Reply-to address</span><span class="address">orders@westquaybooks.com</span><button class="edit" aria-label="Edit reply-to address">Edit</button></div>
          </div>
          <section class="preview"><h2>Customer preview</h2><p><strong>From</strong> West Quay Books</p><p><strong>Subject</strong> Receipt for order 1148</p></section>
          <div class="actions"><button>Send test email</button><button class="save">Save changes</button></div>
        </main>
      </div>`,
      ),
  },
  {
    id: "invoice-review-actions",
    task: "Check what is required before releasing invoice INV-4972.",
    target: "Release needs a posted payment reference.",
    neighbors: ["Authorize payment", "Release invoice"],
    owner: 1,
    axis: "x",
    html: cue =>
      page(
        cue,
        "Invoice INV-4972 · Tern Accounts",
        `
      body { background: #162538; color: #edf4fe; }
      header { height: 66px; display: flex; align-items: center; padding: 0 36px; gap: 42px; border-bottom: 1px solid #384b61; }
      .wordmark { font-weight: 750; font-size: 19px; letter-spacing: -.4px; }
      .wordmark::before { content: "◈"; color: #84d8ff; margin-right: 8px; }
      nav { display: flex; gap: 24px; color: #b6c4d6; }
      nav strong { color: #edf4fe; }
      .user { color: #b6c4d6; margin-left: auto; }
      main { margin: 30px 36px; }
      .crumbs { color: #b6c4d6; font-size: 13px; }
      .intro { display: flex; justify-content: space-between; align-items: end; margin: 12px 0 26px; }
      h1 { font-size: 38px; letter-spacing: -1.1px; line-height: 48px; }
      .intro p { color: #b6c4d6; margin-top: 4px; }
      .pending { padding: 6px 11px; border-radius: 6px; background: #39435c; color: #e8dff8; font-size: 13px; font-weight: 650; }
      .panel { padding: 19px 19px 17px; background: #203349; border: 1px solid #3c526a; border-radius: 10px; }
      h2 { font-size: 16px; }
      .run { grid-template-columns: repeat(3, max-content); grid-template-rows: 46px; margin-top: 13px; }
      .cue .run::before { grid-column: 2 / 4; inset: -5px -8px; border: 1px solid #6486a9; background: #2a435d; border-radius: 7px; }
      .run > * { display: flex; align-items: center; gap: 8px; padding: 0; }
      .run button { border: 0; background: none; color: #edf4fe; font-size: 16px; font-weight: 700; }
      .run button::before { color: #8bc8f1; font-size: 18px; }
      #first::before { content: "✓"; }
      #last::before { content: "↗"; }
      #detail { color: #c8d6e8; font-size: 14px; }
      .items { margin-top: 27px; }
      .items h2 { margin-bottom: 9px; }
      table { border-collapse: collapse; width: 100%; }
      th, td { border-bottom: 1px solid #3b5069; text-align: left; padding: 11px 12px; }
      th { background: #203349; color: #b6c4d6; font-size: 12px; }
      td + td, th + th { text-align: right; font-variant-numeric: tabular-nums; }
      .total td { border-bottom: none; font-weight: 700; }
    `,
        `
      <header><span class="wordmark">Tern Accounts</span><nav><span>Overview</span><strong>Invoices</strong><span>Vendors</span></nav><span class="user">E. Tan ▾</span></header>
      <main>
        <p class="crumbs">Invoices / Review queue</p>
        <div class="intro"><div><h1>INV-4972</h1><p>Cedar Line Freight · Due 12 January 2027</p></div><span class="pending">Awaiting review</span></div>
        <section class="panel">
          <h2>Invoice actions</h2>
          <div class="run">
            <button id="first">Authorize payment</button>
            <p id="detail">Release needs a posted payment reference.</p>
            <button id="last">Release invoice</button>
          </div>
        </section>
        <section class="items">
          <h2>Line items</h2>
          <table><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>
            <tr><td>Cross-dock transfer</td><td>2</td><td>€420.00</td><td>€840.00</td></tr>
            <tr><td>Overnight storage</td><td>4</td><td>€35.00</td><td>€140.00</td></tr>
            <tr><td>Pallet exchange</td><td>16</td><td>€8.00</td><td>€128.00</td></tr>
            <tr class="total"><td colspan="3">Total due</td><td>€1,108.00</td></tr>
          </tbody></table>
        </section>
      </main>`,
      ),
  },
];
