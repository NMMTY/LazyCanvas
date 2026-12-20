import type * as t from "@babel/types";
import * as lc from "@nmmty/lazycanvas";
import * as effects from "@nmmty/lazycanvas/effects";
import { transform } from "sucrase";
import { LAYER_COMPONENTS } from "./analyze";
import { type Diagnostic, type TextEdit, applyEdits } from "./edits";
import { SourceModel } from "./model";
import { walk } from "./parse";

type Layer = lc.AnyLayer | lc.Group;

/** Where a layer was written in the source. */
export interface LayerSource {
  /** Offset of the `<` of the JSX element that made the layer. */
  element: number;
  /** Which of the layers made by this element it is (more than one when it sits in a `.map()`). */
  instance: number;
  /** How many layers the element made. */
  count: number;
}

/** A scene the code produced. */
export interface RunResult {
  /** Offset of the `<` of `<Scene>`. */
  scene: number;
  width: number;
  height: number;
  /** The layers `<Scene>` holds, in order. */
  roots: Layer[];
  /** Every layer, parents before children. */
  layers: Layer[];
  /** Where the layer was written. */
  sourceOf(layer: Layer): LayerSource | undefined;
  /** The layers made by the element at `element`, in order. */
  layersOf(element: number): Layer[];
  /**
   * The scenes of patterns written in JSX (`new Pattern({ props: { src: { width, height, layers } } })`),
   * each with the layer whose prop holds it. Their layers are in `layers` and `sourceOf` too.
   */
  patterns: PatternSceneRun[];
}

/** A pattern's scene, as the code made it. */
export interface PatternSceneRun {
  /** The layer the pattern fills or outlines. */
  owner: Layer;
  /** Where the pattern is in the props of `owner`: `["color"]`, `["stroke", "0", "color"]`… */
  path: string[];
  width: number;
  height: number;
  roots: Layer[];
}

export interface RunOptions {
  /** How many loop iterations one run may take before it is stopped (default 1 000 000). */
  maxIterations?: number;
}

export type RunOutcome =
  | { ok: true; result: RunResult; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };

const LOC_PROP = "__lcloc";
const LAYER_CLASS = Symbol.for("@nmmty/editor-core:layerClass");
const SCENE = Symbol.for("@nmmty/editor-core:scene");
const FRAGMENT = Symbol.for("@nmmty/editor-core:fragment");
const ELEMENT = Symbol.for("@nmmty/editor-core:element");

interface Element {
  [ELEMENT]: true;
  type: unknown;
  props: Record<string, unknown>;
  children: unknown[];
}

function isElement(value: unknown): value is Element {
  return typeof value === "object" && value !== null && (value as Element)[ELEMENT] === true;
}

function hookError(name: string): () => never {
  return () => {
    throw new Error(`${name}() is not supported in the playground.`);
  };
}

function layerComponent(cls: unknown, name: string) {
  return { [LAYER_CLASS]: cls, displayName: name };
}

/** What `import … from "@nmmty/adapter-react"` gives the code in the playground. */
function adapterReactModule(): Record<string, unknown> {
  const mod: Record<string, unknown> = {
    Scene: { [SCENE]: true, displayName: "Scene" },
    createLayerComponent: (cls: unknown, name?: string) =>
      layerComponent(cls, name ?? (cls as { name?: string }).name ?? "Layer"),
    registerLayer: (name: string, cls: unknown) => layerComponent(cls, name),
    useScene: hookError("useScene"),
  };
  for (const name of LAYER_COMPONENTS)
    mod[name] = layerComponent((lc as Record<string, unknown>)[name], name);
  return mod;
}

function reactModule(): Record<string, unknown> {
  const mod: Record<string, unknown> = { Fragment: FRAGMENT };
  for (const hook of [
    "useState",
    "useEffect",
    "useMemo",
    "useRef",
    "useCallback",
    "useContext",
    "useLayoutEffect",
    "useReducer",
  ]) {
    mod[hook] = hookError(hook);
  }
  mod.default = mod;
  return mod;
}

/**
 * Inserts what the run needs into the code: the source offset of every JSX element as an
 * attribute, and a counter at the start of every loop body.
 */
function instrument(model: SourceModel): string {
  const edits: TextEdit[] = [];
  const guard = "__lc.g();";
  walk(model.parsed!.ast.program, (node) => {
    if (node.type === "JSXElement") {
      const opening = node.openingElement;
      const at = (opening.typeParameters?.end ?? opening.name.end) as number;
      edits.push({ start: at, end: at, text: ` ${LOC_PROP}={${node.start}}` });
    }
    if (
      node.type === "ForStatement" ||
      node.type === "WhileStatement" ||
      node.type === "DoWhileStatement" ||
      node.type === "ForInStatement" ||
      node.type === "ForOfStatement"
    ) {
      const body = (node as t.Loop).body;
      if (body.type === "BlockStatement") {
        const at = (body.start as number) + 1;
        edits.push({ start: at, end: at, text: guard });
      } else {
        edits.push({ start: body.start as number, end: body.start as number, text: `{${guard}` });
        edits.push({ start: body.end as number, end: body.end as number, text: "}" });
      }
    }
  });
  return applyEdits(model.source, edits);
}

