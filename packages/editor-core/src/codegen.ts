import type * as t from "@babel/types";
import type { IOLazyCanvas } from "@nmmty/lazycanvas";
import { type TextEdit, applyEdits } from "./edits";
import { type FontUse, fontFilePath, fontSource, primaryFamily } from "./fonts";
import { SourceModel } from "./model";
import { attrName, lineIndent, tagName, unwrap, walk } from "./parse";
import type { RunResult } from "./runtime";

export type NodeVariant = "classic" | "jsx";

export interface NodeCodeOptions {
  /** `classic`: layers made with `new Morph({ … })`; `jsx`: the JSX runtime of LazyCanvas. */
  variant: NodeVariant;
  /** The size of the scene, as the code produced it. */
  width: number;
  height: number;
  /** The base name of the exported file. */
  fileName?: string;
  /**
   * The fonts the scene is drawn in (see `fontsOf`): the script loads the bundled ones and says
   * where to put the files of the others.
   */
  fonts?: FontUse[];
}

const NODE_IMPORTS = {
  adapter: `import { NodeCanvasAdapter } from "@nmmty/adapter-node";`,
  exporter: `import { Exporter } from "@nmmty/lazycanvas/node";`,
};

/**
 * The scene as a Node.js script that renders it to a PNG file. The code of the scene, its
 * constants, `.map()` calls and comments, is kept; only the React parts are swapped for their
 * LazyCanvas counterparts.
 */
export function toNodeCode(source: string, options: NodeCodeOptions): string {
  const model = new SourceModel(source);
  const info = model.analysis.info;
  if (!model.parsed || !info) throw new Error("The code has errors: fix them first.");
  const { ast } = model.parsed;
  const src = source;
  const edits: TextEdit[] = [];

  // Imports: everything from LazyCanvas stays, the layer components come from the core.
  const core = new Map<string, string>(); // local → imported
  const keptImports: string[] = [];
  let firstImport = -1;
  for (const statement of ast.program.body) {
    if (statement.type !== "ImportDeclaration") continue;
    if (firstImport < 0) firstImport = statement.start as number;
    const from = statement.source.value;
    if (from === "@nmmty/adapter-react") {
      for (const spec of statement.specifiers) {
        if (spec.type !== "ImportSpecifier") continue;
        const imported =
          spec.imported.type === "Identifier" ? spec.imported.name : spec.imported.value;
        if (imported === "Scene" || imported === "useScene") continue;
        core.set(spec.local.name, imported);
      }
    } else if (from === "@nmmty/lazycanvas") {
      for (const spec of statement.specifiers) {
        if (spec.type === "ImportSpecifier") {
          const imported =
            spec.imported.type === "Identifier" ? spec.imported.name : spec.imported.value;
          core.set(spec.local.name, imported);
        } else {
          keptImports.push(src.slice(statement.start as number, statement.end as number));
        }
      }
    } else if (from !== "react") {
      keptImports.push(src.slice(statement.start as number, statement.end as number));
    }
    edits.push(removeStatement(src, statement));
  }
  core.set("Scene", "Scene");
  const fonts = options.fonts ?? [];
  const bundled = fonts.some((f) => fontSource(f.family) === "bundled");
  const downloaded = fonts.filter((f) => fontSource(f.family) === "google");
  if (downloaded.length > 0 && !core.has("Font")) core.set("Font", "Font");
  if (options.variant === "classic") {
    // `<group>` becomes `new Group(…)`.
    let usesGroupTag = false;
    walk(ast.program, (node) => {
      if (node.type === "JSXElement" && tagName(node.openingElement.name) === "group")
        usesGroupTag = true;
    });
    if (usesGroupTag && ![...core.values()].includes("Group")) core.set("Group", "Group");
  }

  const coreList = [...core.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([local, imported]) => (local === imported ? local : `${imported} as ${local}`));
  const header = [
    ...(options.variant === "jsx"
      ? [
          "/** @jsxImportSource @nmmty/lazycanvas */",
          '// Save as a .tsx file. With tsconfig `"jsx": "react-jsx"` and `"jsxImportSource": "@nmmty/lazycanvas"`',
          "// the pragma above is not needed.",
        ]
      : []),
    NODE_IMPORTS.adapter,
    `import { ${coreList.join(", ")} } from "@nmmty/lazycanvas";`,
    NODE_IMPORTS.exporter,
    ...(bundled ? ['import { Fonts } from "@nmmty/lazycanvas/fonts";'] : []),
    ...keptImports.filter((line) => !line.includes('"@nmmty/lazycanvas"') || !line.includes("{")),
  ].join("\n");

  // `export default function Card` → `function Card`.
  const exported = ast.program.body.find(
    (s): s is t.ExportDefaultDeclaration => s.type === "ExportDefaultDeclaration",
  )!;
  const component = info.component;
  let componentName = "scene";
  if (exported.declaration.type === "Identifier") {
    componentName = exported.declaration.name;
    edits.push(removeStatement(src, exported));
  } else if (exported.declaration.type === "FunctionDeclaration" && exported.declaration.id) {
    componentName = exported.declaration.id.name;
    edits.push({
      start: exported.start as number,
      end: exported.declaration.start as number,
      text: "",
    });
  } else {
    edits.push({
      start: exported.start as number,
      end: exported.declaration.start as number,
      text: `const ${componentName} = `,
    });
    if (src[(exported.end as number) - 1] !== ";") {
      edits.push({ start: exported.end as number, end: exported.end as number, text: ";" });
    }
  }

  // The `<Scene>` it returns becomes what `scene.load` takes: its only child, or a list.
  const scene = info.scene;
  const children = scene.children.filter((c) => !(c.type === "JSXText" && c.value.trim() === ""));
  const single = children.length === 1 && children[0].type === "JSXElement";
  const convert = (start: number, end: number) =>
    options.variant === "classic" ? convertJSX(model, start, end) : src.slice(start, end);
  let replacement: string;
  if (single) {
    replacement = convert(children[0].start as number, children[0].end as number);
    replacement = dedentBy(
      replacement,
      lineIndent(src, children[0].start as number),
      lineIndent(src, scene.start as number),
    );
  } else if (options.variant === "jsx") {
    replacement = `<>${src.slice(scene.openingElement.end as number, scene.closingElement!.start as number)}</>`;
  } else {
    const indent = lineIndent(src, scene.start as number);
    const items = children
      .map((child) => childToClassic(model, child, `${indent}  `))
      .filter(Boolean);
    replacement = `[\n${items.map((i) => `${indent}  ${i}${isComment(i) ? "" : ","}`).join("\n")}\n${indent}]`;
  }
  edits.push({ start: scene.start as number, end: scene.end as number, text: replacement });

  // Every other JSX of the file (helpers, constants) is converted as well.
  if (options.variant === "classic") {
    for (const node of outermostJSX(model)) {
      if (
        (node.start as number) >= (scene.start as number) &&
        (node.end as number) <= (scene.end as number)
      )
        continue;
      edits.push({
        start: node.start as number,
        end: node.end as number,
        text: convertJSX(model, node.start as number, node.end as number),
      });
    }
  }

  let body = applyEdits(src, edits)
    .replace(/^\s*\n/, "")
    .trimEnd();
  const load = single
    ? `scene.load(${componentName}());`
    : `for (const layer of ${componentName}().flat(Number.POSITIVE_INFINITY)) scene.load(layer);`;
  const footer = [
    "",
    `const scene = new Scene(${options.width}, ${options.height}, { adapter: new NodeCanvasAdapter() });`,
    ...(bundled
      ? ["// Geist, bundled with LazyCanvas.", "scene.lazyCanvas.manager.fonts.loadFonts(Fonts);"]
      : []),
    ...downloaded.flatMap((font) => {
      const family = primaryFamily(font.family);
      const slug = family.replace(/\s+/g, "+");
      return [
        `// "${family}" from Google Fonts: download it from https://fonts.google.com/specimen/${slug}`,
        "// and put the files where these lines look for them.",
        ...font.weights.map(
          (weight) =>
            `scene.lazyCanvas.manager.fonts.add(new Font().setFamily(${JSON.stringify(family)}).setWeight(${weight}).setPath(${JSON.stringify(fontFilePath(family, weight))}));`,
        ),
      ];
    }),
    load,
    `await new Exporter(scene).export("png", { name: ${JSON.stringify(options.fileName ?? componentName.toLowerCase())}, saveAsFile: true });`,
  ].join("\n");

  body = body.replace(/\n{3,}/g, "\n\n");
  return `${header}\n\n${body}\n${footer}\n`;
}

