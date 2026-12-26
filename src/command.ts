import { mkdir, mkdtemp, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, parse, resolve } from "node:path";
import { parseArgs } from "node:util";
import { version } from "../package.json";
import { analyze, type Layout } from "./analyze";
import { compare, type Selection } from "./compare";
import { groupContext, type Boundary } from "./context";
import type { Box } from "./geometry";
import { snapPoint } from "./guides";
import { modes, type Mode } from "./plot";

export type Screenshot = { data: Buffer; width: number; height: number; lossy?: boolean };
type Renderer = {
  read(path: string): Promise<Screenshot>;
  draw(image: Screenshot, layout: Layout, mode: Mode, step: number, selection?: Selection): Promise<Buffer>;
  viewer(image: Screenshot): Promise<{ source: Buffer; template: string }>;
  portable?: boolean;
};

const SUMMARY_LIMITS = {
  regions: 40,
  boxes: 40,
  labelGaps: 12,
  guides: 8,
  gaps: 40,
  groups: 12,
  groupMembers: 40,
  groupGaps: 20,
  closerOutside: 12,
  groupContext: 12,
} as const;

function focusBox(text: string): Box {
  const fields = text.split(",");
  if (fields.length !== 4 || !fields.every(n => /^\d+$/.test(n))) {
    throw new Error("Use --focus left,top,right,bottom with four integer pixel coordinates.");
  }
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
    if (!/^\d+,\d+$/.test(snap) || x === undefined || y === undefined || x > layout.width || y > layout.height) {
      throw new Error("Use --snap x,y with integer coordinates inside the screenshot.");
    }
    return { kind: "guide", point: snapPoint(layout, { x, y }, 8, boxesOnly) };
  }
  if (pair !== undefined) {
    const [a, b] = pair.split(",").map(id => {
      if (id.startsWith("G")) return layout.groups.find(group => group.id === id);
      if (id.startsWith("B")) return layout.boxes.find(box => box.id === id);
      return layout.regions[Number(id) - 1];
    });
    if (!/^[GB]?[1-9]\d*,[GB]?[1-9]\d*$/.test(pair) || !a || !b || a === b) {
      throw new Error("Use --pair id,id with two different region, box or group IDs from this screenshot.");
    }
    return { kind: "regions", a, b };
  }
  return undefined;
}

async function protectInput(input: string, outputs: (string | undefined)[]) {
  const source = await stat(input);
  for (const path of outputs) {
    if (!path) continue;
    const target = await stat(path).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ENOENT") throw err;
    });
    if (target && source.dev === target.dev && source.ino === target.ino) {
      throw new Error("Choose a different output prefix to preserve the input.");
    }
  }
}

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

