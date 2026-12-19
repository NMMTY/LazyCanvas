/**
 * Effects for the `effects` prop of `Morph`, `Polygon`, `Path2D`, `Image` and `Text`.
 *
 * Every function here only makes plain data (`{ type, ...options }`), so effects can be written by hand, kept
 * in JSON or YAML and driven by signals.
 *
 * ```ts
 * import { acrylic, glow } from "@nmmty/lazycanvas/effects";
 *
 * new Morph({ size, effects: [...acrylic(), glow("#7c3aed", 24)] });
 * ```
 *
 * @module
 */
import type { ColorType } from "../types";
import type {
  BackdropBlurEffect,
  EffectNumber,
  GlowEffect,
  InnerShadowEffect,
  LayerEffect,
  NoiseEffect,
  TintEffect,
} from "./types";

export { registerEffect } from "./registry";
export type * from "./types";

/**
 * Blurs what is under the layer, inside its shape.
 *
 * @param {EffectNumber} [radius] - Blur radius in canvas pixels.
 */
export function backdropBlur(
  radius: EffectNumber,
  options: Omit<BackdropBlurEffect, "type" | "radius"> = {},
): BackdropBlurEffect {
  return { ...options, type: "backdropBlur", radius };
}

/** Lays a colour, gradient or pattern over the shape. */
export function tint(
  color: ColorType,
  options: Omit<TintEffect, "type" | "color"> = {},
): TintEffect {
  return { ...options, type: "tint", color };
}

/**
 * Film grain over the shape.
 *
 * @param {EffectNumber} [opacity] - How strongly it shows (default `0.05`).
 */
export function noise(
  opacity: EffectNumber = 0.05,
  options: Omit<NoiseEffect, "type" | "opacity"> = {},
): NoiseEffect {
  return { ...options, type: "noise", opacity };
}

/** Light around the outside of the shape. */
export function glow(
  color: string,
  blur: EffectNumber,
  options: Omit<GlowEffect, "type" | "color" | "blur"> = {},
): GlowEffect {
  return { ...options, type: "glow", color, blur };
}

/** A shadow cast inwards from the edge of the shape. */
export function innerShadow(
  color: string,
  blur: EffectNumber,
  options: Omit<InnerShadowEffect, "type" | "color" | "blur"> = {},
): InnerShadowEffect {
  return { ...options, type: "innerShadow", color, blur };
}

/** Options of {@link acrylic} and {@link frostedGlass}. */
export interface GlassOptions {
  /** The colour laid over the blurred picture. Its alpha decides how much shows through. */
  color?: ColorType;
  /** Blur radius in canvas pixels. */
  blur?: EffectNumber;
  /** Saturation of what is seen through, in percent. */
  saturate?: EffectNumber;
  /** Strength of the grain; `0` for none. */
  noise?: number;
}

/**
 * Acrylic: a strong, saturated blur of what is under the layer, a tint and grain.
 *
 * Spread it into `effects`, and add a stroke of your own for the bright edge.
 */
export function acrylic(options: GlassOptions = {}): LayerEffect[] {
  const grain = options.noise ?? 0.05;
  return [
    backdropBlur(options.blur ?? 30, { saturate: options.saturate ?? 160 }),
    tint(options.color ?? "rgba(255, 255, 255, 0.16)"),
    ...(grain > 0 ? [noise(grain)] : []),
  ];
}

/** Frosted glass: a softer blur, a fainter tint, a finer grain and a thin light inside the edge. */
export function frostedGlass(options: GlassOptions = {}): LayerEffect[] {
  const grain = options.noise ?? 0.03;
  return [
    backdropBlur(options.blur ?? 14, { saturate: options.saturate ?? 120 }),
    tint(options.color ?? "rgba(255, 255, 255, 0.1)"),
    ...(grain > 0 ? [noise(grain)] : []),
    innerShadow("rgba(255, 255, 255, 0.35)", 8),
  ];
}
