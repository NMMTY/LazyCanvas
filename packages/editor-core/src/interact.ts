import type * as t from "@babel/types";
import * as lc from "@nmmty/lazycanvas";
import type { PropChange, SourceModel } from "./model";
import type { RunResult } from "./runtime";

type Layer = lc.AnyLayer | lc.Group;

/** The parent layer of a layer, or `null` for a layer the scene holds directly. */
export function parentOf(layer: Layer): Layer | null {
  return ((layer as { parent?: Layer | null }).parent as Layer | null) ?? null;
}

/** The layers inside a layer, in the order they are laid out and drawn. */
export function childrenOf(layer: Layer): Layer[] {
  if (layer instanceof lc.Group) return layer.layers as Layer[];
  return ((layer as { children?: Layer[] }).children ?? []) as Layer[];
}

/** The props of a layer as the code wrote them (not what the layout pass computed). */
function authored(layer: Layer, key: string): any {
  const json = layer.toJSON() as unknown as { props?: Record<string, unknown> };
  return json.props?.[key];
}

/** A slot among the JSX children of a parent element: an element, a `.map()` or another expression. */
export interface Slot {
  start: number;
  end: number;
}

/** A coordinate written in the code, in pixels, that moves with the layer. */
export interface PointRef {
  path: string[];
  value: number;
  axis: "x" | "y";
}

const CURVES: ReadonlySet<string> = new Set([
  lc.LayerType.Line,
  lc.LayerType.BezierCurve,
  lc.LayerType.QuadraticCurve,
]);

/** The end and control points of a line or curve, which move with its start. */
function curvePoints(layer: Layer, model: SourceModel, element: number): PointRef[] | string {
  if (!CURVES.has(layer.type)) return [];
  const out: PointRef[] = [];
  for (const [key, axis] of [
    ["endX", "x"],
    ["endY", "y"],
  ] as const) {
    const value = numberAt(model, element, ["position", key], null);
    if (typeof value === "string") return value;
    out.push({ path: ["position", key], value, axis });
  }
  const items = model.items(element, ["controlPoints"]);
  if (items.kind === "expression") return `controlPoints is computed in the code (${items.code}).`;
  if (items.kind === "items") {
    if (items.single) return "controlPoints is not a list.";
    for (const item of items.items) {
      for (const axis of ["x", "y"] as const) {
        const value = numberAt(model, element, [...item.path, axis], null);
        if (typeof value === "string") return value;
        out.push({ path: [...item.path, axis], value, axis });
      }
    }
  }
  return out;
}

export type MoveMode =
  /**
   * Placed by hand with `position`: dragging changes `position.x/y`, and the other points of a
   * line or curve (`also`) with it.
   */
  | { kind: "position"; element: number; x: number; y: number; also: PointRef[] }
  /** `layout.position: "absolute"`: dragging changes `layout.left/top`. */
  | { kind: "absolute"; element: number; left: number; top: number }
  /** In the flex flow: dragging changes its place among its siblings. */
  | { kind: "flow"; element: number; parent: number; direction: "row" | "column"; reverse: boolean }
  /** Cannot be moved on the canvas; `reason` says why. */
  | { kind: "locked"; reason: string };

function numberAt(
  model: SourceModel,
  element: number,
  path: string[],
  fallback: number | null,
): number | string {
  const state = model.describe(element, path);
  if (state.kind === "absent") return fallback ?? `${path.join(".")} is not set.`;
  if (state.kind === "literal" && typeof state.value === "number") return state.value;
  if (state.kind === "literal")
    return `${path.join(".")} is ${JSON.stringify(state.value)}, not a number in pixels.`;
  return `${path.join(".")} is computed in the code (${state.code}).`;
}

