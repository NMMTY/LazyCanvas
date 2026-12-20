import type * as t from "@babel/types";
import { type Analysis, analyze } from "./analyze";
import {
  type Diagnostic,
  type EditResult,
  type TextEdit,
  applyEdits,
  diffEdit,
  mapOffset,
} from "./edits";
import {
  type Parsed,
  attrName,
  lineIndent,
  parseSource,
  propertyKey,
  sameLine,
  startsLine,
  tagName,
  unwrap,
} from "./parse";
import {
  type CodeValue,
  type ImportSpec,
  evalLiteral,
  importsOf,
  isConstructedValue,
  nest,
  printAttributeValue,
  printKey,
  printValue,
} from "./values";

/** How a prop of an element is written in the source. */
export type PropState =
  /** Not written: the layer uses its default. */
  | { kind: "absent" }
  /**
   * A value made of literals. `traced` when it was found by following a name to the constant
   * that holds it (`text={user.name}` → `const user = { name: "…" }`); editing it edits that
   * constant, so every use of it changes.
   */
  | { kind: "literal"; value: unknown; traced: boolean; start: number; end: number }
  /** Anything computed: shown, but only editable in the code. */
  | { kind: "expression"; code: string; reason: string; start: number; end: number };

/** Removes a prop instead of setting it. */
export const REMOVE = Symbol("remove");

/** One change of a prop, for {@link applyChanges}. */
export interface PropChange {
  /** The element, by the offset of its `<`. */
  element: number;
  path: readonly string[];
  value: CodeValue | typeof REMOVE;
}

/** Where a path into a prop leads. */
type Location =
  /** To a node that holds the whole value. */
  | { kind: "node"; node: t.Node; traced: boolean; attr: t.JSXAttribute | null }
  /** Into an object literal that has no such key yet. */
  | { kind: "missing"; object: t.ObjectExpression; path: string[]; traced: boolean }
  /** The element has no such attribute. */
  | { kind: "no-attribute"; spread: boolean }
  /** Somewhere the editor cannot follow. */
  | { kind: "locked"; node: t.Node; reason: string };

const MAX_TRACE = 32;

/**
 * The source of a scene, parsed, with the operations the visual editor needs: read how a prop is
 * written, and turn an edit (a new value, a removed prop, a moved element) into text edits that
 * change as little of the code as possible.
 */
export class SourceModel {
  readonly source: string;
  readonly parsed: Parsed | null;
  readonly analysis: Analysis;

  constructor(source: string) {
    this.source = source;
    const outcome = parseSource(source);
    if (outcome.ok === true) {
      this.parsed = outcome.parsed;
      this.analysis = analyze(outcome.parsed);
    } else {
      this.parsed = null;
      this.analysis = { info: null, diagnostics: [outcome.diagnostic] };
    }
  }

  get diagnostics(): Diagnostic[] {
    return this.analysis.diagnostics;
  }

  /** Whether the source parses and is a scene; edits need this. */
  get ok(): boolean {
    return this.parsed !== null && this.analysis.info !== null;
  }

  /** The JSX element that starts at `start`. */
  element(start: number): t.JSXElement | undefined {
    return this.parsed?.elements.get(start);
  }

  /** The tag name of the element at `start`, e.g. `Morph`. */
  elementName(start: number): string | undefined {
    const el = this.element(start);
    return el ? tagName(el.openingElement.name) : undefined;
  }

  /** The `<Scene>` element. */
  get scene(): t.JSXElement | null {
    return this.analysis.info?.scene ?? null;
  }

  // -------------------------------------------------------------------------
  // Reading
  // -------------------------------------------------------------------------

