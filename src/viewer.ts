import { analyze, type Layout } from "./analyze";
import { between, compare, overlaps, type Selection } from "./compare";
import { groupContext } from "./context";
import { areaOf, heightOf, widthOf, type Box } from "./geometry";
import { alignmentTolerance, snapPoint, type Point, type Snap } from "./guides";
import { modes, overlay, type Mode } from "./overlay";

declare global {
  interface Window {
    initial: { layout: Layout; mode: Mode; step: number; selection?: Selection; stem?: string };
  }
}

const MAX_PIXELS = 64_000_000;

function get<K extends keyof HTMLElementTagNameMap>(tag: K, id: string) {
  const element = document.querySelector<HTMLElementTagNameMap[K]>(tag + "#" + id);
  if (!element) throw new Error("Missing " + id);
  return element;
}

const stage = get("div", "stage");
const image = get("img", "image");
const layer = get("div", "layer");
const hover = get("div", "hover");
const status = get("span", "status");
const size = get("span", "size");
const stepMenu = get("select", "step");
const clear = get("button", "clear");
const magnet = get("button", "snap");
const snapX = get("div", "snap-x");
const snapY = get("div", "snap-y");
const fileInput = get("input", "file");
const buttons = document.querySelectorAll<HTMLButtonElement>("[data-mode]");
let { layout, mode, step, selection } = window.initial;
let stem = window.initial.stem || "screenshot";
let start: Point | undefined;
let snapping = true;
let boundaries: ReturnType<typeof groupContext> | undefined;

const signed = (n: number) => (n > 0 ? "+" + n : String(n));
const itemName = (id: string | number) => (typeof id === "number" ? "#" + id : id);
const stageWidth = () => stage.clientWidth || layout.width;

function describeGuide(point: Point) {
  function label(axis: string, guide?: Snap) {
    if (!guide) return;
    const edge = guide.edge.startsWith("center") ? "center" : guide.edge + " edge";
    const count = guide.count > 1 ? `${guide.count} ${edge}s` : edge;
    const offset = guide.offset ? ` (${signed(guide.offset)} px)` : "";
    return `${axis} ${guide.at} · ${count}${offset}`;
  }
  return (
    [label("x", point.snapX), label("y", point.snapY)].filter(Boolean).join("   /   ") ||
    `Free · x ${point.x} · y ${point.y} px`
  );
}

