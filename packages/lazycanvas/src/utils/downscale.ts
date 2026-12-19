import type { ICanvas, ICanvasAdapter } from "../types";
import { createSurface } from "./createSurface";

/** Halved copies of an image, each made from the one before. They go when the image does. */
const halves = new WeakMap<object, ICanvas[]>();

/**
 * The picture to draw when `image` is shrunk to `width`×`height` canvas pixels.
 *
 * Shrinking in one step reads only a few source pixels for each target pixel once the picture is more
 * than twice as large, so thin lines break up into dots. Canvases differ in whether
 * `imageSmoothingQuality` helps with that, so the picture is halved until one step is left.
 */
export function downscaled(
  image: any,
  width: number,
  height: number,
  adapter: ICanvasAdapter,
): any {
  let w: number = image.naturalWidth || image.width;
  let h: number = image.naturalHeight || image.height;
  if (!(width > 0 && height > 0)) return image;

  let source = image;
  const levels = halves.get(image) ?? [];
  for (let i = 0; w >= width * 2 && h >= height * 2 && w > 1 && h > 1; i++) {
    const nw = Math.ceil(w / 2);
    const nh = Math.ceil(h / 2);
    if (!levels[i]) {
      const next = createSurface(adapter, nw, nh);
      next.getContext("2d").drawImage(source, 0, 0, w, h, 0, 0, nw, nh);
      levels[i] = next;
      halves.set(image, levels);
    }
    source = levels[i];
    w = nw;
    h = nh;
  }
  return source;
}