function summary(layout: Layout, context?: Boundary[]) {
  function rows(items: Layout["regions"] | Layout["boxes"], limit: number) {
    return items.slice(0, limit).map(({ id, left, top, right, bottom }) => [id, left, top, right, bottom]);
  }
  const regions = rows(layout.regions, SUMMARY_LIMITS.regions);
  const boxes = rows(layout.boxes, SUMMARY_LIMITS.boxes);
  const guides = layout.guides.slice(0, SUMMARY_LIMITS.guides).map(({ edge, at, source, members }) => ({
    edge,
    at,
    source,
    count: members.length,
    offsets: Object.fromEntries(members.filter(m => m.offset !== 0).map(m => [m.id, m.offset])),
  }));

  const truncated: Record<string, { shown: number; total: number }> = {};
  const track = (key: string, shown: number, total: number) => {
    if (total > shown) truncated[key] = { shown, total };
  };
  track("regions", regions.length, layout.regions.length);
  track("boxes", boxes.length, layout.boxes.length);
  track("labelGaps", Math.min(SUMMARY_LIMITS.labelGaps, layout.labelGaps.length), layout.labelGaps.length);
  track("guides", guides.length, layout.guides.length);
  track("gaps", Math.min(SUMMARY_LIMITS.gaps, layout.gaps.length), layout.gaps.length);
  track("groups", Math.min(SUMMARY_LIMITS.groups, layout.groups.length), layout.groups.length);
  track("groupGaps", Math.min(SUMMARY_LIMITS.groupGaps, layout.groupGaps.length), layout.groupGaps.length);
  track(
    "closerOutside",
    Math.min(SUMMARY_LIMITS.closerOutside, layout.closerOutside.length),
    layout.closerOutside.length,
  );
  if (context) {
    track("groupContext", Math.min(SUMMARY_LIMITS.groupContext, context.length), context.length);
  }

  const groups = layout.groups.slice(0, SUMMARY_LIMITS.groups).map(({ id, source, members, inside }) => {
    if (members.length > SUMMARY_LIMITS.groupMembers) {
      track(`group.${id}.members`, SUMMARY_LIMITS.groupMembers, members.length);
    }
    if (inside.length > SUMMARY_LIMITS.groupMembers) {
      track(`group.${id}.inside`, SUMMARY_LIMITS.groupMembers, inside.length);
    }
    return {
      id,
      source,
      members: members.slice(0, SUMMARY_LIMITS.groupMembers),
      inside: inside.slice(0, SUMMARY_LIMITS.groupMembers),
    };
  });

  return {
    width: layout.width,
    height: layout.height,
    focus: layout.focus,
    regionCount: layout.regions.length,
    boxCount: layout.boxes.length,
    columns: ["id", "left", "top", "right", "bottom"],
    regions,
    boxes,
    labelGaps: layout.labelGaps.slice(0, SUMMARY_LIMITS.labelGaps),
    guides,
    gaps: layout.gaps.slice(0, SUMMARY_LIMITS.gaps),
    groups,
    groupGaps: layout.groupGaps.slice(0, SUMMARY_LIMITS.groupGaps),
    closerOutside: layout.closerOutside.slice(0, SUMMARY_LIMITS.closerOutside),
    ...(Object.keys(truncated).length ? { truncated } : {}),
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
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });
  const command = renderer.portable
    ? "node scripts/measure.cjs screenshot.png"
    : "bun run measure <screenshot>";
  const usage = `${command} [--mode spacing|groups|guides|ids|boxes|grid] [--grid 64] [--out prefix] [--html]
Writes an annotated PNG and JSON report ${renderer.portable ? "in a new temporary directory" : "beside the input"} by default.
--snap x,y    Snap a point to guides within 8 image pixels (guides or boxes mode).
--mode ids    Label each detected region with its JSON ID.
--mode boxes  Label flat fills and nested controls with B IDs.
--mode groups Compare gaps inside and outside groups. Include nearby rules and enclosures when visible.
--focus left,top,right,bottom  Detect inside a panel in original image pixels. IDs are local to this run.
--group 1,2   Specify related regions. Repeat for more groups. Replaces suggestions.
--pair id,id  Compare regions, boxes or groups, for example --pair B1,B2.
--grid 0      Hide the background grid.
--html        Include a self-contained inspector.
--full        Print all measurements as JSON.
--version     Print the tool version.`;
  if (values.help) return console.log(usage);
  if (values.version) return console.log(`perfectly-aligned ${version}`);
  const input = positionals[0];
  if (!input || positionals.length !== 1) throw new Error(usage);
  if (values.out?.trim() === "") throw new Error("Use --out with a nonempty output prefix.");
  const defaultMode = values.group ? "groups" : "spacing";
  const requested = modes.find(m => (values.mode ?? defaultMode) === m);
  if (!requested || requested === "original") {
    throw new Error("Use --mode spacing, groups, guides, ids, boxes or grid.");
  }
  if (values.snap !== undefined && values.mode !== undefined && requested !== "guides" && requested !== "boxes") {
    throw new Error("Use --snap with --mode guides or --mode boxes.");
  }
  const mode = values.snap === undefined || requested === "boxes" ? requested : "guides";
  if (!values.grid || !/^\d+$/.test(values.grid)) {
    throw new Error("Use --grid with an integer size from 1 to 8192, or 0 to disable the background grid.");
  }
  const step = Number(values.grid);
  if (!Number.isInteger(step) || step < 0 || step > 8192 || (step === 0 && mode === "grid")) {
    throw new Error("Use --grid with an integer size from 1 to 8192, or 0 to disable the background grid.");
  }
  const image = await renderer.read(input);
  const { data, width, height, lossy } = image;
  const focus = values.focus === undefined ? undefined : focusBox(values.focus);
  const layout = analyze(data, width, height, values.group, focus, lossy ? { lossy } : undefined);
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
      .replace("__STATE__", () => safeInlineJson({ layout, mode, step, selection, stem: name }));
    await writeFile(files.html, html);
  }
  await writeFile(files.png, await renderer.draw(image, layout, mode, step, selection));
  await writeFile(files.json, JSON.stringify(report, null, 2) + "\n");
  if (renderer.portable && !values.full) {
    const snap = selection?.kind === "guide" ? selection.point : undefined;
    console.log(
      JSON.stringify({
        files,
        groupContext: context?.slice(0, SUMMARY_LIMITS.groupContext),
        ...summary(layout, context),
        snap,
        comparison,
      }),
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