function describe() {
  if (mode === "original") return "Original screenshot";
  if (selection?.kind === "guide") return describeGuide(selection.point);
  if (selection?.kind === "ruler") {
    const { a, b } = selection;
    return `Horizontal ${Math.abs(b.x - a.x)} px · Vertical ${Math.abs(b.y - a.y)} px`;
  }
  if (selection?.kind === "regions") {
    const { a, b } = selection;
    if (!b) {
      if ("members" in a) return `${a.id} · Regions ${a.members.join(", ")} · Select another group or region`;
      return `${itemName(a.id)} · x ${a.left}, y ${a.top} · ${widthOf(a)} × ${heightOf(a)} px · Pick a second region`;
    }
    const comparison = compare(selection);
    const insets = comparison?.insets;
    if (insets) {
      const { inner, outer, left, top, right, bottom } = insets;
      return `${itemName(inner)} inside ${itemName(outer)} · Left ${left} px · Top ${top} px · Right ${right} px · Bottom ${bottom} px`;
    }
    const gap = between(a, b);
    const delta = comparison?.delta;
    const overlap = overlaps(a, b);
    return [
      `${itemName(a.id)} → ${itemName(b.id)}`,
      gap.x && `Horizontal gap ${gap.x} px`,
      gap.y && `Vertical gap ${gap.y} px`,
      `Left ${signed(gap.left)} px`,
      `Top ${signed(gap.top)} px`,
      overlap && delta && `Right ${signed(delta.right)} px`,
      overlap && delta && `Bottom ${signed(delta.bottom)} px`,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (mode === "boxes") {
    return layout.boxes.length
      ? "Select two boxes to compare their edges. Click inside a smaller box to select it."
      : "No distinct flat fills found. Try IDs or drag to measure.";
  }
  if (!layout.regions.length) return "No distinct regions found. Drag to measure.";
  if (mode === "groups") {
    const first = layout.groups[0];
    if (!first) return "No clear groups found. Use IDs to inspect individual regions.";
    const count = layout.groups.length;
    boundaries ??= groupContext(layout);
    const edge = boundaries.find(b => b.evidence) ?? boundaries[0];
    if (edge) {
      const { group, side, inside, outside, evidence } = edge;
      const cues = [
        evidence?.divider && "rule #" + evidence.divider,
        evidence?.surface && "enclosure " + evidence.surface,
      ].filter(Boolean);
      return [group, inside.px + " px inside", outside.px + " px " + side, ...cues].join(" · ");
    }
    return `${count} ${first.source} group${count === 1 ? "" : "s"} · Amber shows internal gaps. Select two units to compare.`;
  }
  if (mode === "guides") return "Click to pin a guide. Drag between edges to measure.";
  if (mode === "ids") return "Numbers match the JSON region IDs. Select two to compare.";
  if (mode === "grid") return "Drag to measure. Grid starts at the top left.";
  return "Select two regions to compare, or drag to measure.";
}

function draw() {
  for (const button of buttons) button.setAttribute("aria-pressed", String(mode === button.dataset.mode));
  stage.classList.toggle("clean", mode === "original");
  hover.hidden = snapX.hidden = snapY.hidden = true;
  magnet.disabled = mode === "original";
  magnet.setAttribute("aria-pressed", String(snapping));
  stepMenu.disabled = mode !== "spacing" && mode !== "grid";
  clear.hidden = !selection;
  const { focus } = layout;
  size.classList.toggle("focused", Boolean(focus));
  const area = focus ? ` · Focus ${focus.left},${focus.top} to ${focus.right},${focus.bottom}` : "";
  size.textContent = `${layout.width} × ${layout.height} px${area}`;
  stepMenu.value = String(step);
  status.textContent = describe();
  layer.innerHTML = overlay(layout, mode, step, selection, stage.clientWidth || undefined);
}

function reset() {
  selection = start = undefined;
  draw();
}

if (![...stepMenu.options].some(o => Number(o.value) === step)) {
  stepMenu.add(new Option(step + " px", String(step)));
}
stepMenu.onchange = () => {
  step = Number(stepMenu.value);
  if (mode === "grid" && !step) mode = "spacing";
  draw();
};
for (const button of buttons) {
  button.onclick = () => {
    mode = modes.find(m => button.dataset.mode === m) ?? "spacing";
    if (mode === "grid" && !step) step = 64;
    reset();
  };
}
clear.onclick = reset;
magnet.onclick = () => {
  snapping = !snapping;
  reset();
};
document.onkeydown = event => {
  if (event.key === "Escape") reset();
};

function locationOf(event: PointerEvent): Point {
  const rect = stage.getBoundingClientRect();
  const local = (pos: number, span: number) => Math.round(Math.max(0, Math.min(1, pos)) * span);
  return {
    x: local((event.clientX - rect.left) / rect.width, layout.width),
    y: local((event.clientY - rect.top) / rect.height, layout.height),
  };
}

function hit(point: Point, event: PointerEvent) {
  const pad = (2 * layout.width) / stageWidth();
  const contains = (r: Box) =>
    point.x >= r.left - pad && point.x < r.right + pad && point.y >= r.top - pad && point.y < r.bottom + pad;
  if (mode === "boxes") {
    return layout.boxes.filter(contains).sort((a, b) => areaOf(a) - areaOf(b))[0];
  }
  if (mode === "groups") {
    const id = document.elementFromPoint(event.clientX, event.clientY)?.getAttribute("data-group");
    const group = id ? layout.groups.find(g => g.id === id) : layout.groups.find(contains);
    if (group) return group;
  }
  return layout.regions.filter(contains).sort((a, b) => areaOf(a) - areaOf(b))[0];
}

function target(point: Point, event: PointerEvent) {
  const radius = Math.max(alignmentTolerance, Math.min(12, (6 * layout.width) / stageWidth()));
  return snapping && !event.altKey ? snapPoint(layout, point, radius, mode === "boxes") : point;
}

function drag(event: PointerEvent, point: Point): "unchanged" | "updated" | false {
  if (!start || Math.hypot(start.x - point.x, start.y - point.y) <= (2 * layout.width) / stageWidth()) {
    return false;
  }
  const a = target(start, event);
  const b = target(point, event);
  if (
    selection?.kind === "ruler" &&
    selection.a.x === a.x &&
    selection.a.y === a.y &&
    selection.b.x === b.x &&
    selection.b.y === b.y &&
    Boolean(selection.a.snapX) === Boolean(a.snapX) &&
    Boolean(selection.a.snapY) === Boolean(a.snapY) &&
    Boolean(selection.b.snapX) === Boolean(b.snapX) &&
    Boolean(selection.b.snapY) === Boolean(b.snapY)
  ) {
    return "unchanged";
  }
  selection = { kind: "ruler", a, b };
  return "updated";
}

stage.onpointerdown = event => {
  if (mode === "original" || event.button !== 0 || !event.isPrimary) return;
  start = locationOf(event);
  stage.setPointerCapture(event.pointerId);
};
stage.onpointermove = event => {
  if (mode === "original" || !event.isPrimary) return;
  const point = locationOf(event);
  if (start) {
    if (drag(event, point) === "updated") draw();
    return;
  }
  const guide = target(point, event);
  snapX.hidden = !guide.snapX;
  snapY.hidden = !guide.snapY;
  snapX.style.left = (100 * guide.x) / layout.width + "%";
  snapY.style.top = (100 * guide.y) / layout.height + "%";
  if (!selection) status.textContent = guide.snapX || guide.snapY ? describeGuide(guide) : describe();
  const r = mode === "guides" ? undefined : hit(point, event);
  if (r && "members" in r && !selection) {
    const gaps = r.inside.map(g => g.px + " px").join(", ");
    status.textContent = `${r.id} · Regions ${r.members.join(", ")}${gaps ? " · Inside " + gaps : ""}`;
  }
  hover.hidden = !r;
  if (r) {
    hover.style.left = (100 * r.left) / layout.width + "%";
    hover.style.top = (100 * r.top) / layout.height + "%";
    hover.style.width = (100 * widthOf(r)) / layout.width + "%";
    hover.style.height = (100 * heightOf(r)) / layout.height + "%";
  }
};
stage.onpointerup = event => {
  if (!start || !event.isPrimary) return;
  const point = locationOf(event);
  const dragged = drag(event, point);
  if (dragged) {
    start = undefined;
    if (dragged === "updated") draw();
    return;
  }
  if (mode === "guides") {
    selection = { kind: "guide", point: target(point, event) };
  } else {
    const hitRegion = hit(point, event);
    if (!hitRegion) return reset();
    if (selection?.kind === "regions" && !selection.b) {
      if (selection.a.id === hitRegion.id) return reset();
      selection.b = hitRegion;
    } else {
      selection = { kind: "regions", a: hitRegion };
    }
  }
  start = undefined;
  draw();
};
stage.onpointercancel = reset;
stage.onpointerleave = () => {
  hover.hidden = snapX.hidden = snapY.hidden = true;
  status.textContent = describe();
};

function canvasFor(source: ImageBitmap | HTMLImageElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas unavailable.");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return ctx;
}

async function openFile(file?: File | null) {
  if (!file) return;
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const { width, height } = bitmap;
      if (width * height > MAX_PIXELS) {
        status.textContent = "Screenshot is too large. Capture the relevant viewport or crop it first.";
        return;
      }
      const ctx = canvasFor(bitmap, width, height);
      const lossy = file.type === "image/jpeg" || file.type === "image/webp";
      layout = analyze(ctx.getImageData(0, 0, width, height).data, width, height, undefined, undefined, { lossy });
      boundaries = undefined;
      image.src = ctx.canvas.toDataURL();
      stem = file.name.replace(/\.[^.]+$/, "") || "screenshot";
      mode = "spacing";
      reset();
    } finally {
      bitmap.close();
    }
  } catch {
    status.textContent = "Could not read the image. Try a PNG, JPEG or WebP.";
  }
}

