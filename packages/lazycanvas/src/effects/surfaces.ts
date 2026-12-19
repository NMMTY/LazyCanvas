import type { ICanvas, ICanvasRenderingContext2D } from "../types";
import type { EffectEnv } from "./types";

/**
 * Draws `source` onto `ctx`, blurred. With `ctx.filter` the canvas does it. Without (Safari), the picture is
 * shrunk by halves and grown back, which is coarser but works everywhere.
 */
export function drawBlurred(
  env: Pick<EffectEnv, "width" | "height" | "createSurface" | "supportsFilter">,
  ctx: ICanvasRenderingContext2D,
  source: ICanvas,
  radius: number,
  extra = "",
): void {
  if (env.supportsFilter) {
    const filters = [radius > 0 ? `blur(${radius}px)` : "", extra].filter(Boolean).join(" ");
    if (filters) ctx.filter = filters;
    ctx.drawImage(source, 0, 0);
    ctx.filter = "none";
    return;
  }

  const steps = radius > 0 ? Math.max(1, Math.round(Math.log2(radius))) : 0;
  const sizes: Array<[number, number]> = [[env.width, env.height]];
  let picture = source;

  const resize = (from: number, to: number): void => {
    const [fw, fh] = sizes[from];
    const [tw, th] = sizes[to];
    const next = env.createSurface();
    next.ctx.drawImage(picture, 0, 0, fw, fh, 0, 0, tw, th);
    picture = next.surface;
  };

  for (let i = 1; i <= steps; i++) {
    const [w, h] = sizes[i - 1];
    sizes.push([Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2))]);
    resize(i - 1, i);
  }
  for (let i = steps; i > 0; i--) resize(i, i - 1);
  ctx.drawImage(picture, 0, 0);
}

/**
 * Copies the part of the canvas under a surface onto it. Where the surface sticks out of the canvas, the edge
 * pixels are stretched, so that a blur does not fade towards the border of the picture.
 */
export function sampleCanvas(
  ctx: ICanvasRenderingContext2D,
  canvas: ICanvas,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const right = Math.min(canvas.width, x + width);
  const bottom = Math.min(canvas.height, y + height);
  if (right <= left || bottom <= top) return;

  const w = right - left;
  const h = bottom - top;
  const dx = left - x;
  const dy = top - y;
  const after = { x: width - dx - w, y: height - dy - h };

  const copy = (
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    tx: number,
    ty: number,
    tw: number,
    th: number,
  ) => {
    if (tw > 0 && th > 0) ctx.drawImage(canvas, sx, sy, sw, sh, tx, ty, tw, th);
  };

  copy(left, top, w, h, dx, dy, w, h);
  copy(left, top, 1, h, 0, dy, dx, h);
  copy(right - 1, top, 1, h, dx + w, dy, after.x, h);
  copy(left, top, w, 1, dx, 0, w, dy);
  copy(left, bottom - 1, w, 1, dx, dy + h, w, after.y);
  copy(left, top, 1, 1, 0, 0, dx, dy);
  copy(right - 1, top, 1, 1, dx + w, 0, after.x, dy);
  copy(left, bottom - 1, 1, 1, 0, dy + h, dx, after.y);
  copy(right - 1, bottom - 1, 1, 1, dx + w, dy + h, after.x, after.y);
}

/** Side of the square tile of grain, in grains. */
const GRAINS = 128;

const tiles = new WeakMap<object, Map<string, ICanvas>>();

/** A small seeded random generator (mulberry32): the grain has to be the same in every frame. */
function random(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tile of grey grain, made once for each size and seed. */
export function noiseTile(env: EffectEnv, size: number, seed: number): ICanvas {
  let known = tiles.get(env.cacheKey);
  if (!known) {
    known = new Map();
    tiles.set(env.cacheKey, known);
  }
  const key = `${size}:${seed}`;
  const found = known.get(key);
  if (found) return found;

  const side = GRAINS * size;
  const { surface, ctx } = env.createSurface(side, side);
  const image = ctx.getImageData(0, 0, side, side);
  const next = random(seed);
  for (let gy = 0; gy < GRAINS; gy++) {
    for (let gx = 0; gx < GRAINS; gx++) {
      const value = Math.floor(next() * 256);
      for (let y = gy * size; y < (gy + 1) * size; y++) {
        for (let x = gx * size; x < (gx + 1) * size; x++) {
          const i = (y * side + x) * 4;
          image.data[i] = value;
          image.data[i + 1] = value;
          image.data[i + 2] = value;
          image.data[i + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  if (known.size >= 16) known.clear();
  known.set(key, surface);
  return surface;
}

/** Draws only the shadow of `source` onto `ctx`: the source itself is drawn far off the surface. */
export function drawShadowOnly(
  env: Pick<EffectEnv, "width">,
  ctx: ICanvasRenderingContext2D,
  source: ICanvas,
  color: string,
  blur: number,
  offsetX: number,
  offsetY: number,
): void {
  const away = env.width * 2 + Math.abs(offsetX) + blur * 4;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = offsetX + away;
  ctx.shadowOffsetY = offsetY;
  ctx.drawImage(source, -away, 0);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}