/** Whether the layout pass places a layer (the same rule as `LayoutManager.layoutChildren`). */
export function inFlow(layer: Layer): boolean {
  if (layer instanceof lc.Group) return true;
  const position = authored(layer, "position") as { x?: unknown; y?: unknown } | undefined;
  const hasPosition = !!position && (position.x !== undefined || position.y !== undefined);
  const layout = (layer.props as { layout?: object }).layout;
  const hasLayout = layout !== undefined && Object.keys(layout).length > 0;
  return !(hasPosition && !hasLayout);
}

/** How the layer is moved by dragging it on the canvas. */
export function moveMode(layer: Layer, run: RunResult, model: SourceModel): MoveMode {
  const source = run.sourceOf(layer);
  if (!source) return { kind: "locked", reason: "This layer is not written in the code." };
  const element = source.element;
  const layout = (layer.props as { layout?: Record<string, unknown> }).layout ?? {};
  const parent = parentOf(layer);
  // The layout pass sizes and places every layer the scene holds directly to the whole canvas.
  if (!parent)
    return { kind: "locked", reason: "A layer the scene holds directly fills the scene." };

  if (!inFlow(layer)) {
    const x = numberAt(model, element, ["position", "x"], 0);
    const y = numberAt(model, element, ["position", "y"], 0);
    if (typeof x === "string") return { kind: "locked", reason: x };
    if (typeof y === "string") return { kind: "locked", reason: y };
    const also = curvePoints(layer, model, element);
    if (typeof also === "string") return { kind: "locked", reason: also };
    return { kind: "position", element, x, y, also };
  }
  if (layout.position === "absolute") {
    if (layout.right !== undefined && layout.left === undefined) {
      return {
        kind: "locked",
        reason: "Placed from the right (layout.right): change it in the inspector.",
      };
    }
    if (layout.bottom !== undefined && layout.top === undefined) {
      return {
        kind: "locked",
        reason: "Placed from the bottom (layout.bottom): change it in the inspector.",
      };
    }
    const left = numberAt(model, element, ["layout", "left"], 0);
    const top = numberAt(model, element, ["layout", "top"], 0);
    if (typeof left === "string") return { kind: "locked", reason: left };
    if (typeof top === "string") return { kind: "locked", reason: top };
    return { kind: "absolute", element, left, top };
  }
  const parentSource = run.sourceOf(parent);
  if (!parentSource) return { kind: "locked", reason: "Its parent is not written in the code." };
  if (source.count > 1) {
    return { kind: "locked", reason: "Made by .map(): reorder the items in the code." };
  }
  const direction = String(
    (parent.props as { layout?: { flexDirection?: string } }).layout?.flexDirection ?? "column",
  );
  return {
    kind: "flow",
    element,
    parent: parentSource.element,
    direction: direction.startsWith("row") ? "row" : "column",
    reverse: direction.endsWith("reverse"),
  };
}

/** The prop changes that move a layer by `(dx, dy)` canvas pixels. */
export function planMove(mode: MoveMode, dx: number, dy: number): PropChange[] {
  switch (mode.kind) {
    case "position":
      return [
        { element: mode.element, path: ["position", "x"], value: Math.round(mode.x + dx) },
        { element: mode.element, path: ["position", "y"], value: Math.round(mode.y + dy) },
        ...mode.also.map((point) => ({
          element: mode.element,
          path: point.path,
          value: Math.round(point.value + (point.axis === "x" ? dx : dy)),
        })),
      ];
    case "absolute":
      return [
        { element: mode.element, path: ["layout", "left"], value: Math.round(mode.left + dx) },
        { element: mode.element, path: ["layout", "top"], value: Math.round(mode.top + dy) },
      ];
    default:
      return [];
  }
}

/** The JSX child of the element at `parent` that holds the element at `element`. */
export function slotOf(model: SourceModel, parent: number, element: number): Slot | null {
  const el = model.element(parent);
  if (!el) return null;
  for (const child of el.children) {
    const c = child as t.Node;
    if (c.type === "JSXText") continue;
    if ((c.start as number) <= element && element < (c.end as number)) {
      return { start: c.start as number, end: c.end as number };
    }
  }
  return null;
}

