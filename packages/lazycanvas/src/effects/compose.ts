import { unwrap } from "../core/Signal";
import type { TransformBox } from "../structures/helpers/Transform";
import type {
  AnyCentring,
  ColorType,
  ICanvas,
  ICanvasAdapter,
  ICanvasRenderingContext2D,
  ShapeStrokeOptions,
} from "../types";
import { LazyError, isLater } from "../utils/LazyUtil";
import { createSurface as offscreen } from "../utils/createSurface";
import { contextRatio, scaleFilter } from "../utils/pixelRatio";
import { parseFillStyle } from "../utils/utils";
import { getEffect } from "./registry";
import { drawShadowOnly, sampleCanvas } from "./surfaces";
import type { EffectDefinition, EffectEnv, EffectSurface, LayerEffect } from "./types";

/** A colour as a context takes it. */
export type Paint = string | CanvasGradient | CanvasPattern;

/** What the compositor needs to know about the shape of a layer. */
export interface LayerShape {
  /** The box the shape is in, in the coordinates of the layer. Without one the whole canvas is used. */
  box?: TransformBox;
  /** State that every surface needs before the shape can be drawn on it (the font of a text). */
  prepare?(ctx: ICanvasRenderingContext2D): void;
  /** Covers the shape, with the current fill style. */
  fill(ctx: ICanvasRenderingContext2D): void;
  /** Strokes the edge of the shape, with the current stroke settings. */
  stroke(ctx: ICanvasRenderingContext2D): void;
  /** The layer as it looks without outlines and effects. */
  content(ctx: ICanvasRenderingContext2D): void;
}

/** One outline, ready to draw. */
interface Ring {
  /** `undefined`: the outline has no colour of its own and takes that of the layer. */
  paint: Paint | undefined;
  width: number;
  cap: CanvasLineCap;
  join: CanvasLineJoin;
  miterLimit: number;
  dash: number[];
  dashOffset: number;
  /** The band the outline fills, as distances from the edge: negative is inside the shape. */
  from: number;
  to: number;
}

interface Effect {
  definition: EffectDefinition;
  options: Record<string, any>;
  paint: Paint | undefined;
}

/** The outlines and effects of a layer, with every colour resolved. */
export interface Decor {
  rings: Ring[];
  effects: Effect[];
}

/**
 * Whether a stroke asks for more than the plain one: a colour of its own, a place other than on the edge, or
 * several outlines. The plain one (`{ width }`) draws the layer as an outline in its own colour.
 */
export function isExtendedStroke(stroke: unknown): boolean {
  if (!stroke) return false;
  if (Array.isArray(stroke)) return true;
  const { color, align, offset, gap } = stroke as ShapeStrokeOptions;
  const moved = !!unwrap(offset) || unwrap(gap) !== undefined;
  return !!color || (!!align && align !== "center") || moved;
}

/** Whether a layer has to be drawn by the compositor. */
export function needsCompose(props: { stroke?: unknown; effects?: unknown }): boolean {
  return (
    (Array.isArray(props.effects) && props.effects.length > 0) || isExtendedStroke(props.stroke)
  );
}

/** Signals that were set after the layer was made are still signals: read them. */
function values<T extends object>(source: T): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key in source) result[key] = unwrap((source as Record<string, any>)[key]);
  return result;
}

/**
 * Reads the outlines and effects of a layer and resolves their colours. A plain colour and a gradient are there
 * at once; a pattern has to be waited for, so then a promise is returned.
 */
