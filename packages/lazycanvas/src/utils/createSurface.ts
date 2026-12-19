import type { ICanvas, ICanvasAdapter } from "../types";

/**
 * A new off-screen canvas. `createCanvas` alone is not enough: an adapter given a canvas of the page
 * hands that one out, resized, and drawing anything aside would wipe the picture.
 */
export function createSurface(adapter: ICanvasAdapter, width: number, height: number): ICanvas {
  return adapter.createSurface?.(width, height) ?? adapter.createCanvas(width, height);
}
