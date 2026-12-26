import sharp from "sharp";
import { fail, run, type Screenshot } from "./command";
import { overlay } from "./overlay";
import { buildViewer } from "./viewer-build";

function image({ data, width, height }: Screenshot) {
  return sharp(data, { raw: { width, height, channels: 4 } });
}

run({
  async read(path) {
    const input = sharp(path);
    const { format } = await input.metadata();
    const {
      data,
      info: { width, height },
    } = await input
      .autoOrient()
      .flatten({ background: "white" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, width, height, lossy: format === "jpeg" || format === "webp" || format === "heif" };
  },
  async draw(frame, layout, mode, step, selection) {
    const layer = Buffer.from(overlay(layout, mode, step, selection));
    return image(frame)
      .composite([{ input: layer }])
      .png()
      .toBuffer();
  },
  async viewer(frame) {
    return { source: await image(frame).png().toBuffer(), template: await buildViewer() };
  },
}).catch(fail);