/**
 * Where a layer in the flex flow lands when it is dropped at `point`: the slot of the sibling it
 * goes before (`before`, `null` for the end) and the index among the siblings, for drawing the
 * insertion mark.
 */
export function planReorder(
  layer: Layer,
  mode: Extract<MoveMode, { kind: "flow" }>,
  point: { x: number; y: number },
  run: RunResult,
  model: SourceModel,
): { before: number | null; index: number; unchanged: boolean } {
  const parent = parentOf(layer)!;
  // Only the layers the flow places take part in its order.
  const siblings = childrenOf(parent).filter(
    (s) =>
      s.isDrawn() &&
      inFlow(s) &&
      (s.props as { layout?: { position?: string } }).layout?.position !== "absolute",
  );
  const axis = mode.direction === "row" ? "x" : "y";
  let index = siblings.length;
  for (let i = 0; i < siblings.length; i++) {
    const box = siblings[i].worldBounds();
    const centre = axis === "x" ? box.x + box.width / 2 : box.y + box.height / 2;
    const p = axis === "x" ? point.x : point.y;
    if (mode.reverse ? p > centre : p < centre) {
      index = i;
      break;
    }
  }
  const own = siblings.indexOf(layer);
  const unchanged = index === own || index === own + 1;
  const target = siblings[index];
  if (!target) return { before: null, index, unchanged };
  const targetSource = run.sourceOf(target);
  const slot = targetSource ? slotOf(model, mode.parent, targetSource.element) : null;
  return { before: slot ? slot.start : null, index, unchanged };
}

/** Which handle of the selection box is dragged. */
export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Where the width and height of a layer are written, and how it is placed. */
export interface ResizeTarget {
  element: number;
  width: { path: string[]; value: number } | null;
  height: { path: string[]; value: number } | null;
  move: MoveMode;
  /** Where `position` sits in the box, as a fraction of its size (from the centring). */
  anchor: { x: number; y: number };
  /** The box as it was drawn, in its own coordinates. */
  box: { x: number; y: number; width: number; height: number };
  reason?: string;
}

function sizePathOf(
  layer: Layer,
  element: number,
  model: SourceModel,
  flow: boolean,
  key: "width" | "height",
): string[] {
  const layoutState = model.describe(element, ["layout", key]);
  const sizeState = model.describe(element, ["size", key]);
  const isContainer = layer instanceof lc.Group;
  // The layout engine reads `layout.width`, then `size.width`: write where it reads from.
  const useLayout =
    flow && (layoutState.kind !== "absent" || sizeState.kind === "absent" || isContainer);
  return useLayout ? ["layout", key] : ["size", key];
}

/**
 * The prop that sets the width or height of a layer: `layout.width` or `size.width`, as the
 * layout engine reads them. `null` for text, lines, paths and the layers the scene holds directly.
 */
export function sizePath(
  layer: Layer,
  run: RunResult,
  model: SourceModel,
  key: "width" | "height",
): string[] | null {
  const source = run.sourceOf(layer);
  if (!source || !parentOf(layer)) return null;
  if (
    layer.type === lc.LayerType.Text ||
    CURVES.has(layer.type) ||
    layer.type === lc.LayerType.Path
  )
    return null;
  return sizePathOf(layer, source.element, model, inFlow(layer), key);
}