get("button", "open").onclick = () => fileInput.click();
fileInput.onchange = () => {
  void openFile(fileInput.files?.[0]);
  fileInput.value = "";
};
document.ondragover = event => event.preventDefault();
document.ondrop = event => {
  event.preventDefault();
  void openFile(event.dataTransfer?.files[0]);
};
document.onpaste = event => {
  const data = event.clipboardData;
  const file =
    data?.files[0] ??
    Array.from(data?.items ?? [])
      .find(item => item.kind === "file" && item.type.startsWith("image/"))
      ?.getAsFile();
  void openFile(file);
};

function saveBlob(blob: Blob, extension: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = stem + ".guides." + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

get("button", "json").onclick = () => {
  const grouped = mode === "groups" || layout.groups.some(group => group.source === "specified");
  const context = grouped ? (boundaries ??= groupContext(layout)) : undefined;
  const report = JSON.stringify(
    { ...layout, groupContext: context, selection, comparison: compare(selection) },
    null,
    2,
  );
  saveBlob(new Blob([report + "\n"], { type: "application/json;charset=utf-8" }), "json");
};
get("button", "png").onclick = async () => {
  try {
    await image.decode();
    const ctx = canvasFor(image, layout.width, layout.height);
    const svg = new Image();
    svg.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(overlay(layout, mode, step, selection));
    await svg.decode();
    ctx.drawImage(svg, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      ctx.canvas.toBlob(result => (result ? resolve(result) : reject(new Error("Export failed"))), "image/png"),
    );
    saveBlob(blob, "png");
  } catch {
    status.textContent = "PNG export failed. Try opening the standalone inspector.";
  }
};
new ResizeObserver(draw).observe(stage);
draw();