  /** How the prop at `path` of the element at `start` is written. */
  describe(start: number, path: readonly string[]): PropState {
    const loc = this.locate(start, path);
    switch (loc.kind) {
      case "no-attribute":
        return loc.spread
          ? {
              kind: "expression",
              code: "{...spread}",
              reason: "May come from a spread of props.",
              start,
              end: start,
            }
          : { kind: "absent" };
      case "missing":
        return { kind: "absent" };
      case "locked":
        return {
          kind: "expression",
          code: this.text(loc.node),
          reason: loc.reason,
          start: loc.node.start as number,
          end: loc.node.end as number,
        };
      case "node": {
        if (loc.node.type === "JSXAttribute") {
          return {
            kind: "literal",
            value: true,
            traced: false,
            start: loc.node.start as number,
            end: loc.node.end as number,
          };
        }
        const literal = evalLiteral(loc.node);
        if (literal.ok) {
          return {
            kind: "literal",
            value: literal.value,
            traced: loc.traced,
            start: loc.node.start as number,
            end: loc.node.end as number,
          };
        }
        return {
          kind: "expression",
          code: this.text(loc.node),
          reason: loc.traced ? "Computed by the code it refers to." : "Computed by an expression.",
          start: loc.node.start as number,
          end: loc.node.end as number,
        };
      }
    }
  }

  private text(node: t.Node): string {
    return this.source.slice(node.start as number, node.end as number);
  }

  private locate(start: number, path: readonly string[]): Location {
    const el = this.element(start);
    if (!el) throw new Error(`No JSX element starts at ${start}`);
    if (path.length === 0) throw new Error("Empty prop path");
    const [name, ...rest] = path;
    const attrs = el.openingElement.attributes;
    let attr: t.JSXAttribute | null = null;
    let spreadAfter = false;
    for (const a of attrs) {
      if (a.type === "JSXAttribute" && attrName(a) === name) {
        attr = a;
        spreadAfter = false;
      } else if (a.type === "JSXSpreadAttribute") {
        spreadAfter = true;
      }
    }
    if (!attr) return { kind: "no-attribute", spread: spreadAfter };
    if (spreadAfter) {
      return { kind: "locked", node: attr, reason: "A spread of props after it may override it." };
    }
    if (attr.value === null || attr.value === undefined) {
      // `<Text visible />`: a bare attribute is `true`.
      return rest.length === 0
        ? { kind: "node", node: attr, traced: false, attr }
        : { kind: "locked", node: attr, reason: "A bare attribute is `true`, not an object." };
    }
    if (attr.value.type === "StringLiteral") {
      return rest.length === 0
        ? { kind: "node", node: attr.value, traced: false, attr }
        : { kind: "locked", node: attr.value, reason: "A string has no fields." };
    }
    if (attr.value.type !== "JSXExpressionContainer") {
      return { kind: "locked", node: attr.value, reason: "Unsupported attribute value." };
    }
    const expr = attr.value.expression;
    if (expr.type === "JSXEmptyExpression") {
      return { kind: "locked", node: attr.value, reason: "Empty expression." };
    }
    const loc = this.descend(expr, rest, false, 0);
    return loc.kind === "node" ? { ...loc, attr: loc.traced ? null : attr } : loc;
  }

  /** Follows `path` into `node`, through object literals and constants. */
  private descend(node: t.Node, path: readonly string[], traced: boolean, depth: number): Location {
    if (depth > MAX_TRACE)
      return { kind: "locked", node, reason: "Too many references to follow." };
    const n = unwrap(node);

    if (n.type === "Identifier" || n.type === "MemberExpression") {
      if (n.type === "Identifier" && n.name === "undefined") {
        return path.length === 0
          ? { kind: "node", node: n, traced, attr: null }
          : { kind: "locked", node: n, reason: "`undefined` has no fields." };
      }
      const target = this.resolveReference(n, depth);
      if (target.kind !== "node") return target;
      const inner = this.descend(target.node, path, true, depth + 1);
      // A key missing from a constant: adding it there would be a surprise, so leave it to the code.
      if (inner.kind === "missing") {
        return {
          kind: "locked",
          node: n,
          reason: `Refers to ${this.text(n)}, which has no such field.`,
        };
      }
      return inner;
    }

    if (path.length === 0) return { kind: "node", node: n, traced, attr: null };

    const [key, ...rest] = path;
    if (n.type === "ObjectExpression") {
      let found: t.ObjectProperty | null = null;
      let spreadAfter = false;
      for (const prop of n.properties) {
        if (prop.type === "SpreadElement") spreadAfter = true;
        else if (prop.type === "ObjectProperty" && propertyKey(prop) === key) {
          found = prop;
          spreadAfter = false;
        } else if (prop.type === "ObjectMethod" && propertyKey(prop) === key) {
          return { kind: "locked", node: prop, reason: "A method, not a value." };
        }
      }
      if (spreadAfter) {
        return { kind: "locked", node: n, reason: "A spread in this object may set it." };
      }
      if (!found) return { kind: "missing", object: n, path: [...path], traced };
      return this.descend(found.value, rest, traced, depth + 1);
    }
    if (n.type === "ArrayExpression" && /^\d+$/.test(key)) {
      const index = Number(key);
      if (n.elements.slice(0, index + 1).some((e) => e?.type === "SpreadElement")) {
        return { kind: "locked", node: n, reason: "A spread in this array." };
      }
      const item = n.elements[index];
      if (!item) return { kind: "locked", node: n, reason: "No such item in the array." };
      return this.descend(item, rest, traced, depth + 1);
    }
    return { kind: "locked", node: n, reason: "Computed by an expression." };
  }