export function resolveDecor(
  ctx: ICanvasRenderingContext2D,
  props: { stroke?: unknown; effects?: LayerEffect[] },
  opts: {
    debug?: boolean;
    layer?: { width: number; height: number; x: number; y: number; align: AnyCentring };
    manager?: any;
  },
): Decor | Promise<Decor> {
  const waiting: Promise<void>[] = [];
  const resolve = (color: ColorType | undefined, use: (paint: Paint) => void): void => {
    if (!color) return;
    const paint = parseFillStyle(ctx, color, opts);
    if (isLater(paint)) waiting.push((paint as unknown as Promise<Paint>).then(use));
    else use(paint as Paint);
  };

  const rings: Ring[] = [];
  const given = props.stroke;
  const strokes = (!given ? [] : Array.isArray(given) ? given : [given]) as ShapeStrokeOptions[];
  for (const stroke of strokes) {
    const options = values(stroke);
    const width: number = options.width ?? 1;
    if (!(width > 0)) continue;
    const gap: number | undefined = options.gap;
    // An outline held away from the edge is wholly on one side of it: outside unless asked for inside.
    const align = gap !== undefined && options.align !== "inside" ? "outside" : options.align;
    const start = align === "inside" ? -width : align === "outside" ? 0 : -width / 2;
    const offset: number = (options.offset || 0) + (align === "inside" ? -(gap || 0) : gap || 0);
    const ring: Ring = {
      paint: undefined,
      width,
      cap: options.cap || "butt",
      join: options.join || "miter",
      miterLimit: options.miterLimit || 10,
      dash: options.dash || [],
      dashOffset: options.dashOffset || 0,
      from: start + offset,
      to: start + width + offset,
    };
    rings.push(ring);
    resolve(options.color, (paint) => {
      ring.paint = paint;
    });
  }

  const effects: Effect[] = [];
  for (const given of props.effects ?? []) {
    if (!given) continue;
    const options = values(given);
    const effect: Effect = {
      definition: getEffect(options.type),
      options,
      paint: undefined,
    };
    effects.push(effect);
    resolve(options.color, (paint) => {
      effect.paint = paint;
    });
  }

  const decor = { rings, effects };
  return waiting.length > 0 ? Promise.all(waiting).then(() => decor) : decor;
}

/**
 * Hands the outlines and effects of a layer to `use`, once their colours are there. A layer with neither gets
 * `undefined` and draws itself the plain way.
 */
export function withDecor(
  ctx: ICanvasRenderingContext2D,
  props: { stroke?: unknown; effects?: LayerEffect[] },
  opts: Parameters<typeof resolveDecor>[2],
  use: (decor: Decor | undefined) => void,
): void | Promise<void> {
  if (!needsCompose(props)) return use(undefined);
  const decor = resolveDecor(ctx, props, opts);
  return isLater(decor) ? (decor as Promise<Decor>).then(use) : use(decor as Decor);
}

/** The stroke of `setStroke`, given as options or as the positional arguments it always took. */
export function strokeFromArgs(
  first: number | ShapeStrokeOptions | ShapeStrokeOptions[],
  cap?: CanvasLineCap,
  join?: CanvasLineJoin,
  dash?: number[],
  dashOffset?: number,
  miterLimit?: number,
): ShapeStrokeOptions | ShapeStrokeOptions[] {
  if (typeof first !== "number") return first;
  return {
    width: first,
    cap: cap || "butt",
    join: join || "miter",
    dash: dash || [],
    dashOffset: dashOffset || 0,
    miterLimit: miterLimit || 10,
  };
}

/** What the compositor is given about the layer and where it is drawn. */
export interface ComposeInput {
  ctx: ICanvasRenderingContext2D;
  canvas: ICanvas;
  adapter: ICanvasAdapter | undefined;
  props: {
    opacity?: unknown;
    filter?: string;
    shadow?: { color: string; blur?: number; offsetX?: number; offsetY?: number };
    globalComposite?: string;
  };
  shape: LayerShape;
  decor: Decor;
  /** The colour of the layer, which outlines without one take. */
  color: Paint | undefined;
  /** Draw the content even though no outline has a colour (an image, a text). */
  keepContent?: boolean;
}

const HUGE = 1e5;

/**
 * Draws a layer with its outlines and effects. The context is where the layer would draw: the transform of the
 * layer is applied, and nothing else of its state is set.
 */
