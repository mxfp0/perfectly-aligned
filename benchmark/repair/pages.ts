// Only the rendered HTML and the starting stylesheet enter an agent packet.
export const pages = [
  "dispatch",
  "briefs",
  "account",
  "playlist",
  "agenda",
  "seats",
  "stages",
  "delivery",
  "billing",
] as const;
export type PageId = (typeof pages)[number];
export type Lengths = Record<string, number>;

const tokens = [
  "side",
  "compact-side",
  "heading-gap",
  "intro-gap",
  "gutter",
  "panel-padding",
  "stack",
  "row-padding",
  "icon-gap",
  "caption-gap",
  "button-gap",
];
const specs: Record<PageId, [number[], Lengths]> = {
  dispatch: [[52, 20, 10, 26, 18, 22, 18, 15, 12, 5, 16], { stack: 24 }],
  briefs: [[48, 22, 11, 26, 21, 17, 15, 16, 12, 5, 14], { gutter: 24, "panel-padding": 21 }],
  account: [[68, 20, 8, 28, 30, 24, 17, 12, 14, 9, 24], { "caption-gap": 6, "compact-side": 24, stack: 22 }],
  playlist: [[60, 18, 12, 38, 23, 20, 20, 14, 16, 5, 19], {}],
  agenda: [[50, 22, 10, 29, 18, 22, 14, 13, 14, 6, 16], { "row-padding": 15, "intro-gap": 24 }],
  seats: [[64, 18, 12, 34, 16, 19, 17, 13, 13, 7, 23], { side: 60, "button-gap": 18, "icon-gap": 16 }],
  stages: [[50, 24, 9, 26, 16, 18, 13, 13, 10, 4, 14], { "row-padding": 12 }],
  delivery: [[52, 21, 10, 32, 28, 26, 17, 18, 13, 8, 20], {}],
  billing: [
    [54, 19, 9, 30, 19, 24, 21, 16, 12, 6, 18],
    { "heading-gap": 12, "compact-side": 17, "panel-padding": 20 },
  ],
};

export function styles(id: PageId) {
  const [values, changes] = specs[id];
  const target = Object.fromEntries(tokens.map((key, index) => [key, values[index]!]));
  return { target, initial: { ...target, ...changes } };
}

export function stylesheet(values: Lengths) {
  return (
    ":root {\n" +
    Object.entries(values)
      .map(([k, v]) => `  --${k}: ${v}px;`)
      .join("\n") +
    "\n}\n"
  );
}

const common = `
* { box-sizing:border-box }
body { margin:0; background:var(--paper); color:var(--ink); font:15px/1.45 Arial,sans-serif; -webkit-font-smoothing:antialiased }
h1,h2,h3,p { margin:0 }
header,main { padding-inline:var(--side); max-width:1200px; margin:auto }
header,.row,.identity,.heading { display:flex; align-items:center; gap:var(--icon-gap) }
header { height:76px; border-bottom:1px solid var(--rule) }
header b { font-size:19px; letter-spacing:-.7px }
header em { margin-left:auto; color:var(--quiet); font-style:normal; font-size:13px }
.logo { width:24px; height:24px; border:7px solid var(--accent); border-radius:50% 50% 50% 3px; transform:rotate(-18deg) }
main { padding-block:44px 60px }
h1 { font-size:40px; line-height:1.13; letter-spacing:-1.8px }
h2 { font-size:20px; letter-spacing:-.6px }
h3 { font-size:16px; letter-spacing:-.3px }
p,small { color:var(--quiet) }
.subtitle { margin-top:var(--heading-gap); max-width:600px }
.content { margin-top:var(--intro-gap) }
.grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--gutter); align-items:start }
.split { grid-template-columns:minmax(0,1.8fr) minmax(0,1fr) }
.stack { display:grid; gap:var(--stack) }
.panel { padding:var(--panel-padding); border-radius:15px; border:1px solid var(--rule); background:var(--surface) }
.entry { padding-block:var(--row-padding); border-bottom:1px solid var(--rule) }
.entry:last-child { border-bottom:none }
.caption { margin-top:var(--caption-gap); display:block }
.tail { margin-left:auto; flex:none }
.initial { display:grid; place-items:center; width:38px; height:38px; flex:none; border-radius:12px; color:var(--accent); background:var(--wash); font-weight:700; font-size:13px }
.tag { display:inline-block; padding:4px 10px; font-size:12px; border-radius:30px; color:var(--accent); background:var(--wash); font-weight:bold }
.action { background:var(--accent); color:var(--paper); font-size:14px; font-weight:bold; text-align:center; padding:12px 18px; border-radius:9px; margin-top:var(--button-gap) }
.price { font-size:36px; font-weight:bold; letter-spacing:-1.6px }
@media (max-width:680px) {
  header,main { padding-inline:var(--compact-side) }
  header { height:60px } main { padding-block:28px 34px }
  h1 { font-size:31px; letter-spacing:-1.25px } .grid { grid-template-columns:minmax(0,1fr) }
  .wide { display:none }
}
`;