  /** The node a name or a member chain (`user.stats.level`) stands for. */
  private resolveReference(node: t.Identifier | t.MemberExpression, depth: number): Location {
    const chain: string[] = [];
    let base: t.Node = node;
    while (base.type === "MemberExpression") {
      const prop = base.property;
      if (!base.computed && prop.type === "Identifier") chain.unshift(prop.name);
      else if (base.computed && prop.type === "StringLiteral") chain.unshift(prop.value);
      else if (base.computed && prop.type === "NumericLiteral") chain.unshift(String(prop.value));
      else return { kind: "locked", node, reason: "Depends on a computed key." };
      base = unwrap(base.object);
    }
    if (base.type !== "Identifier") {
      return { kind: "locked", node, reason: "Computed by an expression." };
    }
    const binding = this.findBinding(base);
    if (binding.kind !== "node") return binding;
    if (chain.length === 0) return binding;
    const inner = this.descend(binding.node, chain, true, depth + 1);
    if (inner.kind === "missing") {
      return { kind: "locked", node, reason: `${this.text(node)} is not set in the code.` };
    }
    return inner;
  }

  /** The initial value of the `const` a name refers to, as seen from where the name is used. */
  private findBinding(id: t.Identifier): Location {
    const parsed = this.parsed!;
    let scope: t.Node | undefined = parsed.parents.get(id);
    while (scope) {
      if (isFunction(scope)) {
        for (const param of scope.params) {
          if (bindsName(param, id.name)) {
            return {
              kind: "locked",
              node: id,
              reason: `${id.name} is a parameter: its value is only known when the code runs.`,
            };
          }
        }
      }
      const body: t.Statement[] | null =
        scope.type === "Program" || scope.type === "BlockStatement" ? scope.body : null;
      if (body) {
        for (const raw of body) {
          const statement =
            raw.type === "ExportNamedDeclaration" && raw.declaration ? raw.declaration : raw;
          if (statement.type === "VariableDeclaration") {
            for (const decl of statement.declarations) {
              if (decl.id.type === "Identifier" && decl.id.name === id.name) {
                if (statement.kind !== "const") {
                  return {
                    kind: "locked",
                    node: id,
                    reason: `${id.name} is declared with ${statement.kind} and may change.`,
                  };
                }
                if (!decl.init) return { kind: "locked", node: id, reason: "Not initialised." };
                return { kind: "node", node: decl.init, traced: true, attr: null };
              }
              if (bindsName(decl.id, id.name)) {
                return {
                  kind: "locked",
                  node: id,
                  reason: `${id.name} comes from a destructuring pattern.`,
                };
              }
            }
          }
          if (
            (statement.type === "FunctionDeclaration" || statement.type === "ClassDeclaration") &&
            statement.id?.name === id.name
          ) {
            return {
              kind: "locked",
              node: id,
              reason: `${id.name} is a ${statement.type === "FunctionDeclaration" ? "function" : "class"}.`,
            };
          }
          if (statement.type === "ImportDeclaration") {
            for (const spec of statement.specifiers) {
              if (spec.local.name === id.name) {
                return { kind: "locked", node: id, reason: `${id.name} is imported.` };
              }
            }
          }
        }
      }
      if (
        (scope.type === "ForOfStatement" || scope.type === "ForInStatement") &&
        scope.left.type === "VariableDeclaration" &&
        scope.left.declarations.some((d) => bindsName(d.id, id.name))
      ) {
        return {
          kind: "locked",
          node: id,
          reason: `${id.name} changes with every turn of the loop.`,
        };
      }
      if (scope.type === "CatchClause" && scope.param && bindsName(scope.param, id.name)) {
        return { kind: "locked", node: id, reason: `${id.name} is a caught error.` };
      }
      scope = parsed.parents.get(scope);
    }
    return { kind: "locked", node: id, reason: `${id.name} is not declared in this file.` };
  }

