import type * as t from "@babel/types";
import { Gradient, Link, Pattern } from "@nmmty/lazycanvas";
import { propertyKey, unwrap } from "./parse";

/** A name a piece of generated code needs imported. */
export interface ImportSpec {
  name: string;
  from: string;
}

/** Code written as it is, such as `new Gradient({ … })`, with the imports it needs. */
export class RawCode {
  constructor(
    public readonly code: string,
    public readonly imports: ImportSpec[] = [],
  ) {}
}

/** A value the editor can write into the source. */
export type CodeValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | RawCode
  | CodeValue[]
  | { [key: string]: CodeValue };

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Rounds away the noise that pointer maths leaves behind (`12.000000001`). */
export function cleanNumber(value: number): number {
  if (!Number.isFinite(value)) return value;
  const rounded = Math.round(value * 10_000) / 10_000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Turns runtime values into something printable: a gradient, pattern or link becomes the
 * constructor call that recreates it, and so does the plain data of one (as found in JSON).
 */
export function toCodeValue(value: unknown): CodeValue {
  if (value === null || value === undefined) return value as null | undefined;
  if (value instanceof RawCode) return value;
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean")
    return value;
  if (Array.isArray(value)) return value.map(toCodeValue);
  if (typeof value === "object") {
    // `instanceof` rather than constructor names, which a minifier renames.
    if (value instanceof Link) return constructCode("Link", value.toJSON() as never);
    if (value instanceof Gradient) return constructCode("Gradient", value.toJSON() as never);
    if (value instanceof Pattern) return constructCode("Pattern", value.toJSON() as never);
    const plain = Object.getPrototypeOf(value) === Object.prototype;
    const json =
      !plain && typeof (value as { toJSON?: unknown }).toJSON === "function"
        ? (value as { toJSON(): unknown }).toJSON()
        : value;
    const data = json as Record<string, unknown>;
    if (data && typeof data === "object" && !Array.isArray(data)) {
      if (data.fillType === "gradient") return constructCode("Gradient", data);
      if (data.fillType === "pattern") return constructCode("Pattern", data);
      const out: Record<string, CodeValue> = {};
      for (const [key, item] of Object.entries(data)) {
        if (item !== undefined) out[key] = toCodeValue(item);
      }
      return out;
    }
    return toCodeValue(json);
  }
  return undefined;
}

function constructCode(name: string, props: Record<string, unknown>): RawCode {
  const { fillType: _ignored, ...rest } = props;
  const inner = printValue(toCodeValue(rest));
  return new RawCode(`new ${name}({ props: ${inner} })`, [{ name, from: "@nmmty/lazycanvas" }]);
}

/** The imports every raw piece of code inside `value` needs. */
export function importsOf(value: CodeValue, out: ImportSpec[] = []): ImportSpec[] {
  if (value instanceof RawCode) out.push(...value.imports);
  else if (Array.isArray(value)) for (const item of value) importsOf(item, out);
  else if (value && typeof value === "object")
    for (const item of Object.values(value)) importsOf(item, out);
  return out;
}

/** Prints a value as a JavaScript expression, on one line. */
export function printValue(value: CodeValue): string {
  if (value instanceof RawCode) return value.code;
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "number") return String(cleanNumber(value));
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `[${value.map(printValue).join(", ")}]`;
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return "{}";
  return `{ ${entries.map(([k, v]) => `${printKey(k)}: ${printValue(v)}`).join(", ")} }`;
}