/** Removes a whole statement and the line break after it. */
function removeStatement(src: string, node: t.Node): TextEdit {
  let end = node.end as number;
  while (end < src.length && (src[end] === " " || src[end] === "\t")) end++;
  if (src[end] === "\r") end++;
  if (src[end] === "\n") end++;
  return { start: node.start as number, end, text: "" };
}

/** JSX nodes that are not inside other JSX, in source order. */
function outermostJSX(model: SourceModel): Array<t.JSXElement | t.JSXFragment> {
  const out: Array<t.JSXElement | t.JSXFragment> = [];
  walk(model.parsed!.ast.program, (node) => {
    if (node.type === "JSXElement" || node.type === "JSXFragment") {
      out.push(node);
      return false;
    }
  });
  return out;
}

/** The text of `[start, end)` with every JSX in it turned into constructor calls. */
function convertJSX(model: SourceModel, start: number, end: number): string {
  const src = model.source;
  const edits: TextEdit[] = [];
  walk(model.parsed!.ast.program, (node) => {
    const s = node.start as number;
    const e = node.end as number;
    if (e <= start || s >= end) return false;
    if ((node.type === "JSXElement" || node.type === "JSXFragment") && s >= start && e <= end) {
      edits.push({
        start: s - start,
        end: e - start,
        text: jsxToClassic(model, node, lineIndent(src, s)),
      });
      return false;
    }
  });
  return applyEdits(src.slice(start, end), edits);
}

