// The only information an agent gets about a scene is its screenshot and the intent.
export type Edge = "left" | "right" | "top" | "bottom" | "cx" | "cy";
type Screen = {
  family: string;
  intent: string;
  width: number;
  height: number;
  html: string;
  edge: Edge;
  reference?: Edge;
  pitch?: boolean;
};

export const developmentFamilies = 16;
export const totalFamilies = 24;
export const variants = 20;

const palettes = [
  ["#f8f9fc", "#191f31", "#5c6781", "#ffffff", "#465bcc", "#d6dbe9", "#e1e8ff"],
  ["#16181e", "#fafaf9", "#aaafbd", "#272932", "#92e9c2", "#464958", "#2d443d"],
  ["#fcf8f0", "#37271b", "#816956", "#fffdfa", "#bb4826", "#dfd2bf", "#ffe7cd"],
  ["#201933", "#f9f2ff", "#bdb0d1", "#382751", "#d4b5ff", "#64507e", "#493367"],
  ["#eef7f3", "#1e332b", "#4b7165", "#ffffff", "#00755c", "#c1d9cd", "#cfeee0"],
  ["#10203a", "#f2f7ff", "#a5b6cd", "#1d3255", "#8fcafa", "#385378", "#254775"],
];
// Integer placement keeps the browser's layout boxes and screenshot coordinates comparable.
function box(x: number, y: number, w: number, h: number, css: string, body = "", kind = "") {
  return `<div ${kind} style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}">${body}</div>`;
}
const text = (x: number, y: number, label: string, css = "", height = 20, width = 220, kind = "") =>
  box(x, y, width, height, "justify-content:flex-start;" + css, label, kind);
const item = "data-item";
const ref = "data-ref";
const small = "font-size:12px;color:var(--muted);";
const bold = "font-weight:650;";
const soft = "background:var(--soft);color:var(--accent);";
const accent = "background:var(--accent);color:var(--bg);";
const panel = "background:var(--surface);border:1px solid var(--line);";
const line = "background:var(--line);";
const rounded = "border-radius:8px;";
const pill = "border-radius:100px;";
const chip = soft + pill + bold + "font-size:12px;";
const action = accent + rounded + bold;
const names = ["Aurora", "Juniper", "Birch", "Stone", "Fjord", "Alpine"];
const people = ["Eva Cole", "Nadia Park", "Alex Tsu", "Jo Martin", "Clara Diaz", "Martin Ali"];
const places = ["Sydney", "Lisbon", "New York", "Amsterdam", "Montréal", "London"];
const fields = ["NAME", "CITY", "REGION", "COMPANY", "COUNTRY", "ADDRESS"];
const repeat = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join("");

export function stylesFor(seed: number) {
  const colors = palettes[seed % palettes.length]!;
  return `<style>
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.1 ${seed % 3 === 0 ? "Helvetica Neue" : "Arial"},sans-serif;
  ${["bg", "ink", "muted", "surface", "accent", "line", "soft"].map((k, i) => `--${k}:${colors[i]}`).join(";")}}
  div{display:flex;align-items:center;justify-content:center;position:absolute;white-space:nowrap}
  </style>`;
}

