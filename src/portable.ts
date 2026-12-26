import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { fail, run, type Screenshot } from "./command";
import { flattenAlpha } from "./pixels";
import { plot } from "./plot";
import { rasterize } from "./raster";

declare const VIEWER_HTML: string;

const MAX_PIXELS = 64_000_000;

function png(frame: Screenshot) {
  const { width, height, data } = frame;
  return PNG.sync.write(Object.assign(new PNG(), { width, height, data }), { deflateLevel: 6 });
}

run({
  portable: true,
  async read(path) {
    const bytes = await readFile(path);
    if (
      bytes.length < 24 ||
      bytes.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
      bytes.toString("ascii", 12, 16) !== "IHDR"
    ) {
      throw new Error("Expected a PNG screenshot. Capture or export the image as PNG.");
    }
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (width === 0 || height === 0) {
      throw new Error("Expected a PNG screenshot with non-zero dimensions.");
    }
    if (width * height > MAX_PIXELS) {
      throw new Error("Screenshot is too large. Capture the relevant viewport or crop it first.");
    }
    const image = PNG.sync.read(bytes);
    flattenAlpha(image.data);
    return image;
  },
  async draw(frame, layout, mode, step, selection) {
    // Copy pixels so draw() never mutates the caller's Screenshot buffer.
    const canvas: Screenshot = { width: frame.width, height: frame.height, data: Buffer.from(frame.data) };
    rasterize(canvas, plot(layout, mode, step, selection));
    return png(canvas);
  },
  async viewer(frame) {
    return { source: png(frame), template: VIEWER_HTML };
  },
}).catch(fail);
