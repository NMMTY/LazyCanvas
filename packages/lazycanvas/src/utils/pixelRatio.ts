import type { ICanvas } from "../types";

const ratios = new WeakMap<object, number>();

/** Records that `canvas` holds `ratio` device pixels for every pixel of the scene. */
export function setPixelRatio(canvas: ICanvas, ratio: number): void {
  if (ratio === 1) ratios.delete(canvas as object);
  else ratios.set(canvas as object, ratio);
}

/** How many device pixels of `canvas` there are for every pixel of the scene (`1` unless set). */
export function pixelRatioOf(canvas: ICanvas | undefined | null): number {
  return (canvas && ratios.get(canvas as object)) || 1;
}

/** The pixel ratio of the canvas a context draws on. */
export function contextRatio(ctx: unknown): number {
  return pixelRatioOf((ctx as { canvas?: ICanvas } | null)?.canvas);
}

/**
 * A CSS filter with its lengths in device pixels: the canvas reads `blur(4px)` in pixels of the
 * canvas, whatever the transform, so on a canvas with `ratio` the lengths are `ratio` times longer.
 */
export function scaleFilter(filter: string, ratio: number): string {
  if (ratio === 1) return filter;
  return filter.replace(/(-?\d*\.?\d+)px/g, (_, n: string) => `${Number(n) * ratio}px`);
}

/** The size of `canvas` in pixels of the scene: what `100%`, `vw` and `vh` measure. */
export function sceneSize(canvas: ICanvas): { width: number; height: number } {
  const ratio = pixelRatioOf(canvas);
  return { width: canvas.width / ratio, height: canvas.height / ratio };
}
