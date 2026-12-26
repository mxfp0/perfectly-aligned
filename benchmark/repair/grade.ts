import type { Browser } from "playwright-core";
import { join } from "node:path";
import { type Lengths, stylesheet } from "./pages";
import { allViews, compare, digest, equal, json, read, render, values, views } from "./core";
import { isPngWithSize } from "../shared";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";

export function edits(initial: Lengths, target: Lengths, actual: Lengths) {
  const keys = Object.keys(target);
  const required = keys.filter(k => initial[k] !== target[k]);
  const changed = keys.filter(k => initial[k] !== actual[k]);
  return {
    clean: required.length === 0,
    required,
    changed,
    unnecessary: changed.filter(k => !required.includes(k)),
    wrong: keys.filter(k => actual[k] !== target[k]),
  };
}

async function overlays(dir: string) {
  const files = await readdir(dir, { recursive: true }).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return [] as string[];
    throw err;
  });
  const reports = [];
  for (const file of files.filter(f => f.endsWith(".json"))) {
    const report = await json(dir, file).catch(() => null);
    if (!Array.isArray(report?.regions) || !Array.isArray(report?.groups)) continue;
    const png = join(dir, file.slice(0, -5) + ".png");
    const bytes = Buffer.from(
      await Bun.file(png)
        .arrayBuffer()
        .catch(() => new ArrayBuffer(0)),
    );
    if (isPngWithSize(bytes, report.width, report.height)) reports.push(file);
  }
  return reports.sort();
}

export async function grade(browser: Browser, source: string, run: string, output: string) {
  const css = await read(join(run, "theme.css")).catch(() => "");
  const initialSource = await read(join(source, "before", "theme.css"));
  const targetSource = await read(join(source, "reference", "theme.css"));
  const names = Array.from(initialSource.matchAll(/--([a-z-]+):/g), match => match[1]!);
  const initial = values(initialSource, names),
    target = values(targetSource, names);
  const review = await json(run, "review.json").catch(() => null);
  const feedback = typeof review?.feedback === "string" ? review.feedback : "";
  const evidence = typeof review?.evidence === "string" ? review.evidence : "";
  const skill = typeof review?.skill === "string" ? review.skill : "";
  const reports = await overlays(join(run, "checks"));
  const metadata = { skill, feedback, evidence, reports };
  let actual: Lengths;
  try {
    actual = values(css, names);
  } catch {
    return { ...metadata, valid: false, exact: false, reason: "Invalid or missing stylesheet" };
  }
  const change = edits(initial, target, actual);
  try {
    // Only render checked length values in the original page. Never run submitted scripts.
    await render(browser, await read(join(source, "page.html")), stylesheet(actual), output, allViews);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Page overflow"))
      return { ...metadata, ...change, valid: false, exact: false, reason: "Overflow" };
    throw e;
  }
  const frames = await compare(join(source, "reference"), output);
  const rerendered = await Promise.all(
    views.map(view => digest(join(run, "current", view.name + ".png")).catch(() => null)),
  );
  const verified = rerendered.every((hash, i) => hash === frames[i]!.hash);
  const geometry = frames.every(f => f.geometry);
  const supplied = frames.slice(0, views.length).every(f => f.pixels === 0);
  const exact = frames.every(f => f.pixels === 0) && (!change.clean || change.changed.length === 0);
  if (equal(actual, target)) assert(exact, "Exact stylesheet did not reproduce the target");
  return { ...metadata, ...change, actual, valid: true, exact, supplied, geometry, verified, frames };
}