export function printKey(key: string): string {
  return IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

/** Prints a value as the value of a JSX attribute: `"text"` or `{expression}`. */
export function printAttributeValue(value: CodeValue): string {
  if (typeof value === "string" && !/["\\\n\r{}<>]/.test(value)) return `"${value}"`;
  return `{${printValue(value)}}`;
}

/** Wraps `value` in objects along `path`: `["layout", "width"]`, 10 → `{ layout: { width: 10 } }`. */
export function nest(path: readonly string[], value: CodeValue): CodeValue {
  let out = value;
  for (let i = path.length - 1; i >= 0; i--) out = { [path[i]]: out };
  return out;
}

/** What a literal node holds, when it is made of literals only. */
export type Literal = { ok: true; value: unknown } | { ok: false };

/**
 * Makes the value of a call or `new` whose arguments are literals: a gradient, a pattern, a link
 * or an effect. `null` when the editor does not know what the callee makes.
 */
export type Construct = (
  node: t.CallExpression | t.NewExpression,
  args: unknown[],
) => Literal | null;

/**
 * The value of an expression made of literals only: strings, numbers, booleans, `null`,
 * `undefined`, and arrays and objects of those; with `construct`, also the values it knows how to
 * make, such as `new Gradient({ props: { … } })` or `glow("#fff", 12)`.
 */
export function evalLiteral(node: t.Node, construct?: Construct): Literal {
  const n = unwrap(node);
  switch (n.type) {
    case "StringLiteral":
    case "NumericLiteral":
    case "BooleanLiteral":
      return { ok: true, value: n.value };
    case "NullLiteral":
      return { ok: true, value: null };
    case "Identifier":
      return n.name === "undefined" ? { ok: true, value: undefined } : { ok: false };
    case "TemplateLiteral":
      return n.expressions.length === 0
        ? { ok: true, value: n.quasis.map((q) => q.value.cooked ?? q.value.raw).join("") }
        : { ok: false };
    case "UnaryExpression": {
      if (n.operator !== "-" && n.operator !== "+") return { ok: false };
      const inner = evalLiteral(n.argument, construct);
      if (!inner.ok || typeof inner.value !== "number") return { ok: false };
      return { ok: true, value: n.operator === "-" ? -inner.value : inner.value };
    }
    case "ArrayExpression": {
      const out: unknown[] = [];
      for (const el of n.elements) {
        if (!el) return { ok: false };
        if (el.type === "SpreadElement") {
          // `[...acrylic(), glow(…)]`: a spread of a list the editor can make.
          const spread = evalLiteral(el.argument, construct);
          if (!spread.ok || !Array.isArray(spread.value)) return { ok: false };
          out.push(...spread.value);
          continue;
        }
        const item = evalLiteral(el, construct);
        if (!item.ok) return { ok: false };
        out.push(item.value);
      }
      return { ok: true, value: out };
    }
    case "ObjectExpression": {
      const out: Record<string, unknown> = {};
      for (const prop of n.properties) {
        if (prop.type !== "ObjectProperty") return { ok: false };
        const key = propertyKey(prop);
        if (key === null) return { ok: false };
        const item = evalLiteral(prop.value, construct);
        if (!item.ok) return { ok: false };
        out[key] = item.value;
      }
      return { ok: true, value: out };
    }
    case "NewExpression":
    case "CallExpression": {
      if (!construct) return { ok: false };
      const args: unknown[] = [];
      for (const arg of n.arguments) {
        if (arg.type === "SpreadElement" || arg.type === "ArgumentPlaceholder")
          return { ok: false };
        const item = evalLiteral(arg, construct);
        if (!item.ok) return { ok: false };
        args.push(item.value);
      }
      return construct(n, args) ?? { ok: false };
    }
    default:
      return { ok: false };
  }
}

/**
 * Whether the node is a value that is only constructed, not computed: `new Gradient({ … })` or
 * `acrylic({ blur: 20 })` with literal arguments. The editor may replace such a value whole.
 */
export function isConstructedValue(node: t.Node): boolean {
  const n = unwrap(node);
  if (n.type !== "NewExpression" && n.type !== "CallExpression") return false;
  if (n.callee.type !== "Identifier") return false;
  return n.arguments.every((arg) => arg.type !== "SpreadElement" && evalLiteral(arg).ok);
}
