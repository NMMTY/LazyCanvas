import { LazyError } from "../utils/LazyUtil";
import { drawBlurred, drawShadowOnly, noiseTile } from "./surfaces";
import type {
  BackdropBlurEffect,
  EffectDefinition,
  GlowEffect,
  InnerShadowEffect,
  LayerEffect,
  NoiseEffect,
  TintEffect,
} from "./types";

const num = (value: unknown, fallback = 0): number =>
  typeof value === "number" ? value : fallback;

/** Device pixels for every pixel of the scene: blurs and offsets given to the canvas grow by it. */
const ratioOf = (env: { pixelRatio?: number }): number => env.pixelRatio ?? 1;

const backdropBlur: EffectDefinition<BackdropBlurEffect> = {
  stage: "backdrop",
  padding: (options) => num(options.radius) * 2,
  render(env) {
    const { radius, saturate, brightness } = env.options;
    const extra = [
      saturate === undefined ? "" : `saturate(${num(saturate, 100)}%)`,
      brightness === undefined ? "" : `brightness(${num(brightness, 100)}%)`,
    ]
      .filter(Boolean)
      .join(" ");
    if (env.backdrop) drawBlurred(env, env.ctx, env.backdrop, num(radius) * ratioOf(env), extra);
  },
};

const tint: EffectDefinition<TintEffect> = {
  stage: "inside",
  render(env) {
    if (env.paint !== undefined) env.fillPaint(env.ctx, env.paint);
  },
};

const noise: EffectDefinition<NoiseEffect> = {
  stage: "inside",
  render(env) {
    const size = Math.max(1, Math.round(num(env.options.size, 1) * ratioOf(env)));
    const tile = noiseTile(env, size, num(env.options.seed, 1));
    const pattern = env.ctx.createPattern(tile, "repeat");
    if (!pattern) return;
    // The grain stays where it is on the canvas, whatever surface it is drawn through.
    env.ctx.translate(-env.x, -env.y);
    env.ctx.fillStyle = pattern;
    env.ctx.fillRect(env.x, env.y, env.width, env.height);
  },
};

const glow: EffectDefinition<GlowEffect> = {
  stage: "behind",
  padding: (options) => num(options.blur) * 2 + num(options.spread),
  render(env) {
    const { color, blur, spread, strength } = env.options;
    const source = num(spread) > 0 ? env.grow(num(spread)) : env.outline;
    for (let i = 0; i < num(strength, 1); i++) {
      drawShadowOnly(env, env.ctx, source, color, num(blur) * ratioOf(env), 0, 0);
    }
    // Only the light outside stays: a translucent layer must not be lit from below.
    env.ctx.globalCompositeOperation = "destination-out";
    env.ctx.drawImage(env.outline, 0, 0);
  },
};

const innerShadow: EffectDefinition<InnerShadowEffect> = {
  stage: "inside",
  padding: (options) =>
    num(options.blur) * 2 +
    Math.max(Math.abs(num(options.offsetX)), Math.abs(num(options.offsetY))),
  render(env) {
    const { color, blur, offsetX, offsetY } = env.options;
    const around = env.createSurface();
    around.ctx.fillStyle = "#000000";
    around.ctx.fillRect(0, 0, env.width, env.height);
    around.ctx.globalCompositeOperation = "destination-out";
    around.ctx.drawImage(env.mask, 0, 0);
    const r = ratioOf(env);
    drawShadowOnly(
      env,
      env.ctx,
      around.surface,
      color,
      num(blur) * r,
      num(offsetX) * r,
      num(offsetY) * r,
    );
  },
};

const registry = new Map<string, EffectDefinition>([
  ["backdropBlur", backdropBlur],
  ["tint", tint],
  ["noise", noise],
  ["glow", glow],
  ["innerShadow", innerShadow],
]);

/**
 * Adds an effect of your own, usable as `{ type, ...options }` in the `effects` of a layer.
 *
 * @param {string} [type] - The name the effect goes by.
 * @param {EffectDefinition} [definition] - Where it goes and how it is drawn.
 * @throws {LazyError} If the name is taken by another effect.
 */
export function registerEffect<O = any>(type: string, definition: EffectDefinition<O>): void {
  const known = registry.get(type);
  if (known && known !== definition) {
    throw new LazyError(`An effect named "${type}" is already registered`);
  }
  registry.set(type, definition as EffectDefinition);
}

/** @throws {LazyError} If no effect has this name. */
export function getEffect(type: string): EffectDefinition {
  const definition = registry.get(type);
  if (!definition) {
    throw new LazyError(
      `Unknown effect "${type}". Register it with registerEffect() before drawing.`,
    );
  }
  return definition;
}

/** Whether any of the effects reads what is under the layer. */
export function hasBackdropEffect(effects: unknown): boolean {
  if (!Array.isArray(effects)) return false;
  return effects.some((effect: LayerEffect) => registry.get(effect?.type)?.stage === "backdrop");
}
