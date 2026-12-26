import type { Locator, Page } from "playwright-core";
import sharp from "sharp";
import { shuffled } from "../cases";
import type { FieldCase, Move, PeerGroup, Rect, Scenario } from "./types";

type Peer = Rect & { index: number; text: string };
async function visible(locator: Locator): Promise<Peer[]> {
  return locator.evaluateAll(els =>
    els.flatMap((e, index) => {
      const { left, top, right, bottom, width: w, height: h } = e.getBoundingClientRect();
      const style = getComputedStyle(e);
      if (
        w < 6 ||
        h < 6 ||
        left < -0.5 ||
        right > innerWidth + 0.5 ||
        top < 0 ||
        bottom > innerHeight ||
        style.visibility !== "visible" ||
        Number(style.opacity) === 0
      )
        return [];
      const visible = [0.23, 0.5, 0.77].some(v => {
        const el = document.elementFromPoint(left + v * w, top + h / 2);
        return el && (e.contains(el) || el.contains(e));
      });
      if (!visible) return [];
      const text = (
        e.textContent?.trim() ||
        e.getAttribute("aria-label") ||
        e.getAttribute("title") ||
        e.id ||
        e.tagName
      )
        .replace(/\s+/g, " ")
        .slice(0, 90);
      return [{ index, text, left, top, right, bottom }];
    }),
  );
}

function edge(rect: Rect, group: PeerGroup) {
  const [a, b] = group.axis === "x" ? [rect.left, rect.right] : [rect.top, rect.bottom];
  return group.edge === "end" ? b : group.edge === "center" ? (a + b) / 2 : a;
}

function pixels(r: Rect, scale: number): Rect {
  return { left: r.left * scale, top: r.top * scale, right: r.right * scale, bottom: r.bottom * scale };
}

function separate(a: Rect, b: Rect, gap: number) {
  return a.right + gap < b.left || a.left - gap > b.right || a.bottom + gap < b.top || a.top - gap > b.bottom;
}

async function apply(locator: Locator, x: number, y: number) {
  return locator.evaluate(
    (element, { x, y }) => {
      const el = element as HTMLElement;
      const style = el.getAttribute("style");
      const display = getComputedStyle(el).display;
      if (display === "inline" && !(el instanceof SVGElement)) {
        el.style.setProperty("position", "relative", "important");
        el.style.setProperty("left", x + "px", "important");
        el.style.setProperty("top", y + "px", "important");
      } else {
        el.style.setProperty("translate", x + "px " + y + "px", "important");
      }
      const { left, top, right, bottom } = el.getBoundingClientRect();
      return { style, rect: { left, top, right, bottom } };
    },
    { x, y },
  );
}
async function restore(locator: Locator, style: string | null) {
  await locator.evaluate(
    (el, style) => (style === null ? el.removeAttribute("style") : el.setAttribute("style", style)),
    style,
  );
}

async function checkDiff(clean: Buffer, screen: Buffer, moves: Move[], scale: number) {
  const decode = (png: Buffer) => sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [a, b] = await Promise.all([decode(clean), decode(screen)]);
  if (a.info.width !== b.info.width || a.info.height !== b.info.height || a.info.channels !== b.info.channels) {
    throw Error(
      `Screenshot dimensions changed: ${a.info.width}x${a.info.height} vs ${b.info.width}x${b.info.height}`,
    );
  }
  const { width, channels } = a.info;
  let stray = 0;
  const halo = 8 * scale;
  for (let i = 0; i < a.data.length; i += channels) {
    if (a.data[i] === b.data[i] && a.data[i + 1] === b.data[i + 1] && a.data[i + 2] === b.data[i + 2]) continue;
    const x = (i / channels) % width,
      y = Math.floor(i / channels / width);
    const inside = (r: Rect, d: number) =>
      x >= r.left - d && x < r.right + d && y >= r.top - d && y < r.bottom + d;
    const move = moves.find(m => inside(m.moved, 0) || inside(m.before, 0));
    if (move) {
      // Only count visible signal. A full-width text box can contain a separate, stationary link.
      const contrast = Math.max(
        Math.abs(a.data[i]! - b.data[i]!),
        Math.abs(a.data[i + 1]! - b.data[i + 1]!),
        Math.abs(a.data[i + 2]! - b.data[i + 2]!),
      );
      if (contrast < 24) continue;
      move.changed++;
      const r = move.hit;
      r.left = Math.min(r.left, x);
      r.top = Math.min(r.top, y);
      r.right = Math.max(r.right, x + 1);
      r.bottom = Math.max(r.bottom, y + 1);
    } else if (!moves.some(m => inside(m.moved, halo) || inside(m.before, halo))) stray++;
  }
  if (stray || moves.some(m => m.changed < 10 * scale * scale))
    throw Error(`${stray} outside, signals: ${JSON.stringify(moves)}`);
  for (const { hit, moved } of moves) {
    hit.left = Math.max(hit.left, moved.left);
    hit.top = Math.max(hit.top, moved.top);
    hit.right = Math.min(hit.right, moved.right);
    hit.bottom = Math.min(hit.bottom, moved.bottom);
    if (hit.left >= hit.right || hit.top >= hit.bottom) throw Error("No changed pixels on the target");
  }
}