const people = ["Mina Patel", "Theo Morgan", "Alex Wong", "Lee Davies"];
const tasks = ["Review the brief", "Draft concepts", "Share a preview", "Publish the system"];
const list = (items: string[], render: (item: string, index: number) => string) => items.map(render).join("");
const initial = (s: string) => `<span class="initial">${s}</span>`;
const tag = (s: string) => `<span class="tag">${s}</span>`;
const copy = (title: string, detail: string) =>
  `<div><h3>${title}</h3><small class="caption">${detail}</small></div>`;
const button = (label: string) => `<div class="action">${label}</div>`;
const panel = (body: string) => `<section class="panel">${body}</section>`;
const row = (body: string) => `<div class="row entry">${body}</div>`;
const side = (s: string) => `<div class="tail">${s}</div>`;
const split = (body: string, aside: string) => `<div class="grid split">${body}${aside}</div>`;

const colors = {
  clay: ["#faf6ef", "#fffdf7", "#31231c", "#7c695c", "#e3dace", "#a94221", "#f7dfd2"],
  jade: ["#f1f5f2", "#ffffff", "#16312b", "#566e68", "#d5e0dc", "#086655", "#d7efe5"],
  night: ["#11141c", "#1b202b", "#f1f4fa", "#afb9cf", "#333c4c", "#c1e49a", "#313c31"],
  blue: ["#f4f6fb", "#ffffff", "#212a40", "#64728e", "#dee3ef", "#3f4dc8", "#e9ebff"],
};
function screen(
  theme: keyof typeof colors,
  name: string,
  nav: string,
  title: string,
  description: string,
  body: string,
  css = "",
) {
  const [paper, surface, ink, quiet, rule, accent, wash] = colors[theme];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name} / ${title}</title><style>:root{--paper:${paper};--surface:${surface};--ink:${ink};--quiet:${quiet};--rule:${rule};--accent:${accent};--wash:${wash}}