/**
 * Runs the code of a scene the way `<Scene>` from `@nmmty/adapter-react` would and builds its
 * layers with LazyCanvas itself. Every layer remembers the JSX element it came from.
 */
export function runSource(source: string, options: RunOptions = {}): RunOutcome {
  const model = new SourceModel(source);
  const diagnostics = [...model.diagnostics];
  if (!model.ok || diagnostics.some((d) => d.severity === "error"))
    return { ok: false, diagnostics };

  let code: string;
  try {
    code = transform(instrument(model), {
      transforms: ["typescript", "jsx", "imports"],
      jsxPragma: "__lc.h",
      jsxFragmentPragma: "__lc.F",
      production: true,
    }).code;
  } catch (error) {
    diagnostics.push({
      message: String((error as Error).message ?? error),
      start: 0,
      end: 0,
      severity: "error",
    });
    return { ok: false, diagnostics };
  }

  const max = options.maxIterations ?? 1_000_000;
  let iterations = 0;
  const modules: Record<string, unknown> = {
    "@nmmty/adapter-react": adapterReactModule(),
    "@nmmty/lazycanvas": lc,
    "@nmmty/lazycanvas/effects": effects,
    react: reactModule(),
  };
  const runtime = {
    h(type: unknown, props: Record<string, unknown> | null, ...children: unknown[]): Element {
      return { [ELEMENT]: true, type, props: props ?? {}, children };
    },
    F: FRAGMENT,
    g() {
      if (++iterations > max)
        throw new Error(`A loop ran more than ${max.toLocaleString("en")} times: stopped.`);
    },
  };
  const require = (name: string) => {
    if (name in modules) return modules[name];
    throw new Error(`Cannot import "${name}" in the playground.`);
  };

  let root: unknown;
  try {
    const exports: Record<string, unknown> = {};
    const module = { exports };
    const fn = new Function("require", "exports", "module", "__lc", code);
    fn(require, exports, module, runtime);
    const component = (module.exports as Record<string, unknown>).default;
    if (typeof component !== "function") throw new Error("The default export is not a function.");
    root = component({});
  } catch (error) {
    diagnostics.push(runtimeDiagnostic(error, model));
    return { ok: false, diagnostics };
  }

  if (!isElement(root) || !(root.type as { [SCENE]?: boolean })?.[SCENE]) {
    diagnostics.push({
      message: "The default export must return <Scene>.",
      start: 0,
      end: 0,
      severity: "error",
    });
    return { ok: false, diagnostics };
  }

  const width = Number(root.props.width);
  const height = Number(root.props.height);
  if (!(width > 0) || !(height > 0)) {
    const scene = model.scene!;
    diagnostics.push({
      message: "<Scene> needs a positive width and height.",
      start: scene.start as number,
      end: scene.openingElement.end as number,
      severity: "error",
    });
    return { ok: false, diagnostics };
  }

  const sources = new Map<Layer, LayerSource>();
  const byElement = new Map<number, Layer[]>();
  const layers: Layer[] = [];
  const patterns: PatternSceneRun[] = [];
  let roots: Layer[];
  try {
    roots = build(
      childrenOf(root),
      (layer, loc) => {
        layers.push(layer);
        if (loc === undefined) return;
        const list = byElement.get(loc) ?? [];
        list.push(layer);
        byElement.set(loc, list);
      },
      patterns,
    );
  } catch (error) {
    diagnostics.push(runtimeDiagnostic(error, model));
    return { ok: false, diagnostics };
  }
  for (const [element, list] of byElement) {
    list.forEach((layer, instance) =>
      sources.set(layer, { element, instance, count: list.length }),
    );
  }
  // Parents before children, as the tree is walked when drawing.
  const ordered: Layer[] = [];
  const visit = (layer: Layer) => {
    ordered.push(layer);
    if (layer instanceof lc.Group) for (const child of layer.layers) visit(child as Layer);
    else for (const child of (layer as { children?: Layer[] }).children ?? []) visit(child);
  };
  for (const r of roots) visit(r);
  for (const p of patterns) for (const r of p.roots) visit(r);

  return {
    ok: true,
    diagnostics,
    result: {
      scene: model.scene!.start as number,
      width,
      height,
      roots,
      layers: ordered.length === layers.length ? ordered : layers,
      sourceOf: (layer) => sources.get(layer),
      layersOf: (element) => byElement.get(element) ?? [],
      patterns,
    },
  };
}

function childrenOf(element: Element): unknown[] {
  const fromProps = element.props.children;
  return [fromProps, ...element.children];
}

/**
 * Turns elements into layers exactly as `createElementTree` in `@nmmty/adapter-react` does:
 * fragments and arrays are flattened, `<group>` goes through the core JSX runtime, layer
 * components become `new Layer(props, {})`, and anything else is skipped.
 */