  // -------------------------------------------------------------------------
  // Writing props
  // -------------------------------------------------------------------------

  /** Sets the prop at `path` of the element at `start`, writing the value where it is defined. */
  setProp(start: number, path: readonly string[], value: CodeValue): EditResult {
    if (!this.ok) return { ok: false, reason: "Fix the errors in the code first." };
    if (value === undefined) return this.removeProp(start, path);
    const loc = this.locate(start, path);
    let edits: TextEdit[];
    switch (loc.kind) {
      case "locked":
        return {
          ok: false,
          reason: loc.reason,
          start: loc.node.start as number,
          end: loc.node.end as number,
        };
      case "no-attribute": {
        const el = this.element(start)!;
        edits = [this.insertAttribute(el, path[0], nest(path.slice(1), value))];
        break;
      }
      case "missing":
        edits = [this.insertProperty(loc.object, loc.path[0], nest(loc.path.slice(1), value))];
        break;
      case "node": {
        const node = loc.node;
        if (node.type === "JSXAttribute") {
          // `<Text visible />` → `<Text visible={false} />`
          edits = [
            {
              start: node.start as number,
              end: node.end as number,
              text: `${attrName(node)}=${printAttributeValue(value)}`,
            },
          ];
          break;
        }
        if (!evalLiteral(node).ok && !isConstructedValue(node)) {
          return {
            ok: false,
            reason: loc.traced
              ? "Computed by the code it refers to: edit it in the code."
              : "Computed by an expression: edit it in the code.",
            start: node.start as number,
            end: node.end as number,
          };
        }
        const direct = loc.attr && loc.attr.value === node;
        const text =
          direct || (node.type === "StringLiteral" && loc.attr?.value === node)
            ? printAttributeValue(value)
            : printValue(value);
        edits = [{ start: node.start as number, end: node.end as number, text }];
        break;
      }
    }
    return { ok: true, edits: [...edits, ...this.importEdits(importsOf(value))] };
  }

  /** Removes the prop at `path`, so the layer falls back to its default. */
  removeProp(start: number, path: readonly string[]): EditResult {
    if (!this.ok) return { ok: false, reason: "Fix the errors in the code first." };
    const loc = this.locate(start, path);
    if (loc.kind === "no-attribute" || loc.kind === "missing") return { ok: true, edits: [] };
    if (loc.kind === "locked") {
      return {
        ok: false,
        reason: loc.reason,
        start: loc.node.start as number,
        end: loc.node.end as number,
      };
    }
    if (loc.traced) {
      return {
        ok: false,
        reason: "Defined in a constant that other code may use: remove it in the code.",
        start: loc.node.start as number,
        end: loc.node.end as number,
      };
    }
    const el = this.element(start)!;
    if (path.length === 1) {
      const attr = el.openingElement.attributes.find(
        (a): a is t.JSXAttribute => a.type === "JSXAttribute" && attrName(a) === path[0],
      )!;
      return { ok: true, edits: [this.removeWithLeadingSpace(attr)] };
    }
    // The property sits in an object literal: the parent of the value node.
    const prop = this.parsed!.parents.get(loc.node);
    const object = prop && this.parsed!.parents.get(prop);
    if (!prop || prop.type !== "ObjectProperty" || !object || object.type !== "ObjectExpression") {
      return { ok: false, reason: "Cannot remove this value from the code." };
    }
    return { ok: true, edits: [this.removeProperty(object, prop)] };
  }