/** Where resizing a layer writes its width and height. */
export function resizeTarget(
  layer: Layer,
  run: RunResult,
  model: SourceModel,
): ResizeTarget | { reason: string } {
  const source = run.sourceOf(layer);
  if (!source) return { reason: "This layer is not written in the code." };
  if (layer.type === lc.LayerType.Text)
    return { reason: "Text is sized by its font: change the font size." };
  if (CURVES.has(layer.type)) return { reason: "A line is shaped by its points." };
  if (layer.type === lc.LayerType.Path) return { reason: "A path is shaped by its commands." };
  const element = source.element;
  const move = moveMode(layer, run, model);
  const flow = inFlow(layer);
  const box = layer.bounds();

  const dimension = (key: "width" | "height"): { path: string[]; value: number } | string => {
    const path = sizePathOf(layer, element, model, flow, key);
    const state = model.describe(element, path);
    if (state.kind === "expression")
      return `${path.join(".")} is computed in the code (${state.code}).`;
    if (state.kind === "literal" && typeof state.value !== "number") {
      return `${path.join(".")} is ${JSON.stringify(state.value)}, not a number in pixels.`;
    }
    return {
      path,
      value:
        state.kind === "literal"
          ? (state.value as number)
          : key === "width"
            ? box.width
            : box.height,
    };
  };
  const width = dimension("width");
  const height = dimension("height");
  const position = authored(layer, "position") as { x?: number; y?: number } | undefined;
  const drawn = layer.props as { position?: { x?: number; y?: number } };
  const px = typeof position?.x === "number" ? position.x : (drawn.position?.x ?? box.x);
  const py = typeof position?.y === "number" ? position.y : (drawn.position?.y ?? box.y);
  const anchor = {
    x: box.width ? (px - box.x) / box.width : 0,
    y: box.height ? (py - box.y) / box.height : 0,
  };
  if (typeof width === "string" && typeof height === "string") return { reason: width };
  return {
    element,
    width: typeof width === "string" ? null : width,
    height: typeof height === "string" ? null : height,
    move,
    anchor,
    box: { x: box.x, y: box.y, width: box.width, height: box.height },
    reason: typeof width === "string" ? width : typeof height === "string" ? height : undefined,
  };
}

/**
 * The prop changes for dragging `handle` by `(dx, dy)` canvas pixels: the new size, and for a
 * layer placed by hand or absolutely, the position that keeps the opposite edge where it was.
 */
export function planResize(
  target: ResizeTarget,
  handle: Handle,
  dx: number,
  dy: number,
  minSize = 1,
): PropChange[] {
  const changes: PropChange[] = [];
  const left = handle.includes("w");
  const right = handle.includes("e");
  const top = handle.includes("n");
  const bottom = handle.includes("s");
  const { box } = target;
  let x0 = box.x;
  let x1 = box.x + box.width;
  let y0 = box.y;
  let y1 = box.y + box.height;
  if (left) x0 = Math.min(x0 + dx, x1 - minSize);
  if (right) x1 = Math.max(x1 + dx, x0 + minSize);
  if (top) y0 = Math.min(y0 + dy, y1 - minSize);
  if (bottom) y1 = Math.max(y1 + dy, y0 + minSize);
  const width = Math.round(x1 - x0);
  const height = Math.round(y1 - y0);
  if ((left || right) && target.width) {
    changes.push({ element: target.element, path: target.width.path, value: width });
  }
  if ((top || bottom) && target.height) {
    changes.push({ element: target.element, path: target.height.path, value: height });
  }
  const move = target.move;
  // Where the edges moved, the layer's own position follows so the other edges stay put.
  // `position` sits at `anchor` of the box: x = box.x + anchor.x * width.
  const shiftX =
    (left || right) && target.width ? x0 - box.x + target.anchor.x * (width - box.width) : 0;
  const shiftY =
    (top || bottom) && target.height ? y0 - box.y + target.anchor.y * (height - box.height) : 0;
  if (move.kind === "position") {
    if (shiftX)
      changes.push({
        element: target.element,
        path: ["position", "x"],
        value: Math.round(move.x + shiftX),
      });
    if (shiftY)
      changes.push({
        element: target.element,
        path: ["position", "y"],
        value: Math.round(move.y + shiftY),
      });
  } else if (move.kind === "absolute") {
    // `left/top` place the top left corner of the box.
    if (left && target.width)
      changes.push({
        element: target.element,
        path: ["layout", "left"],
        value: Math.round(move.left + (x0 - box.x)),
      });
    if (top && target.height)
      changes.push({
        element: target.element,
        path: ["layout", "top"],
        value: Math.round(move.top + (y0 - box.y)),
      });
  }
  return changes;
}