const take = (page: Page) => page.screenshot({ animations: "disabled", caret: "hide" });

export async function capture(page: Page, scene: Scenario, scale: number, id: string, shifts: number[]) {
  await scene.open(page);
  await page.mouse.move(1, 1);
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important}" });
  await page.evaluate(() => document.fonts.ready);
  await take(page);
  await page.waitForTimeout(350);
  const clean = await take(page);
  const groups: FieldCase["groups"] = [];
  const choices = [];
  for (const g of scene.groups) {
    const loc = page.locator(g.selector);
    const peers = await visible(loc);
    const values = peers.map(p => edge(p, g));
    if (peers.length < 3 || Math.max(...values) - Math.min(...values) > 0.5)
      throw Error(`${g.label}: unaligned or too few peers ${JSON.stringify(values)}`);
    groups.push({ label: g.label, axis: g.axis, edge: g.edge ?? "start", peers: peers.length });
    choices.push({ g, loc, peers });
  }
  const moves: Move[] = [];
  const undo: (() => Promise<void>)[] = [];
  // Hash simple group labels, never Playwright objects or the answers.
  for (const label of shuffled(
    groups.map(g => g.label),
    id,
  )) {
    if (moves.length === shifts.length) break;
    const { g, loc, peers } = choices.find(c => c.g.label === label)!;
    const amount = shifts[moves.length]!;
    const x = g.axis === "x" ? amount : 0,
      y = g.axis === "y" ? amount : 0;
    for (const peer of shuffled(peers, id + "/" + label)) {
      const expected = {
        left: peer.left + x,
        top: peer.top + y,
        right: peer.right + x,
        bottom: peer.bottom + y,
      };
      if (
        expected.left < 0 ||
        expected.top < 0 ||
        expected.right > scene.width ||
        expected.bottom > scene.height ||
        moves.some(m => !separate(m.moved, pixels(expected, scale), 6 * scale))
      )
        continue;
      const item = loc.nth(peer.index);
      const { style, rect } = await apply(item, x, y);
      const reset = () => restore(item, style);
      const keys = ["left", "top", "right", "bottom"] as const;
      if (keys.some(k => Math.abs(rect[k] - expected[k]) > 0.001)) {
        await reset();
        continue;
      }
      undo.push(reset);
      moves.push({
        group: label,
        index: peer.index,
        text: peer.text,
        before: pixels(peer, scale),
        moved: pixels(rect, scale),
        hit: { left: Infinity, top: Infinity, right: 0, bottom: 0 },
        dx: -x * scale,
        dy: -y * scale,
        changed: 0,
      });
      break;
    }
  }
  if (moves.length !== shifts.length)
    throw Error(`Needed ${shifts.length} disjoint translations, got ${moves.length}`);
  const screen = await take(page);
  for (const reset of undo.reverse()) await reset();
  if (!clean.equals(await take(page))) throw Error("Clean screenshot diverged after restoring styles");
  await checkDiff(clean, screen, moves, scale);
  return { clean, screen, groups, moves };
}