export function composeLayer(input: ComposeInput): void {
  const { ctx, props, shape, decor } = input;
  const { rings, effects } = decor;
  const opacity = Math.max(0, Math.min(1, (unwrap(props.opacity) as number | undefined) ?? 1));
  const composite = props.globalComposite || "source-over";
  const filled =
    input.keepContent || rings.length === 0 || rings.some((r) => r.paint !== undefined);
  const paintOf = (ring: Ring): Paint => ring.paint ?? input.color ?? "#000000";

  // Outlines on the edge of a solid layer need no surfaces: fill, then stroke.
  if (
    effects.length === 0 &&
    !props.shadow &&
    !props.filter &&
    opacity >= 1 &&
    composite === "source-over" &&
    rings.every((r) => r.from === -r.to)
  ) {
    shape.prepare?.(ctx);
    if (filled) {
      ctx.save();
      shape.content(ctx);
      ctx.restore();
    }
    for (const ring of rings) {
      applyStroke(ctx, ring, ring.width);
      ctx.strokeStyle = paintOf(ring);
      shape.stroke(ctx);
    }
    return;
  }

  drawComposed(input, opacity, composite, filled, paintOf);
}

function applyStroke(ctx: ICanvasRenderingContext2D, ring: Ring, width: number): void {
  ctx.lineWidth = width;
  ctx.lineCap = ring.cap;
  ctx.lineJoin = ring.join;
  ctx.miterLimit = ring.miterLimit;
  ctx.setLineDash(ring.dash);
  ctx.lineDashOffset = ring.dashOffset;
}