  private removeWithLeadingSpace(node: t.Node): TextEdit {
    let from = node.start as number;
    while (from > 0 && /\s/.test(this.source[from - 1])) from--;
    return { start: from, end: node.end as number, text: "" };
  }

  private removeProperty(object: t.ObjectExpression, prop: t.ObjectProperty): TextEdit {
    const props = object.properties;
    const index = props.indexOf(prop);
    if (props.length === 1) {
      return { start: object.start as number, end: object.end as number, text: "{}" };
    }
    if (index < props.length - 1) {
      // `a: 1, b: 2` → remove `a: 1, ` up to the next property.
      return { start: prop.start as number, end: props[index + 1].start as number, text: "" };
    }
    // The last one: remove from the end of the previous property, comma included.
    return { start: props[index - 1].end as number, end: prop.end as number, text: "" };
  }

  private insertAttribute(el: t.JSXElement, name: string, value: CodeValue): TextEdit {
    const opening = el.openingElement;
    const attrs = opening.attributes;
    const text = `${name}=${printAttributeValue(value)}`;
    if (attrs.length === 0) {
      const at = (opening.typeParameters?.end ?? opening.name.end) as number;
      return { start: at, end: at, text: ` ${text}` };
    }
    const last = attrs[attrs.length - 1];
    if (
      !sameLine(this.source, opening.start as number, last.start as number) &&
      startsLine(this.source, last.start as number)
    ) {
      const indent = lineIndent(this.source, last.start as number);
      return { start: last.end as number, end: last.end as number, text: `\n${indent}${text}` };
    }
    return { start: last.end as number, end: last.end as number, text: ` ${text}` };
  }

  private insertProperty(object: t.ObjectExpression, key: string, value: CodeValue): TextEdit {
    const text = `${printKey(key)}: ${printValue(value)}`;
    const props = object.properties;
    if (props.length === 0) {
      return { start: object.start as number, end: object.end as number, text: `{ ${text} }` };
    }
    const last = props[props.length - 1];
    const lastEnd = last.end as number;
    // A comma after the last property, possibly with blanks before it.
    let after = lastEnd;
    while (after < object.end! && /[ \t]/.test(this.source[after])) after++;
    const trailingComma = this.source[after] === ",";
    const multiline =
      !sameLine(this.source, object.start as number, last.start as number) &&
      startsLine(this.source, last.start as number);
    if (multiline) {
      const indent = lineIndent(this.source, last.start as number);
      return trailingComma
        ? { start: after + 1, end: after + 1, text: `\n${indent}${text},` }
        : { start: lastEnd, end: lastEnd, text: `,\n${indent}${text}` };
    }
    return trailingComma
      ? { start: after + 1, end: after + 1, text: ` ${text},` }
      : { start: lastEnd, end: lastEnd, text: `, ${text}` };
  }

  /** Edits that add the names to the imports, where they are missing. */
  importEdits(specs: readonly ImportSpec[]): TextEdit[] {
    if (!this.parsed || specs.length === 0) return [];
    const body = this.parsed.ast.program.body;
    const imports = body.filter((s): s is t.ImportDeclaration => s.type === "ImportDeclaration");
    const edits: TextEdit[] = [];
    const byModule = new Map<string, Set<string>>();
    for (const spec of specs) {
      const known = imports.some((d) => d.specifiers.some((s) => s.local.name === spec.name));
      if (known) continue;
      if (!byModule.has(spec.from)) byModule.set(spec.from, new Set());
      byModule.get(spec.from)!.add(spec.name);
    }
    for (const [from, names] of byModule) {
      const decl = imports.find(
        (d) => d.source.value === from && d.specifiers.some((s) => s.type === "ImportSpecifier"),
      );
      const list = [...names].sort();
      if (decl) {
        const named = decl.specifiers.filter((s) => s.type === "ImportSpecifier");
        const last = named[named.length - 1];
        edits.push({
          start: last.end as number,
          end: last.end as number,
          text: `, ${list.join(", ")}`,
        });
      } else {
        const lastImport = imports[imports.length - 1];
        const at = lastImport ? (lastImport.end as number) : 0;
        const line = `import { ${list.join(", ")} } from "${from}";`;
        edits.push(
          lastImport
            ? { start: at, end: at, text: `\n${line}` }
            : { start: 0, end: 0, text: `${line}\n` },
        );
      }
    }
    return edits;
  }

