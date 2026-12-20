import type { Signal } from "../core/Signal";
import type {
  AnyGlobalCompositeOperation,
  ColorType,
  ICanvas,
  ICanvasRenderingContext2D,
} from "../types";

/** A number of an effect, which a signal can drive like any other prop. */
export type EffectNumber = number | Signal<number>;

/** What every effect accepts. */
export interface EffectBase {
  /** How strongly the effect shows, from 0 to 1 (on top of the opacity of the layer). */
  opacity?: EffectNumber;
  /** The blend mode the effect is put down with. */
  blend?: AnyGlobalCompositeOperation;
}

/** Blurs what is under the layer, inside its shape. */
export interface BackdropBlurEffect extends EffectBase {
  type: "backdropBlur";
  /** Blur radius in canvas pixels. */
  radius: EffectNumber;
  /** Saturation of what is seen through, in percent. Not applied where `ctx.filter` is missing. */
  saturate?: EffectNumber;
  /** Brightness of what is seen through, in percent. Not applied where `ctx.filter` is missing. */
  brightness?: EffectNumber;
}

/** Lays a colour, gradient or pattern over the shape. */
export interface TintEffect extends EffectBase {
  type: "tint";
  color: ColorType;
}

/** Film grain over the shape. The same `seed` gives the same grain in every frame. */
export interface NoiseEffect extends EffectBase {
  type: "noise";
  /** Size of one grain in canvas pixels (default 1). */
  size?: number;
  seed?: number;
}

/** Light around the outside of the shape. */
export interface GlowEffect extends EffectBase {
  type: "glow";
  color: string;
  blur: EffectNumber;
  /** Grows the shape by this many pixels before blurring. */
  spread?: EffectNumber;
  /** How many times the light is laid down: larger is denser (default 1). */
  strength?: number;
}

/** A shadow cast inwards from the edge of the shape. */
export interface InnerShadowEffect extends EffectBase {
  type: "innerShadow";
  color: string;
  blur: EffectNumber;
  offsetX?: EffectNumber;
  offsetY?: EffectNumber;
}

export type BuiltinEffect =
  | BackdropBlurEffect
  | TintEffect
  | NoiseEffect
  | GlowEffect
  | InnerShadowEffect;

/** An effect added with `registerEffect`. Its options are plain data, so that it survives JSON. */
export interface CustomEffect extends EffectBase {
  type: string;
  [option: string]: unknown;
}

/**
 * An effect of a layer: plain data with a `type`. Where it is drawn (under the layer, inside its shape or
 * over it) follows from the type.
 */
export type LayerEffect = BuiltinEffect | CustomEffect;

/**
 * Where an effect goes.
 *
 * - `"backdrop"`: reads what is already on the canvas under the shape; the result is cut to the shape.
 * - `"behind"`: under the layer, not cut.
 * - `"inside"`: over the layer's own content, cut to its shape, under the stroke.
 * - `"over"`: over everything the layer draws, not cut.
 */
export type EffectStage = "backdrop" | "behind" | "inside" | "over";

/** A surface made for an effect to draw on. */
export interface EffectSurface {
  surface: ICanvas;
  ctx: ICanvasRenderingContext2D;
}

/** What an effect gets to draw with. All surfaces have the same size and place. */
export interface EffectEnv<O = Record<string, any>> {
  /** The context of a blank surface to draw the effect on. */
  ctx: ICanvasRenderingContext2D;
  /** Size of the surfaces in pixels. */
  width: number;
  height: number;
  /** Where the top-left corner of the surfaces is on the canvas. */
  x: number;
  y: number;
  /** The effect as it was given, with signals replaced by their values. */
  options: O;
  /** `options.color` as something a context can paint with, when the effect has a colour. */
  paint: string | CanvasGradient | CanvasPattern | undefined;
  /** The shape of the layer, opaque. */
  mask: ICanvas;
  /** What the layer covers, its stroke included, opaque. */
  outline: ICanvas;
  /** For `"backdrop"` effects: a copy of what is on the canvas under the surfaces. */
  backdrop?: ICanvas;
  /** A new blank surface, of the size of the others unless another is asked for. */
  createSurface(width?: number, height?: number): EffectSurface;
  /** The shape grown outwards by `distance` pixels, opaque. */
  grow(distance: number): ICanvas;
  /** Paints a whole surface with `style`, in the coordinates of the layer (so gradients line up). */
  fillPaint(ctx: ICanvasRenderingContext2D, style: string | CanvasGradient | CanvasPattern): void;
  /** Whether `ctx.filter` works here (it does not in Safari). */
  supportsFilter: boolean;
  /** The key under which pictures that never change may be remembered. */
  cacheKey: object;
  /**
   * Device pixels for every pixel of the scene (`Scene` option `pixelRatio`). The surfaces are in
   * device pixels, and so are `ctx.filter` blurs and `ctx.shadowBlur`: multiply lengths given to
   * them by it.
   */
  pixelRatio?: number;
}

/** How an effect is drawn. */
export interface EffectDefinition<O = any> {
  stage: EffectStage;
  /** How far outside the shape the effect reaches, in pixels. */
  padding?(options: O): number;
  render(env: EffectEnv<O>): void;
}
