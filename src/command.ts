import { mkdir, mkdtemp, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, parse, resolve } from "node:path";
import { parseArgs } from "node:util";
import { analyze, type Layout } from "./analyze";
import { groupContext } from "./context";
import type { Box } from "./geometry";
import { snapPoint } from "./guides";
import { compare, modes, type Mode, type Selection } from "./overlay";

export type Screenshot = { data: Buffer; width: number; height: number };
type Renderer = {
  read(path: string): Promise<Screenshot>;
  draw(image: Screenshot, layout: Layout, mode: Mode, step: number, selection?: Selection): Promise<Buffer>;
  viewer(image: Screenshot): Promise<{ source: Buffer; template: string }>;
  portable?: boolean;
};

function focusBox(text: string): Box {
  const fields = text.split(",");
  if (fields.length !== 4 || !fields.every(n => /^\d+$/.test(n)))
    throw new Error("Use --focus left,top,right,bottom with four integer pixel coordinates.");
  return {
    left: Number(fields[0]),
    top: Number(fields[1]),
    right: Number(fields[2]),
    bottom: Number(fields[3]),
  };
}

function select(layout: Layout, snap?: string, pair?: string, boxesOnly = false): Selection | undefined {
  if (snap !== undefined && pair !== undefined) throw new Error("Choose either --snap or --pair.");
  if (snap !== undefined) {
    const [x, y] = snap.split(",").map(Number);
    if (!/^\d+,\d+$/.test(snap) || x === undefined || y === undefined || x > layout.width || y > layout.height)
      throw new Error("Use --snap x,y with integer coordinates inside the screenshot.");
    return { kind: "guide", point: snapPoint(layout, { x, y }, 8, boxesOnly) };
  }
  if (pair !== undefined) {
    const [a, b] = pair.split(",").map(id => {
      if (id.startsWith("G")) return layout.groups.find(group => group.id === id);
      if (id.startsWith("B")) return layout.boxes.find(box => box.id === id);
      return layout.regions[Number(id) - 1];
    });
    if (!/^[GB]?[1-9]\d*,[GB]?[1-9]\d*$/.test(pair) || !a || !b || a === b)
      throw new Error("Use --pair id,id with two different region, box or group IDs from this screenshot.");
    return { kind: "regions", a, b };
  }
}

async function protectInput(input: string, outputs: (string | undefined)[]) {
  const source = await stat(input);
  for (const path of outputs) {
    if (!path) continue;
    const target = await stat(path).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ENOENT") throw err;
    });
    if (target && source.dev === target.dev && source.ino === target.ino)
      throw new Error("Choose a different output prefix to preserve the input.");
  }
}

function summary(layout: Layout) {
  function rows(items: Layout["regions"] | Layout["boxes"]) {
    return items.slice(0, 40).map(({ id, left, top, right, bottom }) => [id, left, top, right, bottom]);
  }
  const regions = rows(layout.regions);
  const guides = layout.guides.slice(0, 8).map(({ edge, at, source, members }) => ({
    edge,
    at,
    source,
    count: members.length,
    offsets: Object.fromEntries(
      members.filter(m => m.id <= regions.length && m.offset !== 0).map(m => [m.id, m.offset]),
    ),
  }));
  return {
    width: layout.width,
    height: layout.height,
    focus: layout.focus,
    regionCount: layout.regions.length,
    boxCount: layout.boxes.length,
    columns: ["id", "left", "top", "right", "bottom"],
    regions,
    boxes: rows(layout.boxes),
    labelGaps: layout.labelGaps.slice(0, 12),
    guides,
    gaps: layout.gaps.slice(0, 40),
    groups: layout.groups.slice(0, 12).map(({ id, source, members, inside }) => ({
      id,
      source,
      members: members.slice(0, 40),
      inside: inside.slice(0, 40),
    })),
    groupGaps: layout.groupGaps.slice(0, 20),
    closerOutside: layout.closerOutside.slice(0, 12),
  };
}