  // -------------------------------------------------------------------------
  // Structure
  // -------------------------------------------------------------------------

  /**
   * Inserts JSX as a child of the element at `parent`: before the child element that starts at
   * `before`, or after the last child when `before` is `null`.
   */
  insertElement(
    parent: number,
    before: number | null,
    jsx: string,
    imports: ImportSpec[] = [],
  ): EditResult {
    if (!this.ok) return { ok: false, reason: "Fix the errors in the code first." };
    const el = this.element(parent);
    if (!el) return { ok: false, reason: "No such parent element." };
    const edit = this.insertionEdit(el, before, jsx);
    if (edit.ok === false) return edit;
    return { ok: true, edits: [...edit.edits, ...this.importEdits(imports)] };
  }

  private insertionEdit(el: t.JSXElement, before: number | null, jsx: string): EditResult {
    const src = this.source;
    const parentIndent = lineIndent(src, el.start as number);
    const children = el.children.filter((c) => c.type !== "JSXText" || c.value.trim() !== "");
    if (before !== null) {
      const target = children.find((c) => c.start === before);
      if (!target)
        return { ok: false, reason: "The element to insert before is not a child of the parent." };
      if (startsLine(src, before)) {
        const indent = lineIndent(src, before);
        const lineStart = src.lastIndexOf("\n", before - 1) + 1;
        return {
          ok: true,
          edits: [
            { start: lineStart, end: lineStart, text: `${indent}${reindent(jsx, indent)}\n` },
          ],
        };
      }
      return {
        ok: true,
        edits: [{ start: before, end: before, text: `${reindent(jsx, parentIndent)} ` }],
      };
    }
    if (children.length > 0) {
      const last = children[children.length - 1];
      const indent = startsLine(src, last.start as number)
        ? lineIndent(src, last.start as number)
        : `${parentIndent}  `;
      return {
        ok: true,
        edits: [
          {
            start: last.end as number,
            end: last.end as number,
            text: `\n${indent}${reindent(jsx, indent)}`,
          },
        ],
      };
    }
    const indent = `${parentIndent}  `;
    const body = `\n${indent}${reindent(jsx, indent)}\n${parentIndent}`;
    if (el.openingElement.selfClosing) {
      // `<Group />` → `<Group>…</Group>`
      const opening = el.openingElement;
      const name = src.slice(opening.name.start as number, opening.name.end as number);
      const end = opening.end as number;
      let close = end - 2; // the `/>`
      while (close > (opening.start as number) && /\s/.test(src[close - 1])) close--;
      const head = src.slice(opening.start as number, close);
      return {
        ok: true,
        edits: [{ start: opening.start as number, end, text: `${head}>${body}</${name}>` }],
      };
    }
    const from = el.openingElement.end as number;
    const to = el.closingElement!.start as number;
    return { ok: true, edits: [{ start: from, end: to, text: body }] };
  }

  /** Removes the element at `start` from the code. */
  removeElement(start: number): EditResult {
    if (!this.ok) return { ok: false, reason: "Fix the errors in the code first." };
    const el = this.element(start);
    if (!el) return { ok: false, reason: "No such element." };
    const check = this.checkMovable(el);
    if (check) return check;
    return { ok: true, edits: [this.removalEdit(el)] };
  }

  private checkMovable(el: t.JSXElement): EditResult | null {
    if (el === this.scene)
      return { ok: false, reason: "The <Scene> itself cannot be removed or moved." };
    const parent = this.parsed!.parents.get(el);
    if (!parent || (parent.type !== "JSXElement" && parent.type !== "JSXFragment")) {
      return {
        ok: false,
        reason:
          "This element is produced by an expression (such as .map()): change it in the code.",
        start: el.start as number,
        end: el.end as number,
      };
    }
    return null;
  }