/**
 * The props with every pattern whose scene is written in JSX replaced by one whose layers are
 * real layers, as `withPatternLayers` of `@nmmty/adapter-react` does.
 */
function withPatternLayers<T>(value: T, convert: (layers: unknown[]) => Layer[], depth = 4): T {
  if (value instanceof lc.Pattern) {
    const src = value.src;
    if (!lc.isPatternScene(src)) return value;
    const list = (Array.isArray(src.layers) ? src.layers : [src.layers]).flat(
      Number.POSITIVE_INFINITY,
    );
    if (!list.some(isElement)) return value;
    return new lc.Pattern({
      props: {
        type: value.type,
        src: { width: src.width, height: src.height, layers: convert(list) },
      },
    }) as T;
  }
  if (depth <= 0 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const next = withPatternLayers(item, convert, depth - 1);
      if (next !== item) changed = true;
      return next;
    });
    return (changed ? out : value) as T;
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  let out: Record<string, unknown> | null = null;
  for (const [key, item] of Object.entries(value)) {
    const next = withPatternLayers(item, convert, depth - 1);
    if (next !== item) {
      out ??= { ...(value as Record<string, unknown>) };
      out[key] = next;
    }
  }
  return (out ?? value) as T;
}

function build(
  nodes: unknown[],
  seen: (layer: Layer, loc: number | undefined) => void,
  patterns: PatternSceneRun[],
): Layer[] {
  const out: Layer[] = [];
  for (const node of (nodes as unknown[]).flat(Number.POSITIVE_INFINITY)) {
    if (!isElement(node)) continue;
    const { type } = node;
    if (type === FRAGMENT) {
      out.push(...build(childrenOf(node), seen, patterns));
      continue;
    }
    const {
      children: _c,
      ref: _r,
      key: _k,
      [LOC_PROP]: loc,
      ...props
    } = node.props as Record<string, unknown>;
    const at = typeof loc === "number" ? loc : undefined;
    if (type === "group") {
      const instance = lc.createElement("group", props) as Layer;
      seen(instance, at);
      const kids = build(childrenOf(node), seen, patterns);
      if (kids.length > 0) (instance as lc.Group).add(...(kids as lc.AnyLayer[]));
      out.push(instance);
      continue;
    }
    const cls = (type as { [LAYER_CLASS]?: new (p: unknown, m: unknown) => Layer } | null)?.[
      LAYER_CLASS
    ];
    if (!cls) continue;
    const scenes: Array<Omit<PatternSceneRun, "owner">> = [];
    const layerProps = withPatternLayers(props, (list) => {
      const made = build(list, seen, patterns);
      return made;
    });
    // The scenes found are those whose layers were just made: read them back from the new patterns.
    collectScenes(layerProps, props, scenes);
    const instance = new cls(layerProps, {});
    for (const scene of scenes) patterns.push({ ...scene, owner: instance });
    seen(instance, at);
    const kids = build(childrenOf(node), seen, patterns);
    if (kids.length > 0 && typeof (instance as { add?: unknown }).add === "function") {
      (instance as unknown as { add(...l: Layer[]): void }).add(...kids);
    }
    out.push(instance);
  }
  return out;
}

/** The pattern scenes in `after` that `withPatternLayers` made from `before`. */
function collectScenes(
  after: unknown,
  before: unknown,
  out: Array<Omit<PatternSceneRun, "owner">>,
  depth = 4,
  path: string[] = [],
): void {
  if (after === before) return;
  if (after instanceof lc.Pattern && lc.isPatternScene(after.src)) {
    const { width, height, layers } = after.src;
    out.push({
      width,
      height,
      path,
      roots: (Array.isArray(layers) ? layers : [layers]) as Layer[],
    });
    return;
  }
  if (depth <= 0 || !after || typeof after !== "object" || !before || typeof before !== "object")
    return;
  for (const key of Object.keys(after)) {
    collectScenes(
      (after as Record<string, unknown>)[key],
      (before as Record<string, unknown>)[key],
      out,
      depth - 1,
      [...path, key],
    );
  }
}

/** An error thrown while running, pointed at the line it came from when the stack says so. */
function runtimeDiagnostic(error: unknown, model: SourceModel): Diagnostic {
  const err = error as Error;
  const message = err?.message ?? String(error);
  // `new Function` adds two lines before the code: `function anonymous(…) {` and a blank one.
  const match = /<anonymous>:(\d+):(\d+)/.exec(err?.stack ?? "");
  if (match) {
    const line = Number(match[1]) - 2;
    const offset = lineOffset(model.source, line);
    if (offset !== null) {
      const end = model.source.indexOf("\n", offset);
      return {
        message,
        start: offset,
        end: end === -1 ? model.source.length : end,
        severity: "error",
      };
    }
  }
  return { message, start: 0, end: 0, severity: "error" };
}

function lineOffset(source: string, line: number): number | null {
  if (line < 1) return null;
  let offset = 0;
  for (let i = 1; i < line; i++) {
    offset = source.indexOf("\n", offset);
    if (offset === -1) return null;
    offset++;
  }
  return offset;
}
