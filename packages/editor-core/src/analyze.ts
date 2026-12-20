import type * as t from "@babel/types";
import type { Diagnostic } from "./edits";
import { type Parsed, tagName, unwrap, walk } from "./parse";

/** Modules a playground scene may import from. */
export const ALLOWED_MODULES = [
  "@nmmty/adapter-react",
  "@nmmty/lazycanvas",
  "@nmmty/lazycanvas/effects",
  "react",
] as const;

/** Names exported by `@nmmty/adapter-react` that create layers. */
export const LAYER_COMPONENTS = [
  "Morph",
  "Text",
  "Image",
  "Line",
  "Bezier",
  "Quadratic",
  "Polygon",
  "Path2D",
  "Group",
] as const;

/** What the analysis found out about a scene. */
export interface SceneInfo {
  /** The function exported by default. */
  component: t.Function;
  /** The `<Scene>` element it returns. */
  scene: t.JSXElement;
  /** Local name → name imported from `@nmmty/adapter-react`, e.g. `M` → `Morph`. */
  reactImports: Map<string, string>;
}

export type Analysis = { info: SceneInfo | null; diagnostics: Diagnostic[] };

function at(node: t.Node, message: string, severity: Diagnostic["severity"] = "error"): Diagnostic {
  return { message, start: node.start as number, end: node.end as number, severity };
}

/**
 * Checks that the source is a scene the playground can run and edit: imports only LazyCanvas,
 * exports a synchronous function by default that returns `<Scene>`, and uses no React hooks.
 */
export function analyze(parsed: Parsed): Analysis {
  const diagnostics: Diagnostic[] = [];
  const reactImports = new Map<string, string>();
  const program = parsed.ast.program;
  const functions = new Map<string, t.Function>();

  for (const statement of program.body) {
    if (statement.type === "ImportDeclaration") {
      const from = statement.source.value;
      if (!(ALLOWED_MODULES as readonly string[]).includes(from)) {
        diagnostics.push(
          at(
            statement.source,
            `Only ${ALLOWED_MODULES.map((m) => `"${m}"`).join(", ")} can be imported in the playground.`,
          ),
        );
      }
      if (from === "@nmmty/adapter-react") {
        for (const spec of statement.specifiers) {
          if (spec.type === "ImportSpecifier") {
            const imported =
              spec.imported.type === "Identifier" ? spec.imported.name : spec.imported.value;
            reactImports.set(spec.local.name, imported);
          }
        }
      }
    }
    if (statement.type === "FunctionDeclaration" && statement.id) {
      functions.set(statement.id.name, statement);
    }
    if (statement.type === "VariableDeclaration") {
      for (const decl of statement.declarations) {
        const init = decl.init && unwrap(decl.init);
        if (
          decl.id.type === "Identifier" &&
          init &&
          (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression")
        ) {
          functions.set(decl.id.name, init);
        }
      }
    }
  }

  walk(parsed.ast.program, (node) => {
    if (
      (node.type === "FunctionDeclaration" ||
        node.type === "FunctionExpression" ||
        node.type === "ArrowFunctionExpression" ||
        node.type === "ObjectMethod" ||
        node.type === "ClassMethod") &&
      (node.async || node.generator)
    ) {
      diagnostics.push(
        at(
          node,
          node.async
            ? "Async functions are not supported: a scene is drawn from synchronous code."
            : "Generator functions are not supported in the playground.",
        ),
      );
    }
    if (node.type === "AwaitExpression") {
      diagnostics.push(
        at(node, "`await` is not supported: a scene is drawn from synchronous code."),
      );
    }
    if (node.type === "CallExpression") {
      const callee = node.callee;
      const name =
        callee.type === "Identifier"
          ? callee.name
          : callee.type === "MemberExpression" &&
              !callee.computed &&
              callee.property.type === "Identifier"
            ? callee.property.name
            : "";
      if (/^use[A-Z]/.test(name)) {
        diagnostics.push(
          at(
            node,
            `React hooks such as ${name}() are not supported: the playground draws the scene once from plain code.`,
          ),
        );
      }
    }
    if (
      node.type === "ImportExpression" ||
      (node.type === "CallExpression" && node.callee.type === "Import")
    ) {
      diagnostics.push(at(node, "Dynamic import() is not supported in the playground."));
    }
  });

  let component: t.Function | null = null;
  const exported = program.body.find(
    (s): s is t.ExportDefaultDeclaration => s.type === "ExportDefaultDeclaration",
  );
  if (exported) {
    const decl = exported.declaration;
    if (
      decl.type === "FunctionDeclaration" ||
      decl.type === "ArrowFunctionExpression" ||
      decl.type === "FunctionExpression"
    ) {
      component = decl;
    } else if (decl.type === "Identifier") {
      component = functions.get(decl.name) ?? null;
    }
  }
  if (!component) {
    diagnostics.push({
      message:
        "Export a function by default that returns <Scene>: `export default function Card() { … }`.",
      start: exported?.start ?? 0,
      end: exported?.end ?? 0,
      severity: "error",
    });
    return { info: null, diagnostics };
  }

  const scene = returnedScene(component, reactImports);
  if (!scene) {
    diagnostics.push(
      at(component, "The default export must return a <Scene> element from @nmmty/adapter-react."),
    );
    return { info: null, diagnostics };
  }

  for (const element of parsed.elements.values()) {
    const name = tagName(element.openingElement.name);
    if (name === "group" || name === "Fragment" || name === "React.Fragment" || element === scene)
      continue;
    const imported = reactImports.get(name);
    if (!imported && /^[A-Z]/.test(name)) {
      diagnostics.push(
        at(
          element.openingElement.name,
          `<${name}> is not a layer component, so <Scene> skips it. Call it as a function instead: {${name}({ … })}.`,
          "warning",
        ),
      );
    }
  }

  return { info: { component, scene, reactImports }, diagnostics };
}

/** The `<Scene>` element the component returns, if it returns one directly. */
function returnedScene(
  component: t.Function,
  reactImports: Map<string, string>,
): t.JSXElement | null {
  let returned: t.Node | null | undefined = null;
  if (component.body.type !== "BlockStatement") {
    returned = component.body;
  } else {
    for (const statement of component.body.body) {
      if (statement.type === "ReturnStatement") returned = statement.argument;
    }
  }
  if (!returned) return null;
  const node = unwrap(returned);
  if (node.type !== "JSXElement") return null;
  const name = tagName(node.openingElement.name);
  return reactImports.get(name) === "Scene" ? node : null;
}
