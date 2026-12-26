import type { Layout } from "./analyze";
import type { Selection } from "./compare";
import { heightOf, widthOf } from "./geometry";
import { labelPaths } from "./labels";
import { cyan, ink, plot, type Mode } from "./plot";

export { between, compare, nestedPair, overlaps, type Selectable, type Selection } from "./compare";
export { amber, cyan, ink, modes, plot, violet, type Mark, type Mode, type Plot } from "./plot";

export function overlay(
  layout: Layout,
  mode: Mode,
  step: number,
  selection?: Selection,
  displayWidth?: number,
): string {
  const { width: w, height: h } = layout;
  const { u, marks } = plot(layout, mode, step, selection, displayWidth);
  const parts = marks.map(mark => {
    switch (mark.kind) {
      case "grid": {
        const { size, stroke, alpha } = mark;
        return `<defs><pattern id="g${size}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">
          <path d="M0 ${size}V0H${size}" fill="none" stroke="${ink}" stroke-width="${3 * stroke}" opacity="${alpha}"/>
          <path d="M0 ${size}V0H${size}" fill="none" stroke="${cyan}" stroke-width="${1.5 * stroke}" opacity="${alpha}"/>
        </pattern></defs><rect width="${w}" height="${h}" fill="url(#g${size})"/>`;
      }
      case "line": {
        const { x, y, x2, y2, color, dashed } = mark;
        const path = `M${x} ${y}L${x2} ${y2}`;
        const dash = dashed ? ` stroke-dasharray="${4 * u} ${3 * u}" opacity=".82"` : "";
        return `<path d="${path}" stroke="${ink}" stroke-width="${2.5 * u}" opacity=".45"/>
          <path d="${path}" stroke="${color}" stroke-width="${u}"${dash}/>`;
      }
      case "outline": {
        const { box, color, opacity } = mark;
        const rect = `x="${box.left}" y="${box.top}" width="${widthOf(box)}" height="${heightOf(box)}"`;
        return `<g opacity="${opacity}"><rect ${rect} fill="none" stroke="${ink}" stroke-width="${2 * u}"/>
          <rect ${rect} fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="${u}"/></g>`;
      }
      case "tag": {
        const { x, y, tw, color, text, group } = mark;
        const target = group ? ` data-group="${group}"` : "";
        return `<rect${target} x="${x - tw / 2}" y="${y - 10 * u}" width="${tw}" height="${20 * u}" rx="${4 * u}" fill="${color}" stroke="${ink}" stroke-width="${u}"/>
          <g fill="${ink}">${labelPaths(text, x, y, u)}</g>`;
      }
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join("")}</svg>`;
}