/** `<Morph a={1}><Text /></Morph>` → `new Morph({ a: 1 }).add(new Text({}))`. */
function jsxToClassic(
  model: SourceModel,
  node: t.JSXElement | t.JSXFragment,
  indent: string,
): string {
  if (node.type === "JSXFragment") {
    const items = node.children
      .map((c) => childToClassic(model, c, `${indent}  `))
      .filter((c) => c && !isComment(c));
    return `[${items.join(", ")}]`;
  }
  const src = model.source;
  const opening = node.openingElement;
  const name = tagName(opening.name);
  const cls = name === "group" ? "Group" : name;
  if (!/^[A-Z]/.test(name) && name !== "group") return "null";

  const entries: string[] = [];
  for (const attr of opening.attributes) {
    if (attr.type === "JSXSpreadAttribute") {
      entries.push(
        `...${convertJSX(model, attr.argument.start as number, attr.argument.end as number)}`,
      );
      continue;
    }
    const key = attrName(attr);
    if (key === "key" || key === "ref") continue;
    const printedKey = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
    if (attr.value === null || attr.value === undefined) entries.push(`${printedKey}: true`);
    else if (attr.value.type === "StringLiteral")
      entries.push(`${printedKey}: ${JSON.stringify(attr.value.value)}`);
    else if (
      attr.value.type === "JSXExpressionContainer" &&
      attr.value.expression.type !== "JSXEmptyExpression"
    ) {
      const expr = attr.value.expression;
      entries.push(`${printedKey}: ${convertJSX(model, expr.start as number, expr.end as number)}`);
    }
  }
  const inner = `${indent}  `;
  const oneLine = `{ ${entries.join(", ")} }`;
  const props =
    entries.length === 0
      ? "{}"
      : oneLine.length <= 80 && !oneLine.includes("\n")
        ? oneLine
        : `{\n${entries.map((e) => `${inner}${e},`).join("\n")}\n${indent}}`;

  const kids = node.children.map((c) => childToClassic(model, c, inner)).filter(Boolean);
  const created = `new ${cls}(${props})`;
  if (kids.length === 0) return created;
  return `${created}.add(\n${kids.map((k) => `${inner}${k}${isComment(k) ? "" : ","}`).join("\n")}\n${indent})`;
}

/** One child of a JSX element as an argument of `.add(…)`. */
function childToClassic(model: SourceModel, child: t.Node, indent: string): string {
  switch (child.type) {
    case "JSXText":
      return "";
    case "JSXElement":
      return jsxToClassic(model, child, indent);
    case "JSXFragment":
      return `...${jsxToClassic(model, child, indent)}`;
    case "JSXSpreadChild":
      return `...${convertJSX(model, child.expression.start as number, child.expression.end as number)}`;
    case "JSXExpressionContainer": {
      if (child.expression.type === "JSXEmptyExpression") {
        // `{/* a comment */}` stays a comment between the arguments.
        const text = model.source
          .slice((child.start as number) + 1, (child.end as number) - 1)
          .trim();
        return text.startsWith("/*") || text.startsWith("//") ? text : "";
      }
      const expr = unwrap(child.expression);
      const text = convertJSX(
        model,
        child.expression.start as number,
        child.expression.end as number,
      );
      const isListCall =
        expr.type === "CallExpression" &&
        expr.callee.type === "MemberExpression" &&
        expr.callee.property.type === "Identifier" &&
        ["map", "flatMap", "filter"].includes(expr.callee.property.name);
      return isListCall ? `...${text}` : `...[${text}].flat().filter(Boolean)`;
    }
    default:
      return "";
  }
}

function isComment(text: string): boolean {
  return text.startsWith("/*") || text.startsWith("//");
}

/** Shifts the lines after the first from one indentation to another. */
function dedentBy(text: string, from: string, to: string): string {
  if (from === to) return text;
  return text
    .split("\n")
    .map((line, i) => (i > 0 && line.startsWith(from) ? to + line.slice(from.length) : line))
    .join("\n");
}

/**
 * The scene as JSON that `JSONReader.read` turns back into a canvas. Ids the code did not set are
 * left out, so the text does not change from one run to the next.
 */
export function toJSONDocument(result: RunResult): IOLazyCanvas {
  return {
    options: { width: result.width, height: result.height, animated: false, exportType: "png" },
    layers: result.roots.map((layer) =>
      stripIds(JSON.parse(JSON.stringify(layer)), layer),
    ) as unknown as IOLazyCanvas["layers"],
  };
}

/** Removes the generated ids from a serialized layer and its children. */
function stripIds(json: Record<string, unknown>, layer: unknown): Record<string, unknown> {
  const props = (layer as { props?: { id?: unknown } }).props;
  if (!props || props.id === undefined) json.id = undefined;
  const kids = (layer as { layers?: unknown[]; children?: unknown[] }).layers;
  if (Array.isArray(json.layers) && Array.isArray(kids)) {
    json.layers = (json.layers as Record<string, unknown>[]).map((child, i) =>
      stripIds(child, kids[i]),
    );
  }
  return json;
}
