import {
  type Screen,
  type Edge,
  stylesFor,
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
  people,
  names,
  places,
  repeat,
  ref,
  item,
} from "./scenes";

const paper = "background:var(--surface);";
const card = panel + "border-radius:16px;";
const ring = "border:2px solid var(--bg);";
const status = accent + pill + ring;
const initials = "font-size:22px;" + bold;
const number = "font-size:12px;" + bold;
const center = "color:var(--muted);font-size:12px;";
type Side = Exclude<Edge, "cx" | "cy">;

export function layered(f: number, v: number): Screen {
  const seed = 17 * f + v * 7;
  const pad = 20 + (seed % 9);
  const size = 60 + 4 * (v % 5);
  const dot = 16 + 2 * (v % 4);
  const gap = 10 + ((seed + 3 * v) % 7);
  const count = 4 + (v % 3);
  const wobble = (i: number) => (i * ((seed % 5) + 3) + v) % 11;
  const circle = (size: number, label: string, css = soft) =>
    box(0, 0, size, size, css + pill + initials, label, ref);

  function page(
    family: string,
    title: string,
    hint: string,
    edge: Side,
    what: string,
    cols: number,
    rows: number,
    w: number,
    h: number,
    unit: (i: number) => string,
  ): Screen {
    const width = cols * w + 2 * pad;
    const height = rows * h + 2 * pad + 72;
    const header =
      text(pad, pad, title, bold + "font-size:24px;", 30, width - 2 * pad) +
      text(pad, pad + 33, hint, small, 18, width - 2 * pad) +
      box(pad, pad + 61, width - 2 * pad, 1, line);
    const html =
      stylesFor(seed) +
      header +
      repeat(cols * rows, i =>
        box(pad + (i % cols) * w, pad + 74 + Math.floor(i / cols) * h, w, h, "", unit(i)),
      );
    const order =
      rows === 1
        ? "left to right"
        : cols === 1
          ? "top to bottom"
          : "in reading order (across each row, then down)";
    const intent = `Compare the ${edge} insets of ${what}. Use the two ${edge} edges of each pair, including borders. Only the smaller elements can move. Report ${order}.`;
    return { family, width, height, edge, reference: edge, html, intent };
  }
  switch (f) {
    case 0:
      return page(
        "radio-lights",
        "Live stations",
        "Choose a stream to listen",
        "right",
        "the small activity dots on their station discs",
        count,
        1,
        100,
        124,
        i => {
          const x = 8 + wobble(i),
            y = 8 + wobble(i + 1);
          return (
            box(
              x,
              y,
              size,
              size,
              "",
              circle(size, String.fromCharCode(65 + i)) +
                box(size - gap - dot, size - dot + 4, dot, dot, status, "", item),
            ) + box(x, y + size + 11, size, 18, center, places[i])
          );
        },
      );
    case 1:
      return page(
        "vault-badges",
        "My vaults",
        "Unread entries by vault",
        "top",
        "the circular number badges on the square vaults",
        count,
        1,
        118,
        144,
        i => {
          const x = 12 + wobble(i),
            y = 9 + wobble(i + 1),
            s = size + 12;
          return (
            box(
              x,
              y,
              s,
              s,
              card,
              box(18, 30, 30, 23, soft + rounded, "") + box(20, 25, 14, 9, soft + rounded),
              ref,
            ) +
            box(x + s - 18, y + gap, 24, 24, status + number, String(i + 2), item) +
            box(x, y + s + 9, s, 20, bold, names[i])
          );
        },
      );
    case 2:
      return page(
        "input-levels",
        "Monitor mix",
        "Saved starting points for the mix",
        "left",
        "the white knobs inside the colored tracks",
        1,
        count,
        466,
        72,
        i => {
          const x = 121 + wobble(i),
            w = 300 + wobble(i + 2);
          return (
            text(3, 18, ["Keys", "Bass", "Vocals", "Drums", "Guitar", "Room"][i]!, bold, 26, 105) +
            box(x, 10, w, 42, accent + pill, box(w - 78, 10, 60, 22, number, "Input " + (i + 1)), ref) +
            box(x + gap, 16, 30, 30, pill + "background:white;", "", item)
          );
        },
      );
    case 3:
      return page(
        "course-covers",
        "My courses",
        "Pick up where you left off",
        "bottom",
        "the progress chips on their course covers",
        2,
        2,
        260,
        184,
        i => {
          const y = 8 + wobble(i),
            h = 135 + wobble(i + 2);
          return (
            box(
              4,
              y,
              240,
              h,
              soft + rounded,
              text(16, 12, "MODULE 0" + (i + 1), small, 20, 180) +
                text(
                  16,
                  43,
                  ["Light and form", "Patterns", "Perspective", "Color theory"][i]!,
                  initials,
                  28,
                  205,
                ),
              ref,
            ) + box(14, y + h - gap - 28, 78, 28, accent + pill + number, 30 + 7 * i + "% done", item)
          );
        },
      );
    case 4:
      return page(
        "reviewers",
        "Document reviewers",
        "Review access expires next week",
        "bottom",
        "the small presence dots on their round portraits",
        1,
        count,
        412,
        104,
        i => {
          const y = 9 + wobble(i),
            x = 9 + wobble(i + 1);
          return (
            box(
              x,
              y,
              size,
              size,
              "",
              circle(size, people[i]![0]!) + box(size - dot + 3, size - gap - dot, dot, dot, status, "", item),
            ) +
            text(118, y + 10, people[i]!, bold) +
            text(118, y + 34, ["Owner", "Editor", "Viewer"][i % 3]!, small) +
            box(318, y + 15, 72, 30, panel + rounded + number, "Access")
          );
        },
      );
    case 5:
      return page(
        "export-actions",
        "Project exports",
        "Downloads stay available for 14 days",
        "right",
        "the download controls in their file cards",
        2,
        3,
        242,
        126,
        i => {
          const x = 7 + wobble(i),
            w = 203 + wobble(i + 1);
          return (
            box(
              x,
              9,
              w,
              100,
              card,
              box(12, 14, 44, 21, chip, ["SVG", "PNG", "PDF"][i % 3]) +
                text(14, 55, names[i] + " kit", bold, 24, 115),
              ref,
            ) + box(x + w - gap - 36, 55, 36, 36, action, "↓", item)
          );
        },
      );
    case 6:
      return page(
        "focus-days",
        "Focus streak",
        "Minutes of deep work per day",
        "top",
        "the small session markers on the circular day totals",
        count,
        1,
        106,
        140,
        i => {
          const x = 8 + wobble(i),
            y = 10 + wobble(i + 1);
          return (
            box(
              x,
              y,
              size,
              size,
              "",
              circle(size, String(20 + i * 6), accent) +
                box(-2, gap, dot, dot, "background:#ffe575;" + pill + ring, "", item),
            ) + box(x, y + size + 12, size, 18, center, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i])
          );
        },
      );
    case 7:
      return page(
        "station-labels",
        "Service areas",
        "Open each platform for departures",
        "left",
        "the two-letter badges in their station rows",
        1,
        count,
        462,
        94,
        i => {
          const x = 10 + wobble(i);
          return (
            box(
              x,
              9,
              420,
              72,
              (i === v % count ? soft : card) + rounded,
              text(90, 14, places[i]!, bold, 22, 210) +
                text(90, 37, "Platform " + (i + 1), small, 18, 150) +
                box(335, 21, 70, 30, chip, "Open"),
              ref,
            ) + box(x + gap, 24, 45, 42, action, places[i]!.slice(0, 2).toUpperCase(), item)
          );
        },
      );
    case 8:
      return page(
        "podcast-queue",
        "Up next",
        "Episodes in your listening queue",
        "top",
        "the circular play buttons on their episode covers",
        1,
        count,
        510,
        118,
        i => {
          const x = 12 + wobble(i),
            y = 8 + wobble(i + 1),
            s = size + 8;
          return (
            box(x, y, s, s, accent + "border-radius:20px;" + initials, "0" + (i + 1), ref) +
            box(x + s - 20, y + gap, 28, 28, soft + pill + ring + number, "▶", item) +
            text(
              145,
              y + 14,
              ["The valley", "North shore", "Northern lights", "Before dawn", "The dunes", "Silent tide"][i]!,
              bold,
            ) +
            text(145, y + 39, "Season 3   ·   " + (24 + i * 7) + " min", small) +
            box(445, y + 23, 24, 24, center, "•••")
          );
        },
      );
    case 9:
      return page(
        "flight-passes",
        "Boarding passes",
        "Gate changes appear on your pass",
        "right",
        "the square gate tokens on the ticket stubs",
        1,
        4,
        498,
        116,
        i => {
          const x = 15 + wobble(i),
            w = 438 + wobble(i + 2);
          return (
            box(
              x,
              7,
              w,
              96,
              card,
              text(17, 14, places[i] + " to " + places[i + 1], bold, 24, 260) +
                text(17, 51, "Boarding at " + (10 + i) + ":30", small) +
                box(w - 104, 4, 1, 86, line),
              ref,
            ) + box(x + w - gap - 54, 28, 54, 54, soft + rounded + initials, "G" + (i + 1), item)
          );
        },
      );
    case 10:
      return page(
        "storage-drives",
        "Storage",
        "Recently mounted volumes",
        "left",
        "the small health lights overlaid on the round drive icons",
        2,
        3,
        226,
        124,
        i => {
          const x = 7 + wobble(i),
            y = 10 + wobble(i + 1);
          return (
            box(
              x,
              y,
              size,
              size,
              "",
              circle(size, String.fromCharCode(75 + i), paper + "border:2px solid var(--line);") +
                box(gap, size - dot - 1, dot, dot, status, "", item),
            ) +
            text(108, y + 8, names[i]!, bold, 26, 105) +
            text(108, y + 35, 45 + i * 9 + " GB free", small, 19, 108)
          );
        },
      );
    case 11:
      return page(
        "reader-pins",
        "Reading shelf",
        "Bookmarks synced a minute ago",
        "bottom",
        "the square bookmark tabs on their book covers",
        count,
        1,
        129,
        213,
        i => {
          const y = 8 + wobble(i),
            h = 157 + wobble(i + 2);
          return (
            box(
              10,
              y,
              104,
              h,
              (i % 2 ? accent : soft) + rounded,
              box(11, 10, 2, h - 20, "background:var(--line);") +
                box(18, 26, 78, 27, initials, "Vol. " + (i + 1)),
              ref,
            ) +
            box(
              84,
              y + h - gap - 28,
              28,
              28,
              (i % 2 ? soft : accent) + rounded + number,
              String(9 * i + 3),
              item,
            )
          );
        },
      );
    case 12:
      return page(
        "shipment-routes",
        "Shipment updates",
        "Packages headed to your address",
        "bottom",
        "the tracking dots at the edge of each round route marker",
        1,
        4,
        550,
        112,
        i => {
          const s = size + 8,
            x = 20 + wobble(i),
            y = 10 + wobble(i + 3);
          return (
            box(10, y, s + 16, s, "", box(x - 10, 0, s, s, soft + pill + initials, "0" + (i + 1), ref)) +
            box(x - 3, y + s - gap - dot, dot, dot, status, "", item) +
            text(156, y + 11, "Order #" + (3201 + i), bold) +
            text(156, y + 36, places[i] + " sorting center", small) +
            box(410, y + 16, 114, 34, panel + pill + number, i === 0 ? "Arriving today" : "In transit")
          );
        },
      );
    case 13:
      return page(
        "board-drafts",
        "Draft boards",
        "Private to your workspace",
        "top",
        "the draft count pills on the board thumbnails",
        2,
        2,
        271,
        198,
        i => {
          const y = 8 + wobble(i),
            h = 124 + wobble(i + 1);
          return (
            box(
              6,
              y,
              247,
              h,
              panel + rounded,
              box(14, 15, 66, h - 30, soft + rounded) +
                box(90, 15, 66, h - 30, soft + rounded) +
                box(166, 70, 65, h - 85, soft + rounded),
              ref,
            ) +
            box(192, y + gap, 48, 24, accent + pill + number, String(i + 3), item) +
            text(8, y + h + 9, ["Product", "Research", "Events", "Operations"][i]!, bold)
          );
        },
      );
    case 14:
      return page(
        "device-health",
        "Nearby devices",
        "Select a device to see connection details",
        "right",
        "the small white lights on their round device icons",
        count,
        1,
        114,
        148,
        i => {
          const x = 10 + wobble(i),
            y = 14 + wobble(i + 2);
          return (
            box(
              x,
              y,
              size,
              size,
              "",
              circle(size, String.fromCharCode(80 + i), accent) +
                box(
                  size - gap - dot,
                  -1,
                  dot,
                  dot,
                  pill + "background:white;border:2px solid var(--ink);",
                  "",
                  item,
                ),
            ) +
            box(
              x,
              y + size + 13,
              size,
              18,
              center,
              ["Phone", "Speaker", "Display", "Tablet", "Watch", "Headset"][i],
            )
          );
        },
      );
    case 15:
      return page(
        "payment-methods",
        "Payment methods",
        "Choose the default card for renewals",
        "left",
        "the network badges inside the payment cards",
        1,
        4,
        424,
        128,
        i => {
          const x = 10 + wobble(i);
          return (
            box(
              x,
              9,
              382,
              108,
              (i === v % 4 ? soft : panel) + "border-radius:18px;",
              text(123, 18, "Ending in " + (1017 + i * 325), bold, 23, 200) +
                text(123, 50, "Expires 0" + (2 + i) + "/30", small) +
                box(334, 37, 22, 22, panel + pill, i === v % 4 ? "•" : ""),
              ref,
            ) + box(x + gap, 36, 82, 50, action + number, ["CREDIT", "DEBIT", "CREDIT", "DEBIT"][i], item)
          );
        },
      );
    default:
      throw Error("Unknown layered layout");
  }
}