  private removalEdit(el: t.Node): TextEdit {
    const src = this.source;
    const start = el.start as number;
    const end = el.end as number;
    const lineStart = src.lastIndexOf("\n", start - 1) + 1;
    let lineEnd = src.indexOf("\n", end);
    if (lineEnd === -1) lineEnd = src.length;
    if (/^[ \t]*$/.test(src.slice(lineStart, start)) && /^[ \t]*$/.test(src.slice(end, lineEnd))) {
      return { start: lineStart, end: Math.min(src.length, lineEnd + 1), text: "" };
    }
    return { start, end, text: "" };
  }

  /**
   * Moves the element at `start` into the element at `parent`, before the child at `before` (or
   * last). Comments and formatting inside the element move with it.
   */
  moveElement(start: number, parent: number, before: number | null): EditResult {
    if (!this.ok) return { ok: false, reason: "Fix the errors in the code first." };
    const el = this.element(start);
    const target = this.element(parent);
    if (!el || !target) return { ok: false, reason: "No such element." };
    const check = this.checkMovable(el);
    if (check) return check;
    if (before === start) return { ok: true, edits: [] };
    if ((target.start as number) >= start && (target.end as number) <= (el.end as number)) {
      return { ok: false, reason: "An element cannot be moved into itself." };
    }
    const jsx = dedent(this.source.slice(start, el.end as number), lineIndent(this.source, start));
    const removal = this.removalEdit(el);
    const insertion = this.insertionEdit(target, before, jsx);
    if (insertion.ok === false) return insertion;
    const edits = [removal, ...insertion.edits];
    // The insertion may fall inside the removed range only when it is next to it.
    for (const edit of insertion.edits) {
      if (edit.start > removal.start && edit.start < removal.end) {
        edit.start = edit.end = removal.end;
      }
    }
    return { ok: true, edits };
  }
}

function isFunction(node: t.Node): node is t.Function {
  return (
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "ArrowFunctionExpression" ||
    node.type === "ObjectMethod" ||
    node.type === "ClassMethod"
  );
}

/** Whether a binding pattern (a parameter, a destructuring) declares `name`. */
function bindsName(pattern: t.Node, name: string): boolean {
  switch (pattern.type) {
    case "Identifier":
      return pattern.name === name;
    case "AssignmentPattern":
      return bindsName(pattern.left, name);
    case "RestElement":
      return bindsName(pattern.argument, name);
    case "ArrayPattern":
      return pattern.elements.some((e) => e !== null && bindsName(e, name));
    case "ObjectPattern":
      return pattern.properties.some((p) =>
        p.type === "RestElement" ? bindsName(p, name) : bindsName(p.value, name),
      );
    case "TSParameterProperty":
      return bindsName(pattern.parameter, name);
    default:
      return false;
  }
}

/** Indents every line but the first with `indent`. */
function reindent(text: string, indent: string): string {
  return text.replace(/\n/g, `\n${indent}`);
}

/** Removes `indent` from the start of every line but the first. */
function dedent(text: string, indent: string): string {
  if (!indent) return text;
  return text
    .split("\n")
    .map((line, i) => (i > 0 && line.startsWith(indent) ? line.slice(indent.length) : line))
    .join("\n");
}

/**
 * Applies prop changes one after another, each against the code the previous one produced, and
 * returns the new code with the single edit that turns the old code into it (one undo step).
 * Stops at the first change that cannot be made.
 */
export function applyChanges(
  source: string,
  changes: readonly PropChange[],
):
  | { ok: true; source: string; edit: TextEdit | null }
  | { ok: false; reason: string; start?: number; end?: number } {
  let current = source;
  const history: TextEdit[][] = [];
  for (const change of changes) {
    let element = change.element;
    for (const edits of history) element = mapOffset(element, edits);
    const model = new SourceModel(current);
    const result =
      change.value === REMOVE
        ? model.removeProp(element, change.path)
        : model.setProp(element, change.path, change.value);
    if (result.ok === false) return result;
    current = applyEdits(current, result.edits);
    history.push(result.edits);
  }
  return { ok: true, source: current, edit: diffEdit(source, current) };
}