${common}${css}</style><body><header><i class="logo"></i><b>${name}</b><em>${nav}</em></header>
<main><h1>${title}</h1><p class="subtitle">${description}</p><div class="content">${body}</div></main></body></html>`;
}

export function html(id: PageId) {
  switch (id) {
    case "dispatch":
      return screen(
        "jade",
        "Pine",
        "Operations",
        "Run sheet",
        "Thursday, 8 January",
        `<div class="stack">${list(people, (p, i) => panel(`<div class="row">${initial(String(i + 1))}${copy(p, tasks[i]!)}${side(tag("Route " + (i + 1)))}</div>`))}</div>`,
      );
    case "briefs":
      return screen(
        "clay",
        "Folio",
        "Saved work",
        "From the studio",
        "Notes on recent projects, collected by our editors.",
        `<div class="grid">${list(["Carved in oak", "In good light", "The quiet coast"], (t, i) =>
          panel(
            `<div class="cover tone${i}"><i></i></div><div class="stack">${tag(["Interiors", "Field notes", "Travel"][i]!)}<div><h2>${t}</h2><p class="caption">${people[i]} · ${4 + i} min</p></div></div>${button("Read story")}`,
          ),
        )}</div>`,
        `.cover { position:relative; height:184px; overflow:hidden; border-radius:8px; background:#a94924; margin-bottom:var(--stack) }
       .tone1 {background:#49635b} .tone2 {background:#233b58}
       .cover i {position:absolute;width:60%;height:130%;background:#ffe5af;left:18%;top:24%;border-radius:50% 50% 0 0;transform:rotate(28deg)}
       .tone1 i {transform:rotate(-33deg);background:#d7e4c9} .tone2 i {border-radius:50%;height:90%;background:#cfdeed}
       .stack {justify-items:start}`,
      );
    case "account":
      return screen(
        "blue",
        "Index",
        "My account",
        "Profile settings",
        "Manage the information that your teammates see.",
        split(
          panel(
            `<div class="stack">${list(
              ["Display name", "Job title", "Email address", "Time zone"],
              (label, i) =>
                `<div><b>${label}</b><div class="field caption">${["Mina Patel", "Creative director", "mina@example.org", "Europe / Amsterdam"][i]}</div></div>`,
            )}</div>${button("Save changes")}`,
          ),
          panel(
            `<div class="row">${initial("MP")}${copy("Mina Patel", "Workspace owner")}</div>${button("Change picture")}`,
          ),
        ),
        `.field {border:1px solid #c9d0e3;padding:var(--row-padding) 13px;border-radius:8px}
        .action {width:fit-content} .grid section+section .action {width:auto;background:var(--wash);color:var(--accent)}`,
      );
    case "playlist":
      return screen(
        "night",
        "Signal",
        "Listening room",
        "After hours",
        "A late set recorded at the old observatory.",
        split(
          `<section>${list(["Arrival", "The tide turns", "Paper satellites", "Towards home"], (t, i) =>
            row(`${initial("0" + (i + 1))}${copy(t, people[i]!)}${side(["4:08", "6:41", "3:52", "5:17"][i]!)}`),
          )}</section>`,
          panel(
            `<div class="album"></div><h2>Small hours</h2><p class="caption">Vol. 12 · Live set</p>${button("Play recording")}`,
          ),
        ),
        `.album {height:155px;border-radius:8px;margin-bottom:var(--stack);background:repeating-radial-gradient(circle at 54% 140%,#c4cb8a 0 12px,#273933 13px 22px)}
         .initial {border-radius:50%} .tail {font-variant-numeric:tabular-nums}`,
      );
    case "agenda":
      return screen(
        "jade",
        "Gather",
        "Calendar",
        "Thursday sessions",
        "Programme for the small business summit.",
        split(
          panel(
            list(["Doors open", "Designing for trust", "A break for lunch", "Making tools together"], (t, i) =>
              row(
                `<b class="time">${["09:00", "10:30", "12:00", "13:00"][i]}</b>${copy(t, ["Atrium", "Room 1", "Courtyard", "Workshop"][i]!)}${side(tag(i % 2 ? "Talk" : "Open"))}`,
              ),
            ),
          ),
          panel(
            `<h2>Your schedule</h2><p class="caption">2 saved events · 1h 45m</p>${button("Export calendar")}`,
          ),
        ),
        `.time {font-variant-numeric:tabular-nums;color:var(--accent)} .entry {min-height:60px} .panel .tag {font-size:11px}`,
      );
    case "seats":
      return screen(
        "blue",
        "Arch",
        "Workspace",
        "Choose a plan",
        "Prices per seat, billed monthly.",
        `<div class="grid">${list(["Solo", "Studio", "Agency"], (t, i) =>
          panel(`<h2>${t}</h2><div class="price caption">$${[9, 22, 48][i]}</div>
          <div class="perks">${list(["Shared library", ["5 projects", "25 projects", "All projects"][i]!, ["1 editor", "10 editors", "Unlimited editors"][i]!], p => `<div class="row"><i></i>${p}</div>`)}</div>
          ${button("Choose " + t)}`),
        )}</div>`,
        `.perks {display:grid;gap:var(--row-padding);margin-top:var(--stack)} .row i {width:9px;height:9px;border-radius:50%;background:var(--accent)}
         .panel:nth-child(2) {border-color:var(--accent);background:#f0f1ff} .panel:not(:nth-child(2)) .action {color:var(--accent);background:var(--wash)}`,
      );
    case "stages":
      return screen(
        "night",
        "Forge",
        "Workboard",
        "Spring release",
        "The next two weeks of product work.",
        `<div class="grid">${list(
          ["Queued", "In progress", "Ready"],
          (t, i) => `<div class="lane stack">
          <div class="row"><h3>${t}</h3>${side(tag(String([3, 2, 2][i])))}</div>
          ${list(
            [
              ["Audit tags", "Fix the inbox", "File import"],
              ["Refine search", "Review pricing"],
              ["Refresh icons", "Project notes"],
            ][i]!,
            (task, j) =>
              panel(`<div class="row">${initial(people[i + j]![0]!)}${copy(task, people[i + j]!)}</div>`),
          )}</div>`,
        )}</div>`,
        `.lane {background:#171b23;padding:var(--panel-padding);border-radius:14px} .panel {padding:var(--row-padding)} .initial {border-radius:50%}`,
      );
    case "delivery":
      return screen(
        "clay",
        "Parcel",
        "Order history",
        "On the way",
        "Order 1589 · Arrival expected on Friday",
        split(
          panel(
            `<h2>Delivery updates</h2>${list(["Dispatched", "Sorted at depot", "In transit"], (s, i) => row(`${initial(["01", "02", "03"][i]!)}${copy(s, ["Tuesday, 16:40", "Wednesday, 08:15", "Thursday, 10:30"][i]!)}`))}`,
          ),
          `<div class="stack">${panel(copy("Destination", "Rose House, Haarlem"))}${panel(`<h2>Need help?</h2>${button("Contact support")}`)}</div>`,
        ),
        `.entry:nth-child(3){padding-left:22px;border-left:2px solid #e8ccbb}.initial{border-radius:50%}`,
      );
    case "billing":
      return screen(
        "jade",
        "Sage",
        "Payments",
        "Invoice 0382",
        "February hosting · Due 20 February",
        split(
          panel(`<div class="row">${initial("NP")}${copy("North Pier Studio", "Annual agreement")}</div>
          <div class="lines">${list(["Compute", "Storage", "Tax"], (s, i) => row(`${s}${side(["€48.00", "€12.00", "€12.60"][i]!)}`))}</div>
          <div class="row"><h2>Total</h2>${side("<h2>€72.60</h2>")}</div>`),
          panel(`${tag("Open")}<div class="price caption">€72.60</div>${button("Pay invoice")}`),
        ),
        `.lines{margin-block:var(--stack);border-block:1px solid var(--rule)}.tail{font-variant-numeric:tabular-nums}`,
      );
  }
}
