import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { fail, run, type Screenshot } from "./command";
import { plot } from "./overlay";
import { rasterize } from "./raster";

declare const VIEWER_HTML: string;

function png(frame: Screenshot) {
  const { width, height, data } = frame;
  return PNG.sync.write(Object.assign(new PNG(), { width, height, data }), { deflateLevel: 6 });
}

run({
  portable: true,
  async read(path) {
    const bytes = await readFile(path);
    if (bytes.length < 24 || bytes.toString("hex", 0, 8) !== "89504e470d0a1a0a")
      throw new Error("Expected a PNG screenshot. Capture or export the image as PNG.");
    if (bytes.readUInt32BE(16) * bytes.readUInt32BE(20) > 64_000_000)
      throw new Error("Screenshot is too large. Capture the relevant viewport or crop it first.");
    const image = PNG.sync.read(bytes);
    const { data } = image;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data.readUInt8(i + 3);
      if (alpha === 255) continue;
      for (let j = i; j < i + 3; j++) data[j] = Math.round(255 + ((data.readUInt8(j) - 255) * alpha) / 255);
      data[i + 3] = 255;
    }
    return image;
  },
  async draw(frame, layout, mode, step, selection) {
    rasterize(frame, plot(layout, mode, step, selection));
    return png(frame);
  },
  async viewer(frame) {
    return { source: png(frame), template: VIEWER_HTML };
  },
}).catch(fail);