/** Draws through surfaces of the size of the layer, which is what effects and moved outlines need. */
function drawComposed(
  input: ComposeInput,
  opacity: number,
  composite: string,
  filled: boolean,
  paintOf: (ring: Ring) => Paint,
): void {
  const { ctx, canvas, adapter, props, shape, decor } = input;
  const { rings, effects } = decor;
  if (!adapter) throw new LazyError("Effects and moved outlines need a canvas adapter");
  const matrix = ctx.getTransform?.();
  if (!matrix) throw new LazyError("Effects and moved outlines need ctx.getTransform()");
  const { a, b, c, d, e, f } = matrix;
  // Blurs and shadows are measured in pixels of the canvas: on a canvas with more pixels than the
  // scene, they are that much larger.
  const ratio = contextRatio(ctx);

  // --- Where on the canvas the layer can reach -----------------------------
  const scale = Math.max(Math.hypot(a, b), Math.hypot(c, d));
  let ringReach = 0;
  for (const ring of rings) {
    const corner = ring.join === "miter" ? Math.min(ring.miterLimit, 4) : 1.5;
    ringReach = Math.max(ringReach, Math.max(Math.abs(ring.from), Math.abs(ring.to)) * corner);
  }
  let reach = 0;
  for (const effect of effects) {
    reach = Math.max(reach, effect.definition.padding?.(effect.options) ?? 0);
  }
  const shadow = props.shadow;
  if (shadow) {
    const offset = Math.max(Math.abs(shadow.offsetX || 0), Math.abs(shadow.offsetY || 0));
    reach = Math.max(reach, (shadow.blur || 0) * 2 + offset);
  }
  const blur = /blur\(\s*([\d.]+)/.exec(props.filter || "");
  if (blur) reach = Math.max(reach, Number(blur[1]) * 3);
  const pad = Math.ceil(ringReach * scale + reach * ratio) + 2;

  let left = -pad;
  let top = -pad;
  let right = canvas.width + pad;
  let bottom = canvas.height + pad;
  const box = shape.box;
  if (box) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [x, y] of [
      [box.x, box.y],
      [box.x + box.width, box.y],
      [box.x + box.width, box.y + box.height],
      [box.x, box.y + box.height],
    ]) {
      xs.push(a * x + c * y + e);
      ys.push(b * x + d * y + f);
    }
    left = Math.max(left, Math.floor(Math.min(...xs)) - pad);
    top = Math.max(top, Math.floor(Math.min(...ys)) - pad);
    right = Math.min(right, Math.ceil(Math.max(...xs)) + pad);
    bottom = Math.min(bottom, Math.ceil(Math.max(...ys)) + pad);
  }
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return;

  // --- Surfaces -------------------------------------------------------------
  const createSurface = (w = width, h = height): EffectSurface => {
    const surface = offscreen(adapter, w, h);
    return { surface, ctx: surface.getContext("2d") };
  };
  /** Puts a surface context into the coordinates of the layer. */
  const local = (target: ICanvasRenderingContext2D): void => {
    target.setTransform?.(a, b, c, d, e - left, f - top);
    shape.prepare?.(target);
  };
  const identity = (target: ICanvasRenderingContext2D): void => {
    target.setTransform?.(1, 0, 0, 1, 0, 0);
  };

  const silhouette = (): EffectSurface => {
    const made = createSurface();
    local(made.ctx);
    made.ctx.fillStyle = "#000000";
    shape.fill(made.ctx);
    identity(made.ctx);
    return made;
  };
  const mask = silhouette().surface;

  /** The shape grown by `distance` (shrunk, when negative), opaque. */
  const region = (ring: Ring | undefined, distance: number): ICanvas => {
    if (distance === 0) return mask;
    const made = silhouette();
    local(made.ctx);
    made.ctx.strokeStyle = "#000000";
    if (ring) applyStroke(made.ctx, ring, Math.abs(distance) * 2);
    else {
      made.ctx.lineWidth = Math.abs(distance) * 2;
      made.ctx.lineJoin = "round";
    }
    made.ctx.setLineDash([]);
    if (distance < 0) made.ctx.globalCompositeOperation = "destination-out";
    shape.stroke(made.ctx);
    identity(made.ctx);
    return made.surface;
  };

  const ringMask = (ring: Ring): ICanvas => {
    const made = createSurface();
    if (ring.from === -ring.to) {
      // On the edge: the canvas strokes that itself.
      local(made.ctx);
      made.ctx.strokeStyle = "#000000";
      applyStroke(made.ctx, ring, ring.width);
      shape.stroke(made.ctx);
      identity(made.ctx);
      return made.surface;
    }
    made.ctx.drawImage(region(ring, ring.to), 0, 0);
    made.ctx.globalCompositeOperation = "destination-out";
    made.ctx.drawImage(region(ring, ring.from), 0, 0);
    if (ring.dash.length > 0) {
      const dashes = createSurface();
      local(dashes.ctx);
      dashes.ctx.strokeStyle = "#000000";
      applyStroke(dashes.ctx, ring, Math.max(Math.abs(ring.from), Math.abs(ring.to)) * 2);
      shape.stroke(dashes.ctx);
      made.ctx.globalCompositeOperation = "destination-in";
      made.ctx.drawImage(dashes.surface, 0, 0);
    }
    made.ctx.globalCompositeOperation = "source-over";
    return made.surface;
  };
  const ringMasks = rings.map(ringMask);

  const outline = createSurface();
  if (filled) outline.ctx.drawImage(mask, 0, 0);
  for (const made of ringMasks) outline.ctx.drawImage(made, 0, 0);

  const fillPaint = (target: ICanvasRenderingContext2D, style: Paint): void => {
    target.save();
    local(target);
    target.fillStyle = style;
    target.fillRect(-HUGE, -HUGE, HUGE * 2, HUGE * 2);
    target.restore();
  };

  // `"filter" in ctx` tells only on a context whose filter nothing has been assigned to yet.
  const supportsFilter = "filter" in createSurface(1, 1).ctx;

  const run = (effect: Effect): ICanvas => {
    const made = createSurface();
    let backdrop: ICanvas | undefined;
    if (effect.definition.stage === "backdrop") {
      const sample = createSurface();
      sampleCanvas(sample.ctx, canvas, left, top, width, height);
      backdrop = sample.surface;
    }
    const env: EffectEnv = {
      ctx: made.ctx,
      width,
      height,
      x: left,
      y: top,
      options: effect.options,
      paint: effect.paint,
      mask,
      outline: outline.surface,
      backdrop,
      createSurface,
      grow: (distance) => {
        const grown = createSurface();
        grown.ctx.drawImage(outline.surface, 0, 0);
        grown.ctx.drawImage(region(undefined, distance), 0, 0);
        return grown.surface;
      },
      fillPaint,
      supportsFilter,
      cacheKey: adapter,
      pixelRatio: ratio,
    };
    effect.definition.render(env);
    if (effect.definition.stage === "backdrop" || effect.definition.stage === "inside") {
      identity(made.ctx);
      made.ctx.globalAlpha = 1;
      made.ctx.shadowColor = "transparent";
      made.ctx.globalCompositeOperation = "destination-in";
      made.ctx.drawImage(mask, 0, 0);
    }
    return made.surface;
  };

  const put = (target: ICanvasRenderingContext2D, effect: Effect, alpha: number): void => {
    const surface = run(effect);
    target.save();
    target.globalAlpha = alpha * (effect.options.opacity ?? 1);
    target.globalCompositeOperation = effect.options.blend || "source-over";
    // The canvas is painted from its own corner, the surface of the layer from the corner of the surfaces.
    if (target === ctx) target.drawImage(surface, left, top);
    else target.drawImage(surface, 0, 0);
    target.restore();
  };
  const at = (stage: EffectDefinition["stage"]) =>
    effects.filter((effect) => effect.definition.stage === stage);

  // --- The canvas itself ----------------------------------------------------
  const backdrops = at("backdrop");
  ctx.save();
  try {
    identity(ctx);
    for (const effect of backdrops) put(ctx, effect, opacity);
    for (const effect of at("behind")) put(ctx, effect, opacity);

    // Under glass, a shadow belongs outside the shape only: drawn under it, it would darken what shows through.
    if (shadow && backdrops.length > 0) {
      const cast = createSurface();
      drawShadowOnly(
        { width },
        cast.ctx,
        outline.surface,
        shadow.color,
        (shadow.blur || 0) * ratio,
        (shadow.offsetX || 0) * ratio,
        (shadow.offsetY || 0) * ratio,
      );
      cast.ctx.globalCompositeOperation = "destination-out";
      cast.ctx.drawImage(outline.surface, 0, 0);
      ctx.globalAlpha = opacity;
      ctx.drawImage(cast.surface, left, top);
    }

    // --- The layer, put together on a surface of its own ----------------------
    const layer = createSurface();
    if (filled) {
      layer.ctx.save();
      local(layer.ctx);
      shape.content(layer.ctx);
      layer.ctx.restore();
    }
    for (const effect of at("inside")) put(layer.ctx, effect, 1);
    for (let i = 0; i < rings.length; i++) {
      const painted = createSurface();
      fillPaint(painted.ctx, paintOf(rings[i]));
      painted.ctx.globalCompositeOperation = "destination-in";
      painted.ctx.drawImage(ringMasks[i], 0, 0);
      layer.ctx.drawImage(painted.surface, 0, 0);
    }
    for (const effect of at("over")) put(layer.ctx, effect, 1);

    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = composite;
    if (props.filter) ctx.filter = scaleFilter(props.filter, ratio);
    if (shadow && backdrops.length === 0) {
      ctx.shadowColor = shadow.color;
      ctx.shadowBlur = (shadow.blur || 0) * ratio;
      ctx.shadowOffsetX = (shadow.offsetX || 0) * ratio;
      ctx.shadowOffsetY = (shadow.offsetY || 0) * ratio;
    }
    ctx.drawImage(layer.surface, left, top);
  } finally {
    ctx.restore();
  }
}
