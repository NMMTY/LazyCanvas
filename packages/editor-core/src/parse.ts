import { parse } from "@babel/parser";
import type * as t from "@babel/types";
import type { Diagnostic } from "./edits";

/** A parsed source: the tree, a parent for every node and every JSX element by its start offset. */
export interface Parsed {
  source: string;
  ast: t.File;
  parents: WeakMap<t.Node, t.Node>;
  /** Every JSX element, by the offset of its `<`. */
  elements: Map<number, t.JSXElement>;
}

export type ParseOutcome = { ok: true; parsed: Parsed } | { ok: false; diagnostic: Diagnostic };

const SKIP_KEYS = new Set([
  "loc",
  "start",
  "end",
  "range",
  "extra",
  "leadingComments",
  "trailingComments",
  "innerComments",
  "comments",
  "tokens",
]);

/** Calls `visit` for `node` and every node below it, parents first. Return `false` to skip a subtree. */
export function walk(
  node: t.Node,
  visit: (node: t.Node, parent: t.Node | null) => unknown,
  parent: t.Node | null = null,
): void {
  if (visit(node, parent) === false) return;
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue;
    const value = (node as unknown as Record<string, unknown>)[key];
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) walk(item, visit, node);
    } else if (isNode(value)) {
      walk(value, visit, node);
    }
  }
}

export function isNode(value: unknown): value is t.Node {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { type?: unknown }).type === "string" &&
    typeof (value as { start?: unknown }).start === "number"
  );
}

/** Parses TypeScript with JSX. */
export function parseSource(source: string): ParseOutcome {
  let ast: t.File;
  try {
    ast = parse(source, {
      sourceType: "module",
      plugins: ["jsx", "typescript"],
      errorRecovery: false,
    }) as unknown as t.File;
  } catch (error) {
    const err = error as { message?: string; pos?: number };
    const pos = typeof err.pos === "number" ? err.pos : 0;
    return {
      ok: false,
      diagnostic: {
        message: (err.message ?? String(error)).replace(/\s*\(\d+:\d+\)$/, ""),
        start: pos,
        end: Math.min(source.length, pos + 1),
        severity: "error",
      },
    };
  }
  const parents = new WeakMap<t.Node, t.Node>();
  const elements = new Map<number, t.JSXElement>();
  walk(ast, (node, parent) => {
    if (parent) parents.set(node, parent);
    if (node.type === "JSXElement") elements.set(node.start as number, node);
  });
  return { ok: true, parsed: { source, ast, parents, elements } };
}

/** Removes the wrappers that do not change a value: parentheses and TypeScript assertions. */
export function unwrap(node: t.Node): t.Node {
  let current = node;
  for (;;) {
    switch (current.type) {
      case "TSAsExpression":
      case "TSSatisfiesExpression":
      case "TSNonNullExpression":
      case "TSTypeAssertion":
      case "ParenthesizedExpression":
        current = current.expression;
        break;
      default:
        return current;
    }
  }
}

/** The name of a JSX tag as written: `Morph`, `group`, `Layers.Morph`. */
export function tagName(name: t.JSXOpeningElement["name"]): string {
  switch (name.type) {
    case "JSXIdentifier":
      return name.name;
    case "JSXMemberExpression":
      return `${tagName(name.object)}.${name.property.name}`;
    case "JSXNamespacedName":
      return `${name.namespace.name}:${name.name.name}`;
  }
}

/** The name of a JSX attribute. */
export function attrName(attr: t.JSXAttribute): string {
  return attr.name.type === "JSXIdentifier"
    ? attr.name.name
    : `${attr.name.namespace.name}:${attr.name.name.name}`;
}

/** The key of an object property when it is a plain name, a string or a number; otherwise `null`. */
export function propertyKey(prop: t.ObjectProperty | t.ObjectMethod): string | null {
  const key = prop.key;
  if (!prop.computed && key.type === "Identifier") return key.name;
  if (key.type === "StringLiteral") return key.value;
  if (key.type === "NumericLiteral") return String(key.value);
  return null;
}

/** The text from the start of the line that holds `offset` up to the first non-blank character. */
export function lineIndent(source: string, offset: number): string {
  const lineStart = source.lastIndexOf("\n", offset - 1) + 1;
  let end = lineStart;
  while (end < source.length && (source[end] === " " || source[end] === "\t")) end++;
  return source.slice(lineStart, end);
}

/** Whether only blanks stand between the start of its line and `offset`. */
export function startsLine(source: string, offset: number): boolean {
  const lineStart = source.lastIndexOf("\n", offset - 1) + 1;
  return /^[ \t]*$/.test(source.slice(lineStart, offset));
}

/** Whether two offsets are on the same line. */
export function sameLine(source: string, a: number, b: number): boolean {
  const [from, to] = a < b ? [a, b] : [b, a];
  return source.indexOf("\n", from) === -1 || source.indexOf("\n", from) >= to;
}

/** The JSX ancestors of a node, nearest first. */
export function ancestors(parsed: Parsed, node: t.Node): t.Node[] {
  const out: t.Node[] = [];
  let current = parsed.parents.get(node);
  while (current) {
    out.push(current);
    current = parsed.parents.get(current);
  }
  return out;
}
