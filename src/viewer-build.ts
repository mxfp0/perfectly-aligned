import { resolve } from "node:path";

export async function buildViewer(): Promise<string> {
  const result = await Bun.build({
    entrypoints: [resolve(import.meta.dir, "viewer.ts")],
    target: "browser",
    format: "iife",
    minify: true,
  });
  const script = result.outputs[0];
  if (!script) throw new Error("Could not bundle inspector");
  const bundled = await script.text();
  const template = await Bun.file(resolve(import.meta.dir, "viewer.html")).text();
  const license = await Bun.file(resolve(import.meta.dir, "fonts/LICENSE")).text();
  return template.replace(
    "__SCRIPT__",
    () => `/* DejaVu Sans Mono Bold 2.37\n${license.trim()}\n*/\n${bundled}`,
  );
}
