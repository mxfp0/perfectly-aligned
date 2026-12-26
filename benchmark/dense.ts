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
  names,
  people,
  places,
  repeat,
  ref,
  item,
} from "./scenes";

const card = panel + "border-radius:14px;";
const field = panel + rounded;
const title = bold + "font-size:26px;";
const labels = ["Overview", "Team", "Library", "Activity", "Reports", "Settings"];
const stages = ["New", "In progress", "In review", "Shipped"];

export function dashboard(f: number, v: number): Screen {
  const seed = f * 23 + v * 7;
  const side = 184 + (v % 4) * 12,
    x = side + 36;
  const w = 942 + (v % 3) * 48,
    width = x + w + 36;
  const gap = 13 + ((seed * 5 + Math.floor(v / 3)) % 13);
  const y = 188;
  const alt = f % 2 === 1;
  const count = 4 + (seed % 2);
  function page(
    family: string,
    heading: string,
    intent: string,
    edge: Edge,
    reference: Edge,
    bottom: number,
    content: string,
  ): Screen {
    const height = bottom + 50;
    const navigation =
      box(0, 0, side, height, "background:var(--surface)") +
      box(side - 1, 0, 1, height, line) +
      box(24, 22, 32, 32, action, "N") +
      text(68, 28, "Northwind", bold + "font-size:17px") +
      text(24, 88, "WORKSPACE", small + bold) +
      repeat(labels.length, i => {
        const top = 122 + 46 * i,
          selected = i === f % 6;
        return (
          (selected ? box(14, top, side - 28, 40, soft + rounded) : "") +
          box(
            26,
            top + 12,
            16,
            16,
            `border:2px solid var(--${selected ? "accent" : "muted"});border-radius:${i % 2 ? 10 : 4}px`,
          ) +
          text(55, top + 10, labels[i]!, selected ? bold : small + "font-size:14px;")
        );
      }) +
      box(18, height - 74, side - 36, 1, line) +
      box(22, height - 56, 34, 34, soft + pill + bold, "EC") +
      text(68, height - 57, "Eva Cole", bold) +
      text(68, height - 39, "Personal", small);
    const header =
      text(x, 27, "Home    /    " + labels[f % 6] + "    /    " + heading, small) +
      box(width - 308, 18, 168, 34, field + small, "Find anything       ⌘ K") +
      box(width - 122, 18, 86, 34, field + bold, "Share") +
      box(side, 73, width - side, 1, line) +
      text(x, 98, heading, title, 36) +
      text(
        x,
        138,
        ["Last updated just now", "All workspaces   /   This month", "Pinned items   /   Recently added"][
          seed % 3
        ]!,
        small,
      ) +
      box(width - 274, 109, 98, 38, field, "Filter") +
      box(width - 164, 109, 128, 38, action, "+  Create new");
    return {
      family,
      intent,
      edge,
      reference,
      width,
      height,
      html: stylesFor(seed) + navigation + header + content,
    };
  }
  if (f < 2) {
    let top = y,
      content = "";
    for (let i = 0; i < count; i++) {
      const left = x + (i % 3) * 16,
        end = x + w - (i % 2) * 37,
        h = 78 + ((v + i) % 3) * 10;
      content +=
        box(left, top, end - left, h, card, "", ref) +
        box(left + gap, top + h / 2 - 22, 44, 44, soft + rounded + bold, names[i]![0], alt ? item : "") +
        text(left + 98, top + h / 2 - 20, names[i] + " Studio", bold) +
        text(left + 98, top + h / 2 + 3, "Last payment   ·   " + places[i], small) +
        box(end - 424, top + h / 2 - 13, 78, 26, chip, i % 3 ? "Paid" : "Due") +
        text(end - 314, top + h / 2 - 10, `$${(i + 12) * 146}.00`, bold) +
        box(end - gap - 122, top + h / 2 - 18, 122, 36, action, "Open receipt", alt ? "" : item);
      top += h + 14 + (i % 2) * 4;
    }
    return page(
      alt ? "vendor-inset" : "receipt-inset",
      "Transactions",
      alt
        ? "For each transaction card, measure its left inset to the square vendor icon. Move icons only, top to bottom."
        : "Measure each Open receipt button’s right inset from its own card. Move buttons only, top to bottom.",
      alt ? "left" : "right",
      alt ? "left" : "right",
      top,
      content,
    );
  }
  if (f < 4) {
    const len = w - 332,
      h = 86;
    const body =
      box(x, y, len, 6 * h + 34, card) +
      repeat(6, i => {
        const top = y + 18 + h * i,
          end = x + len - 24 - (i % 3) * 16,
          a = end - 98 - gap - 68;
        return (
          (i ? box(x + 18, top - 1, len - 36, 1, line) : "") +
          box(x + 22, top + 21, 44, 44, soft + pill + bold, people[i]![0]) +
          text(x + 82, top + 21, people[i]!, bold) +
          text(x + 82, top + 44, places[i] + "   /   " + names[i], small) +
          box(a, top + 28, 68, 30, chip, alt ? "Active" : "Staff", ref) +
          box(end - 98, top + 24, 98, 38, i === 1 ? action : field, alt ? "Pause" : "Manage", item)
        );
      }) +
      box(x + w - 310, y, 310, 218, card) +
      text(x + w - 286, y + 18, "Access levels", bold) +
      repeat(
        3,
        i =>
          box(x + w - 286, y + 62 + i * 46, 64, 28, chip, ["Admin", "Staff", "Guest"][i]) +
          text(x + w - 206, y + 66 + i * 46, ["Full access", "Can edit", "View only"][i]!, small),
      ) +
      text(x + w - 302, y + 244, "Recent invitations", bold) +
      repeat(
        3,
        i =>
          text(x + w - 300, y + 286 + i * 34, people[i + 2]!, small) +
          box(x + w - 78, y + 284 + i * 34, 70, 26, chip, "Pending"),
      );
    return page(
      alt ? "pause-gap" : "role-gap",
      "Members",
      `In the members list, measure the horizontal gap from each ${alt ? "Active" : "Staff"} pill to its ${alt ? "Pause" : "Manage"} button. Move buttons only, top to bottom.`,
      "left",
      "right",
      y + 6 * h + 34,
      body,
    );
  }
  if (f < 6) {
    const cw = (w - 42) / 3;
    const content = repeat(6, i => {
      const left = x + (i % 3) * (cw + 21),
        top = y + Math.floor(i / 3) * 290;
      const h = 244 + (i % 3) * 10,
        k = 94 + ((i + seed) % 3) * 10;
      return (
        box(left, top, cw, h, card, "", alt ? ref : "") +
        box(
          left + 16,
          top + 16,
          cw - 32,
          k,
          soft + rounded + bold + "font-size:24px",
          places[i],
          alt ? "" : ref,
        ) +
        box(left + 16, top + 16 + k + gap, 80, 24, chip, "Collection", alt ? "" : item) +
        text(left + 111, top + 18 + k + gap, `${i + 8} assets`, small) +
        box(left + 16, top + h - gap - 38, cw - 32, 38, i % 2 ? field : action, "View files", alt ? item : "")
      );
    });
    return page(
      alt ? "gallery-padding" : "gallery-labels",
      "Collections",
      alt
        ? "Measure each View files button’s bottom inset in its own card. Move buttons only, in reading order across rows."
        : "Measure each vertical gap from the city preview’s bottom to the Collection chip underneath. Move chips only, in reading order across rows.",
      alt ? "bottom" : "top",
      "bottom",
      y + 556,
      content,
    );
  }
  if (f < 8) {
    const cw = (w - 54) / 4;
    const content = repeat(4, i => {
      const left = x + i * (cw + 18),
        top = y + (i % 2) * 16;
      const h = 44 + (i % 3) * 8;
      return (
        box(left, top, cw, h, i === 2 ? action : soft + rounded + bold, stages[i], alt ? "" : ref) +
        repeat(3, j => {
          const t = top + h + gap + j * 126,
            idx = (i + j) % 6;
          const contents =
            text(15, 13, names[idx] + "  /  " + ["Review", "Roadmap", "Research"][j], bold) +
            box(15, 57, 30, 30, soft + pill + bold, people[idx]![0], alt && j === 0 ? ref : "") +
            box(45 + gap, 58, 74, 28, field + small, "Team " + (i + 1), alt && j === 0 ? item : "");
          return box(left, t, cw, 110, card, contents, !alt && j === 0 ? item : "");
        })
      );
    });
    return page(
      alt ? "board-chips" : "board-headers",
      "Project board",
      alt
        ? "Only in the top card of each column, measure the horizontal gap from the round initial to the Team badge. Move badges only, left to right."
        : "Measure the vertical gap from each colored column header to the first card underneath. Move the first cards only, left to right.",
      alt ? "left" : "top",
      alt ? "right" : "bottom",
      y + 488,
      content,
    );
  }
  if (f < 10) {
    const p = (w - 42) / 3;
    const content = repeat(6, i => {
      const left = x + (i % 3) * (p + 21),
        top = y + Math.floor(i / 3) * 236;
      const inset = 16 + (i % 3) * 16;
      return (
        box(left, top, p, 216, card) +
        box(left + inset, top + 18, 50, 50, soft + pill + bold, people[i]![0], alt ? "" : ref) +
        box(
          left + inset + 50 + gap,
          top + 28,
          90,
          30,
          chip,
          ["Lead", "Producer", "Artist"][i % 3],
          alt ? "" : item,
        ) +
        text(left + 18, top + 88, people[i]!, bold + "font-size:18px") +
        box(left + 18, top + 148, 84, 38, field, "Profile", alt ? ref : "") +
        box(left + 102 + gap, top + 148, 100, 38, action, "Message", alt ? item : "")
      );
    });
    return page(
      alt ? "directory-cta" : "directory-roles",
      "Directory",
      alt
        ? "Measure the horizontal gaps between Profile and Message in each directory tile. Move Message buttons only, in reading order across rows."
        : "Measure the horizontal gaps from each avatar to the adjacent role pill. Move pills only, in reading order across rows.",
      "left",
      "right",
      y + 452,
      content,
    );
  }
  if (f < 12) {
    const step = (w - 54) / 4;
    const content = repeat(4, i => {
      const left = x + i * (step + 18),
        top = y + (i % 3) * 19;
      const h = 438 - (i % 3) * 30;
      return (
        box(left, top, step, h, card, "", ref) +
        box(
          left + gap,
          top + gap,
          step - 2 * gap,
          106,
          (i % 2 ? soft : accent) + rounded + bold + "font-size:32px",
          `${12 + i * 4}°`,
          alt ? "" : item,
        ) +
        text(left + 22, top + 155, places[i]!, bold + "font-size:20px;") +
        text(left + 22, top + 186, "Local conditions", small) +
        repeat(3, j => box(left + 22, top + 220 + j * 24, 72 + ((i + j) % 3) * 24, 8, line + pill)) +
        box(left + gap, top + h - 60, 112, 38, action, "Forecast", alt ? item : "")
      );
    });
    return page(
      alt ? "forecast-inset" : "temperature-inset",
      "City forecasts",
      alt
        ? "Measure each Forecast button’s left inset from its own weather card. Move buttons only, left to right."
        : "Measure each colored temperature tile’s top inset from its own weather card. Move temperature tiles only, left to right.",
      alt ? "left" : "top",
      alt ? "left" : "top",
      y + 465,
      content,
    );
  }
  if (f < 14) {
    const content =
      box(x, y, 224, 414, card) +
      text(x + 24, y + 24, "Labels", bold) +
      repeat(
        6,
        i =>
          box(x + 22, y + 72 + i * 51, 14, 14, accent + pill) + text(x + 50, y + 69 + i * 51, names[i]!, small),
      ) +
      repeat(count, i => {
        const left = x + 250 + (i % 2) * 54,
          top = y + 114 * i;
        const end = x + w - (i % 3) * 20;
        return (
          box(left, top, end - left, 96, soft + "border-radius:16px 16px 16px 2px;", "", ref) +
          text(left + 22, top + 14, people[i]!, bold) +
          text(
            left + 22,
            top + 43,
            [
              "Please review the latest draft.",
              "Can we move the deadline?",
              "All tests passed.",
              "The client approved the artwork.",
              "Released this morning.",
            ][i]!,
          ) +
          box(end - gap - 90, top + gap, 90, 32, field + small, `${11 + i}:43`, item)
        );
      });
    const side = alt ? "top" : "right";
    return page(
      alt ? "thread-top" : "thread-right",
      "Inbox",
      `Measure the ${side} inset from each message bubble to the timestamp badge inside it. Move badges only, top to bottom.`,
      side,
      side,
      y + 114 * count,
      content,
    );
  }
  const span = (w - 24) / 2;
  const content = repeat(4, i => {
    const left = x + (i % 2) * (span + 24),
      top = y + Math.floor(i / 2) * 244;
    const bw = 94 + (i % 3) * 19;
    return (
      box(left, top, span, 220, card) +
      text(left + 20, top + 14, ["Storage", "Compute", "Bandwidth", "Events"][i]!, bold) +
      box(left + 20, top + 60, bw, 30, chip, "Used", alt ? "" : ref) +
      box(left + 20 + bw + gap, top + 60, 108, 30, field + small, "Remaining", alt ? "" : item) +
      box(left + 20, top + 119, span - 40, 16, line + pill, "", alt ? ref : "") +
      box(left + 20, top + 119, Math.floor(span * (0.22 + i * 0.13)), 16, accent + pill) +
      box(left + 20, top + 135 + gap, 98, 36, action, "Manage", alt ? item : "")
    );
  });
  return page(
    alt ? "usage-action" : "usage-key",
    "Usage limits",
    alt
      ? "Measure vertical gaps from each progress bar’s bottom to Manage underneath. Move buttons only, in reading order across rows."
      : "Measure the horizontal gaps from Used to Remaining in each usage panel. Move Remaining boxes only, in reading order across rows.",
    alt ? "top" : "left",
    alt ? "bottom" : "right",
    y + 464,
    content,
  );
}