export async function run(renderer: Renderer) {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      mode: { type: "string" },
      group: { type: "string", multiple: true },
      focus: { type: "string" },
      grid: { type: "string", default: "64" },
      snap: { type: "string" },
      pair: { type: "string" },
      out: { type: "string" },
      html: { type: "boolean" },
      full: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const command = renderer.portable
    ? "node scripts/measure.cjs screenshot.png"
    : "bun run measure <screenshot>";
  const usage = `${command} [--mode spacing|groups|guides|ids|boxes|grid] [--grid 64] [--out prefix] [--html]
Writes an annotated PNG and JSON report ${renderer.portable ? "in a new temporary directory" : "beside the input"} by default.
--snap x,y    Snap a point to guides within 8 image pixels.
--mode ids    Label each detected region with its JSON ID.
--mode boxes  Label flat fills and nested controls with B IDs.
--mode groups Compare gaps inside and outside groups. Include nearby rules and enclosures when visible.
--focus left,top,right,bottom  Detect inside a panel in original image pixels. IDs are local to this run.
--group 1,2   Specify related regions. Repeat for more groups. Replaces suggestions.
--pair id,id  Compare regions, boxes or groups, for example --pair B1,B2.
--grid 0      Hide the background grid.
--html        Include a self-contained inspector.
--full        Print all measurements as JSON.`;
  if (values.help) return console.log(usage);
  const input = positionals[0];
  if (!input || positionals.length !== 1) throw new Error(usage);
  if (values.out?.trim() === "") throw new Error("Use --out with a nonempty output prefix.");
  const defaultMode = values.group ? "groups" : "spacing";
  const requested = modes.find(m => (values.mode ?? defaultMode) === m);
  if (!requested || requested === "original")
    throw new Error("Use --mode spacing, groups, guides, ids, boxes or grid.");
  const mode = values.snap === undefined || requested === "boxes" ? requested : "guides";
  const step = Number(values.grid);
  if (!Number.isInteger(step) || step < 0 || step > 8192 || !values.grid || (step === 0 && mode === "grid"))
    throw new Error("Use an integer grid size from 1 to 8192, or 0 to disable the background grid.");
  const image = await renderer.read(input);
  const { data, width, height } = image;
  const focus = values.focus === undefined ? undefined : focusBox(values.focus);
  const layout = analyze(data, width, height, values.group, focus);
  const selection = select(layout, values.snap, values.pair, mode === "boxes");
  const comparison = compare(selection);
  const context = mode === "groups" || values.group ? groupContext(layout) : undefined;
  const report = { ...layout, groupContext: context, selection, comparison };
  const { dir, name } = parse(input);
  const outputDir =
    renderer.portable && !values.out ? await mkdtemp(join(tmpdir(), "perfectly-aligned-")) : dir;
  const prefix = resolve(values.out ?? join(outputDir, name + ".guides"));
  const files = {
    png: prefix + ".png",
    json: prefix + ".json",
    html: values.html ? prefix + ".html" : undefined,
  };
  await protectInput(input, Object.values(files));
  await mkdir(dirname(prefix), { recursive: true });
  if (files.html) {
    const { template, source } = await renderer.viewer(image);
    const html = template
      .replace("__IMAGE__", () => "data:image/png;base64," + source.toString("base64"))
      .replace("__STATE__", () => JSON.stringify({ layout, mode, step, selection }));
    await writeFile(files.html, html);
  }
  await writeFile(files.png, await renderer.draw(image, layout, mode, step, selection));
  await writeFile(files.json, JSON.stringify(report, null, 2) + "\n");
  if (renderer.portable && !values.full) {
    const snap = selection?.kind === "guide" ? selection.point : undefined;
    console.log(
      JSON.stringify({ files, groupContext: context?.slice(0, 12), ...summary(layout), snap, comparison }),
    );
  } else {
    console.error(
      `${basename(input)} · ${width} × ${height} px · ${layout.regions.length} regions · ${prefix}.{png,json${values.html ? ",html" : ""}}`,
    );
    console.log(JSON.stringify(report));
  }
}

export function fail(err: unknown): void {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
