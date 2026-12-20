import { Gradient, Link, Pattern } from "@nmmty/lazycanvas";
import * as fx from "@nmmty/lazycanvas/effects";
import { type CodeValue, RawCode, printValue } from "./values";

export const CORE_MODULE = "@nmmty/lazycanvas";
export const EFFECTS_MODULE = "@nmmty/lazycanvas/effects";

/** The classes whose values the editor reads and writes as `new X({ props: { … } })`. */
export const VALUE_CLASSES = { Gradient, Pattern, Link } as const;
export type ValueClass = keyof typeof VALUE_CLASSES;

/**
 * The builder methods of those classes that only set what they hold, so that a chain such as
 * `new Gradient().setType("linear").setStops(…)` can be read as a value.
 */
export const BUILDER_METHODS: ReadonlyMap<unknown, ReadonlySet<string>> = new Map<
  unknown,
  ReadonlySet<string>
>([
  [
    Gradient,
    new Set([
      "setType",
      "setPoints",
      "addPoints",
      "removePoints",
      "setStops",
      "addStops",
      "removeStops",
      "setAngle",
    ]),
  ],
  [Pattern, new Set(["setType", "setSrc"])],
  [Link, new Set(["setSource", "setType", "setSpacing"])],
]);

/** How a function of `@nmmty/lazycanvas/effects` turns its arguments into an effect. */
export interface EffectHelper {
  /** The fields its positional parameters set, in order. */
  params: readonly string[];
  /** Where its options object goes. */
  options: number;
  /** The fields its options object may hold. */
  fields: readonly string[];
  /** What a positional parameter is when it has to be written out to reach a later one. */
  defaults: readonly CodeValue[];
  /** Whether it makes a list of effects (a preset) rather than one effect. */
  preset: boolean;
  run(...args: unknown[]): unknown;
}

const BASE = ["opacity", "blend"] as const;

export const EFFECT_HELPERS: Record<string, EffectHelper> = {
  backdropBlur: {
    params: ["radius"],
    options: 1,
    fields: [...BASE, "saturate", "brightness"],
    defaults: [20],
    preset: false,
    run: fx.backdropBlur as never,
  },
  tint: {
    params: ["color"],
    options: 1,
    fields: [...BASE],
    defaults: ["rgba(255, 255, 255, 0.16)"],
    preset: false,
    run: fx.tint as never,
  },
  noise: {
    params: ["opacity"],
    options: 1,
    fields: ["blend", "size", "seed"],
    defaults: [0.05],
    preset: false,
    run: fx.noise as never,
  },
  glow: {
    params: ["color", "blur"],
    options: 2,
    fields: [...BASE, "spread", "strength"],
    defaults: ["#ffffff", 12],
    preset: false,
    run: fx.glow as never,
  },
  innerShadow: {
    params: ["color", "blur"],
    options: 2,
    fields: [...BASE, "offsetX", "offsetY"],
    defaults: ["rgba(0, 0, 0, 0.5)", 8],
    preset: false,
    run: fx.innerShadow as never,
  },
  acrylic: {
    params: [],
    options: 0,
    fields: ["color", "blur", "saturate", "noise"],
    defaults: [],
    preset: true,
    run: fx.acrylic as never,
  },
  frostedGlass: {
    params: [],
    options: 0,
    fields: ["color", "blur", "saturate", "noise"],
    defaults: [],
    preset: true,
    run: fx.frostedGlass as never,
  },
};

/**
 * The call of an effect function that makes an effect with these fields:
 * `{ type: "glow", color: "#fff", blur: 12, spread: 4 }` → `glow("#fff", 12, { spread: 4 })`.
 * For a preset the fields are its options.
 */
export function helperCall(name: string, fields: Record<string, CodeValue>): RawCode {
  const helper = EFFECT_HELPERS[name];
  if (!helper) throw new Error(`Unknown effect function ${name}`);
  const args: CodeValue[] = helper.params.map((param, i) =>
    fields[param] === undefined ? helper.defaults[i] : fields[param],
  );
  const options: Record<string, CodeValue> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key === "type" || helper.params.includes(key) || value === undefined) continue;
    options[key] = value;
  }
  if (Object.keys(options).length > 0) args.push(options);
  return new RawCode(`${name}(${args.map(printValue).join(", ")})`, [
    { name, from: EFFECTS_MODULE },
  ]);
}
