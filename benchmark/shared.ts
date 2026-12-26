import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sha } from "./cases";

export const SKILL_NAME = "perfectly-aligned";
export const SKILL_FILES = ["SKILL.md", "agents/openai.yaml", "scripts/measure.cjs"] as const;

export const readText = (path: string) => readFile(path, "utf8");
export const readJson = (...parts: string[]) => Bun.file(join(...parts)).json();
export const digest = async (path: string) => sha(await readFile(path));
export const storeJson = (path: string, value: unknown) =>
  writeFile(path, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });

export async function skillHashes(dir: string) {
  const hashes = await Promise.all(
    SKILL_FILES.map(name => digest(join(dir, SKILL_NAME, name))),
  );
  return { artifact: sha(hashes.join("/")), script: hashes[2]! };
}

export async function fingerprint(dir: string): Promise<string> {
  return (await skillHashes(dir)).artifact;
}

export async function readdirDirs(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter(entry => entry.isDirectory() && !entry.name.startsWith("."))
    .map(entry => entry.name)
    .sort();
}

export function isPngWithSize(bytes: Buffer, width: number, height: number): boolean {
  return (
    bytes.length >= 24 &&
    bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
    bytes.subarray(12, 16).toString("ascii") === "IHDR" &&
    bytes.readUInt32BE(16) === width &&
    bytes.readUInt32BE(20) === height
  );
}

// Exact full-enumeration paired-block bootstrap over at most 6 blocks.
export function bootstrapInterval(net: number[], total: number): [number, number] | null {
  assert(net.length >= 1 && net.length <= 6, "Exact paired bootstrap supports 1 to 6 blocks.");
  if (new Set(net).size <= 1) return null;
  let sums = [0];
  for (const _ of net) sums = sums.flatMap(sum => net.map(n => sum + n));
  sums.sort((a, b) => a - b);
  const percentile = (p: number) => (100 * sums[Math.ceil(p * sums.length) - 1]!) / total;
  return [percentile(0.025), percentile(0.975)];
}