export function scene(f: number, v: number): Screen {
  const seed = f * 31 + v * 13;
  const n = 4 + (seed % 2);
  const pad = 22 + ((seed * 7 + v) % 13);
  const gap = 16 + ((seed * 5) % 9);
  const title = (label: string, hint: string) =>
    text(pad, pad, label, "font-size:23px;" + bold, 28, 370) + text(pad, pad + 33, hint, small, 18, 390);
  const top = pad + 76;
  const wide = 2 * pad + 520 + (v % 4) * 22;
  const mobile = 2 * pad + 322 + (v % 3) * 16;
  const styles = stylesFor(seed);
  function screen(
    family: string,
    width: number,
    height: number,
    intent: string,
    edge: Edge,
    body: string,
    rule: Pick<Screen, "reference" | "pitch"> = {},
  ): Screen {
    return { family, width, height, intent, edge, html: styles + body, ...rule };
  }

  switch (f) {
    case 0: {
      const w = 148 + (v % 4) * 8;
      return screen(
        "metrics",
        pad * 2 + n * w + (n - 1) * gap,
        top + 128 + pad,
        "Compare the top edges of the metric cards, left to right.",
        "top",
        title("Workspace", "Overview  /  Last 30 days") +
          repeat(n, i => {
            const x = pad + i * (w + gap);
            return (
              box(x, top, w, 128, (v % 3 ? panel : soft) + rounded, "", item) +
              text(x + 15, top + 14, ["Visitors", "Orders", "Net sales", "Refunds", "Subscribers"][i]!, small) +
              text(
                x + 15,
                top + 41,
                ["21,544", "1,089", "$18,302", "$402", "930"][i]!,
                "font-size:25px;" + bold,
                34,
              ) +
              text(x + 15, top + 89, `+${7 + i * 2}% this month`, small + "color:var(--accent)")
            );
          }),
      );
    }
    case 1: {
      const w = wide;
      return screen(
        "orders",
        w,
        top + n * 60 + pad,
        "Compare the right edges of the colored status pills, top to bottom. Their widths vary.",
        "right",
        title("Orders", "Fulfillment queue") +
          repeat(n, i => {
            const y = top + i * 60,
              bw = [72, 106, 82, 64, 92][i]!;
            return (
              box(pad, y, w - 2 * pad, 1, line) +
              text(pad, y + 18, `#4${201 + i}`, bold) +
              text(pad + 112, y + 18, people[i]!) +
              box(
                w - pad - bw,
                y + 15,
                bw,
                28,
                i === 1 ? accent + pill : chip,
                ["Paid", "Processing", "Shipped", "Void", "Pending"][i],
                item,
              )
            );
          }),
      );
    }
    case 2: {
      return screen(
        "preferences",
        mobile,
        top + n * 68 + pad,
        "Compare the left edges of the square category icons, top to bottom. Ignore the switches.",
        "left",
        title("Preferences", "Customize your account") +
          repeat(n, i => {
            const y = top + i * 68;
            return (
              box(pad, y, 38, 38, soft + rounded + bold, ["A", "T", "N", "S", "P"][i], item) +
              text(pad + 54, y, ["Appearance", "Time zone", "Notifications", "Security", "Privacy"][i]!, bold) +
              text(
                pad + 54,
                y + 21,
                ["Automatic", "Local time", "Mentions only", "Passkey enabled", "Friends"][i]!,
                small,
              ) +
              box(mobile - pad - 40, y + 9, 40, 22, (i % 3 ? accent : line) + pill) +
              box(mobile - pad - (i % 3 ? 21 : 37), y + 12, 16, 16, pill + "background:var(--bg)")
            );
          }),
      );
    }
    case 3: {
      const pitch = 58 + (seed % 4) * 4;
      return screen(
        "calendar",
        pad * 2 + pitch * 6 + 40,
        top + 56 + pad,
        "The seven date circles should be equally spaced horizontally. Number them left to right, including the selected date.",
        "cx",
        title("February", "Pick a departure date") +
          repeat(7, i =>
            box(pad + i * pitch, top, 40, 40, pill + (i === 2 ? accent : panel), String(i + 11), item),
          ),
        { pitch: true },
      );
    }
    case 4: {
      const w = mobile,
        span = w - 2 * pad;
      const style = v % 4 ? panel : "border:1px solid color-mix(in srgb,var(--ink) 12%,var(--bg));";
      return screen(
        "profile",
        w,
        top + n * 78 + pad,
        "Compare the left edges of the outlined input boxes, top to bottom.",
        "left",
        title("Public profile", "This information is visible to your team.") +
          repeat(n, i => {
            const y = top + i * 78;
            return (
              text(pad, y, fields[i]!, small + bold) +
              box(
                pad,
                y + 25,
                span,
                38,
                style + rounded + "justify-content:flex-start;padding:12px;",
                ["Jo Martin", "Seattle", "Washington", "Studio North", "United States"][i],
                item,
              )
            );
          }),
      );
    }
    case 5: {
      const step = 62 + (v % 4) * 4;
      return screen(
        "tracking",
        mobile,
        top + (n - 1) * step + pad + 40,
        "Check the horizontal centers of the numbered dots on the vertical shipment rail, top to bottom. Move only a dot.",
        "cx",
        title("Track package", "Estimated delivery tomorrow") +
          box(pad + 15, top + 15, 2, (n - 1) * step, line) +
          repeat(n, i => {
            const y = top + i * step;
            return (
              box(pad, y, 32, 32, pill + (i === n - 1 ? soft : accent) + bold, String(i + 1), item) +
              text(pad + 54, y, ["Ordered", "Packed", "Departed", "In transit", "Out for delivery"][i]!, bold) +
              text(pad + 54, y + 20, `December ${12 + i}  ·  ${10 + i}:24`, small)
            );
          }),
      );
    }
    case 6: {
      const width = wide,
        h = 78 + gap;
      return screen(
        "invoices",
        width,
        top + n * h + pad,
        "Check whether each Download button is centered vertically inside its own invoice card. Number buttons top to bottom.",
        "cy",
        title("Invoices", "Billing  /  All documents") +
          repeat(n, i => {
            const y = top + i * h;
            return (
              box(pad, y, width - 2 * pad, 78, panel + rounded, "", ref) +
              text(pad + 20, y + 18, `${names[i]} Studio`, bold) +
              text(pad + 20, y + 41, `Invoice ${1903 + i}  ·  €${98 + i * 29}`, small) +
              box(width - pad - 126, y + 21, 106, 36, action, "Download", item)
            );
          }),
        { reference: "cy" },
      );
    }
    case 7: {
      const count = 4,
        cw = 170 + (v % 3) * 10,
        width = pad * 2 + (cw + gap) * count - gap;
      return screen(
        "pricing",
        width,
        top + 232 + pad,
        "Compare the bottom edges of the four plan buttons from left to right. The highlighted card is intentionally taller.",
        "bottom",
        title("Choose a plan", "Billed monthly") +
          repeat(count, i => {
            const x = pad + i * (cw + gap),
              extra = i === 1 ? 12 : 0;
            return (
              box(x, top - extra, cw, 222 + extra, (i === 1 ? soft : panel) + rounded) +
              text(x + 17, top + 20, ["Solo", "Team", "Business", "Scale"][i]!, bold) +
              text(x + 17, top + 64, `$${[9, 19, 49, 99][i]}`, "font-size:28px;" + bold, 34) +
              text(x + 17, top + 107, `${[1, 5, 20, 50][i]} members`, small) +
              box(x + 17, top + 163, cw - 34, 38, i === 1 ? action : panel + rounded + bold, "Choose", item)
            );
          }),
      );
    }
    case 8: {
      const w = wide,
        nrows = 6,
        p = 46 + (v % 4) * 4;
      return screen(
        "roster",
        w,
        top + p * nrows + pad,
        "The centers of the initial badges in the table should have a constant vertical step. Number them top to bottom.",
        "cy",
        title("Team members", "Workspace  /  Active accounts") +
          box(pad, top, w - pad * 2, p * nrows, panel + rounded) +
          repeat(nrows, i => {
            const y = top + i * p;
            return (
              (i ? box(pad, y, w - pad * 2, 1, line) : "") +
              box(
                pad + 14,
                y + p / 2 - 14,
                28,
                28,
                (i % 2 ? soft : accent) + pill + bold,
                people[i]![0],
                item,
              ) +
              text(pad + 56, y + p / 2 - 10, people[i]!, bold) +
              text(w - 238, y + p / 2 - 10, places[i]!, small) +
              text(w - 108, y + p / 2 - 10, i ? "Member" : "Admin", small)
            );
          }),
        { pitch: true },
      );
    }
    case 9: {
      const size = 36 + (v % 3) * 2,
        p = size + 12 + (v % 4);
      return screen(
        "tools",
        2 * pad + size + 5 * p,
        top + size + pad,
        "The six tool buttons should have equal horizontal gaps. Number them left to right.",
        "left",
        title("Editor", "Quick actions") +
          repeat(6, i =>
            box(
              pad + i * p,
              top,
              size,
              size,
              (i === 2 ? accent : panel) + rounded + bold + "font-size:18px",
              ["B", "I", "U", "S", "T", "+"][i],
              item,
            ),
          ),
        { pitch: true },
      );
    }
    case 10: {
      const w = wide;
      return screen(
        "mixer",
        w,
        top + 64 * n + pad,
        "Check whether each round knob is centered vertically on its own track. Number knobs top to bottom. Their horizontal positions are intentional.",
        "cy",
        title("Sound check", "Output levels") +
          repeat(n, i => {
            const y = top + 64 * i,
              x = pad + 124,
              length = w - 2 * pad - 124,
              pos = Math.floor(length * [0.45, 0.78, 0.28, 0.62, 0.49][i]!);
            return (
              text(pad, y + 3, ["Microphone", "Monitor", "Mix", "Reverb", "Bass"][i]!, bold) +
              box(x, y + 11, length, 4, line + pill, "", ref) +
              box(x, y + 11, pos, 4, accent + pill) +
              box(x + pos - 13, y, 26, 26, accent + pill, "", item)
            );
          }),
        { reference: "cy" },
      );
    }
    case 11: {
      const width = mobile,
        span = width - 2 * pad;
      let y = top,
        html = title("Shipping details", "Keep your information up to date.");
      for (let i = 0; i < n; i++) {
        html +=
          text(pad, y, fields[i]!, bold + "font-size:14px;", 16, [43, 35, 59, 76, 74][i]!, item) +
          box(pad, y + 28, span, 34, panel + rounded, "", ref);
        y += 82 + ((i + seed) % 3) * 3;
      }
      return screen(
        "label-spacing",
        width,
        y + pad,
        "Match the vertical gap from each uppercase label to the top of its own empty field. Move labels only, top to bottom. Larger section gaps may differ.",
        "bottom",
        html,
        { reference: "top" },
      );
    }
    case 12: {
      let y = top,
        html = title("Source files", "Project navigator");
      for (let i = 0; i < n; i++) {
        html +=
          box(pad, y, 24, 20, accent + "border-radius:4px", "", item) + text(pad + 36, y, names[i]!, bold);
        y += 34;
        for (let j = 0; j < (i + v) % 3; j++) {
          html += box(pad + 28, y + 3, 12, 14, panel) + text(pad + 50, y, ["index.ts", "routes.ts"][j]!, small);
          y += 29;
        }
      }
      return screen(
        "folders",
        mobile,
        y + pad,
        "Compare the left edges of the filled top-level folder icons, top to bottom. Preserve the child file indentation.",
        "left",
        html,
      );
    }
    case 13: {
      const w = wide;
      let y = top,
        html = title("Library", "Continue reading");
      for (let i = 0; i < n; i++) {
        const h = 54 + ((i + v) % 3) * 12;
        html +=
          box(pad, y, 54, h, soft + rounded + bold, `0${i + 1}`, ref) +
          text(pad + 72, y + 3, names[i]!, bold) +
          text(pad + 72, y + 25, "Short stories", small) +
          box(w - pad - 90, y + h / 2 - 14, 90, 28, action, "Read", item);
        y += h + gap;
      }
      return screen(
        "reading-list",
        w,
        y + pad,
        "Center each Read button vertically against its own book cover. The covers have different heights. Number buttons top to bottom.",
        "cy",
        html,
        { reference: "cy" },
      );
    }
    case 14: {
      const w = wide + 126,
        cw = 112;
      return screen(
        "segments",
        w,
        top + 96 + pad,
        "Compare the top edges of the five segmented tabs from left to right, including the active one.",
        "top",
        title("Projects", "Filter by stage") +
          box(pad, top, 5 * cw + 36, 80, soft + "border-radius:14px;") +
          repeat(5, i =>
            box(
              pad + 12 + i * (cw + 3),
              top + 20,
              cw,
              40,
              (i === 1 ? accent : panel) + rounded,
              ["All", "Active", "Planned", "Paused", "Done"][i],
              item,
            ),
          ),
      );
    }
    case 15: {
      const w = wide;
      return screen(
        "releases",
        w,
        top + 66 * n + pad,
        "Compare the right edges of the solid version tags in the release list, top to bottom.",
        "right",
        box(0, 0, w, top + 66 * n + pad, "background:linear-gradient(125deg,var(--bg),var(--soft))") +
          title("Release notes", "Production channel") +
          repeat(n, i => {
            const y = top + i * 66,
              bw = i % 2 ? 86 : 72;
            return (
              text(pad, y, names[i]!, bold) +
              text(pad, y + 22, `Released on March ${22 - i}`, small) +
              box(w - pad - bw, y + 6, bw, 30, accent + rounded + bold, i % 2 ? `v3.${i}.12` : `v3.${i}`, item)
            );
          }),
      );
    }
    case 16: {
      const width = mobile + 30;
      let y = top,
        html = title("Thread", "Replies  /  Today");
      for (let i = 0; i < n; i++) {
        const len = 150 + ((seed + i) % 4) * 34;
        html +=
          box(
            pad,
            y,
            len,
            44,
            soft + "border-radius:16px 16px 16px 4px;justify-content:flex-start;padding:15px;",
            ["Morning!", "Ready to meet?", "Give me a minute", "No rush", "On my way"][i],
            ref,
          ) + box(pad, y + 54, 60, 22, panel + pill + small, `${10 + i}:45`, item);
        y += 93 + ((seed + i) % 3) * 8;
      }
      return screen(
        "messages",
        width,
        y + pad,
        "Compare the vertical gap between each message bubble and its timestamp chip underneath. Move chips only, top to bottom.",
        "top",
        html,
        { reference: "bottom" },
      );
    }
    case 17: {
      const w = wide;
      return screen(
        "bookmarks",
        w,
        top + n * 90 + pad,
        "Compare the right edges of the Save buttons from top to bottom, ignoring thumbnails and text.",
        "right",
        title("Explore", "Places nearby") +
          repeat(n, i => {
            const y = top + i * 90,
              hue = (v * 11 + i * 40) % 360;
            return (
              box(
                pad,
                y,
                92,
                68,
                `background:linear-gradient(26deg,hsl(${hue} 40% 40%),hsl(${hue + 32} 80% 79%));border-radius:10px`,
              ) +
              text(pad + 112, y + 9, places[i]!, bold) +
              text(pad + 112, y + 34, `${i + 2} collections`, small) +
              box(
                w - pad - 74,
                y + 18,
                74,
                32,
                (i === 1 ? accent : panel) + pill + bold,
                i === 1 ? "Saved" : "Save",
                item,
              )
            );
          }),
      );
    }
    case 18: {
      const count = 4,
        cw = 132 + (v % 3) * 12,
        w = pad * 2 + count * (cw + gap) - gap;
      return screen(
        "seats",
        w,
        top + 200 + pad,
        "Center each quantity stepper horizontally in its own ticket panel. Compare the steppers left to right, regardless of panel height.",
        "cx",
        title("Tickets", "Choose how many seats you need") +
          repeat(count, i => {
            const x = pad + i * (cw + gap),
              extra = i === 2 ? 14 : 0;
            return (
              box(
                x,
                top - extra,
                cw,
                184 + extra,
                panel + rounded + (i === 2 ? "border:2px solid var(--accent)" : ""),
                "",
                ref,
              ) +
              box(x, top + 26, cw, 20, bold, ["General", "Balcony", "Front row", "VIP"][i]) +
              box(x, top + 55, cw, 24, small, `$${35 + i * 15} each`) +
              box(
                x + cw / 2 - 48,
                top + 112,
                96,
                40,
                soft + pill + bold + "word-spacing:12px;",
                `− ${i === 2 ? 2 : 0} +`,
                item,
              )
            );
          }),
        { reference: "cx" },
      );
    }
    case 19: {
      const step = 66 + (v % 4) * 6,
        w = 2 * pad + step * 4 + 54;
      return screen(
        "presence",
        w,
        top + 86 + pad,
        "The small status dots should sit at the same vertical offset from their respective avatar bottoms. Move only the dots, left to right.",
        "cy",
        title("Online now", "People you work with") +
          repeat(5, i => {
            const x = pad + i * step,
              y = top + (i % 2) * 8;
            return (
              box(x, y, 54, 54, soft + pill + bold + "font-size:20px;", people[i]![0], ref) +
              box(x + 36, y + 36, 16, 16, accent + pill + "box-shadow:0 0 0 3px var(--bg)", "", item)
            );
          }),
        { reference: "bottom" },
      );
    }
    case 20: {
      const step = 70 + (v % 3) * 4,
        w = 2 * pad + step * 7;
      return screen(
        "availability",
        w,
        top + 48 + 56 * n + pad,
        "Compare the horizontal centers of the solid booking bars in the Thursday column, top to bottom. Ignore other days.",
        "cx",
        title("Availability", "Weekly bookings") +
          repeat(7, i =>
            box(pad + i * step, top, step, 20, small, ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"][i]),
          ) +
          box(pad, top + 34, step * 7, n * 56, panel + rounded) +
          repeat(6, i => box(pad + (i + 1) * step, top + 34, 1, n * 56, line)) +
          repeat(n, i => {
            const y = top + 34 + i * 56,
              len = i % 2 ? 34 : 50;
            return (
              (i === 0 ? "" : box(pad, y, 7 * step, 1, line)) +
              box(pad + step * 3.5 - len / 2, y + 15, len, 26, accent + rounded, "", item) +
              box(pad + step * (i % 3) + 10, y + 15, step - 20, 26, soft + rounded) +
              box(pad + step * (4 + ((i + v) % 3)) + 10, y + 15, step - 20, 26, soft + rounded)
            );
          }),
      );
    }
    case 21: {
      const w = wide;
      return screen(
        "command-menu",
        w,
        top + 54 * n + pad + 20,
        "Compare the right edges of the shortcut keycaps inside the command menu, top to bottom. The selected row has a highlight.",
        "right",
        box(
          pad,
          pad,
          w - 2 * pad,
          76 + 54 * n + 20,
          panel + "border-radius:16px;box-shadow:0 8px 20px #0001;",
        ) +
          text(pad + 22, pad + 20, "Find a command…", small + "font-size:16px;") +
          box(pad, top - 14, w - 2 * pad, 1, line) +
          repeat(n, i => {
            const y = top + i * 54;
            return (
              (i === seed % n ? box(pad + 10, y, w - 2 * pad - 20, 50, soft + rounded) : "") +
              text(pad + 24, y + 12, ["Open", "New document", "Rename", "Copy link", "Archive"][i]!, bold) +
              box(
                w - pad - 80,
                y + 9,
                56,
                30,
                rounded + "background:var(--bg);border:1px solid var(--muted);font:13px monospace;",
                ["⌘ O", "⌘ N", "F2", "⌘ L", "⌘ E"][i],
                item,
              )
            );
          }),
      );
    }
    case 22: {
      const step = 66 + (v % 4) * 6;
      return screen(
        "revenue",
        pad * 2 + step * 6,
        top + 260 + pad,
        "All sales bars share a bottom baseline. Compare the bottoms only, left to right. Heights are intentional.",
        "bottom",
        title("Revenue", "January to June") +
          repeat(3, i => box(pad, top + 32 + i * 62, step * 6, 1, line)) +
          repeat(6, i => {
            const h = 84 + ((v + 3 * i) % 7) * 19;
            return (
              box(
                pad + i * step + 12,
                top + 216 - h,
                step - 24,
                h,
                accent + "border-radius:6px 6px 0 0;",
                "",
                item,
              ) + box(pad + i * step, top + 236, step, 20, small, ["Jan", "Feb", "Mar", "Apr", "May", "Jun"][i])
            );
          }),
      );
    }
    case 23: {
      let y = top,
        html = title("Delivery stops", "Today’s route");
      for (let i = 0; i < n; i++) {
        const x = pad + (i % 2) * 18;
        html +=
          box(x, y, 38, 38, accent + rounded + bold, String(i + 1), ref) +
          box(
            x + 54,
            y,
            196,
            38,
            panel + rounded + "justify-content:flex-start;padding:12px;",
            `${91 + i} ${names[i]} Lane`,
            item,
          );
        y += 60 + ((seed + i) % 3) * 10;
      }
      return screen(
        "stops",
        mobile,
        y + pad,
        "Keep each address box the same horizontal distance from its own numbered marker. Preserve row indentation. Move address boxes only, top to bottom.",
        "left",
        html,
        { reference: "right" },
      );
    }
    default:
      throw Error("Unknown family");
  }
}

export {
  type Screen,
  box,
  text,
  small,
  bold,
  soft,
  accent,
  panel,
  line,
  rounded,
  pill,
  chip,
  action,
  names,
  people,
  places,
  repeat,
  ref,
  item,
};
