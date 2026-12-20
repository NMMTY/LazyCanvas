import * as lc from "@nmmty/lazycanvas";
import type { PropChange, SourceModel } from "./model";
import type { RunResult } from "./runtime";
import { cleanNumber } from "./values";

type Layer = lc.AnyLayer | lc.Group;

// ---------------------------------------------------------------------------------------------
// SVG path data
// ---------------------------------------------------------------------------------------------

/** A number of a path, with where it is written. */
interface NumberToken {
  value: number;
  start: number;
  end: number;
}

/** One segment of a path: a command and its numbers (`L 10 20 30 40` is two segments). */
interface Segment {
  command: string;
  args: NumberToken[];
}

const ARGS: Record<string, number> = { m: 2, l: 2, t: 2, h: 1, v: 1, c: 6, s: 4, q: 4, a: 7, z: 0 };
const TOKEN = /([MmLlHhVvCcSsQqTtAaZz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)|([\s,]+)|(.)/g;

/** The segments of SVG path data, or `null` when it is not path data the editor can read. */
export function parsePath(d: string): Segment[] | null {
  const segments: Segment[] = [];
  let command: string | null = null;
  let pending: NumberToken[] = [];
  /** Whether the current command has made a segment yet (`L` alone is not path data). */
  let used = true;
  for (const m of d.matchAll(TOKEN)) {
    if (m[4] !== undefined) return null;
    if (m[3] !== undefined) continue;
    if (m[1] !== undefined) {
      if (pending.length > 0 || !used) return null;
      command = m[1];
      if (ARGS[command.toLowerCase()] === 0) {
        segments.push({ command, args: [] });
        used = true;
      } else {
        used = false;
      }
      continue;
    }
    if (!command || ARGS[command.toLowerCase()] === 0) return null;
    pending.push({ value: Number(m[2]), start: m.index!, end: m.index! + m[2].length });
    if (pending.length === ARGS[command.toLowerCase()]) {
      segments.push({ command, args: pending });
      pending = [];
      used = true;
      // Pairs after a moveto are linetos.
      if (command === "M") command = "L";
      else if (command === "m") command = "l";
    }
  }
  if (pending.length > 0 || !used) return null;
  if (segments.length === 0 || segments[0].command.toLowerCase() !== "m") return null;
  return segments;
}

/** A point of a path a handle can move. */
export interface PathPoint {
  x: number;
  y: number;
  segment: number;
  /** The argument that holds x, and the one that holds y (`-1` for none, as for `H`/`V`). */
  xArg: number;
  yArg: number;
  /** The end of a segment (else a control point). */
  end: boolean;
  /** The point it is drawn from (for a control point: the end it belongs to). */
  anchor?: { x: number; y: number };
}

/** The points of path data, in the coordinates of the path. */
export function pathPoints(d: string): PathPoint[] | null {
  const segments = parsePath(d);
  if (!segments) return null;
  const points: PathPoint[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  segments.forEach((seg, i) => {
    const rel = seg.command === seg.command.toLowerCase();
    const k = seg.command.toLowerCase();
    const a = seg.args.map((t) => t.value);
    const bx = rel ? cx : 0;
    const by = rel ? cy : 0;
    const add = (xArg: number, yArg: number, end: boolean, anchor?: { x: number; y: number }) => {
      const x = xArg >= 0 ? bx + a[xArg] : cx;
      const y = yArg >= 0 ? by + a[yArg] : cy;
      points.push({ x, y, segment: i, xArg, yArg, end, anchor });
      return { x, y };
    };
    const start = { x: cx, y: cy };
    let endAt = { x: cx, y: cy };
    switch (k) {
      case "m":
        endAt = add(0, 1, true);
        sx = endAt.x;
        sy = endAt.y;
        break;
      case "l":
      case "t":
        endAt = add(0, 1, true);
        break;
      case "h":
        endAt = add(0, -1, true);
        break;
      case "v":
        endAt = add(-1, 0, true);
        break;
      case "c": {
        const end = { x: bx + a[4], y: by + a[5] };
        add(0, 1, false, start);
        add(2, 3, false, end);
        endAt = add(4, 5, true);
        break;
      }
      case "s":
      case "q": {
        const end = { x: bx + a[2], y: by + a[3] };
        add(0, 1, false, k === "q" ? start : end);
        endAt = add(2, 3, true);
        break;
      }
      case "a":
        endAt = add(5, 6, true);
        break;
      case "z":
        endAt = { x: sx, y: sy };
        break;
    }
    cx = endAt.x;
    cy = endAt.y;
  });
  return points;
}

/** Path data with one of its points moved by `(dx, dy)`; the other points stay where they are. */
export function movePathPoint(d: string, point: PathPoint, dx: number, dy: number): string {
  const segments = parsePath(d);
  if (!segments) return d;
  const changes = new Map<NumberToken, number>();
  const shift = (token: NumberToken | undefined, by: number) => {
    if (token && by !== 0) changes.set(token, (changes.get(token) ?? token.value) + by);
  };
  const seg = segments[point.segment];
  if (point.xArg >= 0) shift(seg.args[point.xArg], dx);
  if (point.yArg >= 0) shift(seg.args[point.yArg], dy);
  // The segment after an end is drawn from it: when it is relative, its numbers are moved back.
  const next = segments[point.segment + 1];
  if (point.end && next && next.command === next.command.toLowerCase()) {
    const k = next.command;
    if (k === "h") shift(next.args[0], -dx);
    else if (k === "v") shift(next.args[0], -dy);
    else if (k === "a") {
      shift(next.args[5], -dx);
      shift(next.args[6], -dy);
    } else {
      for (let i = 0; i + 1 < next.args.length; i += 2) {
        shift(next.args[i], -dx);
        shift(next.args[i + 1], -dy);
      }
    }
  }
  let out = d;
  const ordered = [...changes].sort((p, q) => q[0].start - p[0].start);
  for (const [token, value] of ordered) {
    out =
      out.slice(0, token.start) +
      String(cleanNumber(Math.round(value * 100) / 100)) +
      out.slice(token.end);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Handles
// ---------------------------------------------------------------------------------------------

/** A point of a layer that can be dragged on the canvas. */
export type PointHandle =
  | {
      kind: "coords";
      id: string;
      x: number;
      y: number;
      element: number;
      xPath: string[];
      yPath: string[];
      control: boolean;
      anchor?: { x: number; y: number };
    }
  | {
      kind: "path";
      id: string;
      x: number;
      y: number;
      element: number;
      d: string;
      point: PathPoint;
      control: boolean;
      anchor?: { x: number; y: number };
    }
  | {
      kind: "radius";
      id: string;
      x: number;
      y: number;
      element: number;
      path: string[];
      centre: { x: number; y: number };
      control: false;
    };

const CURVES: ReadonlySet<string> = new Set([
  lc.LayerType.Line,
  lc.LayerType.BezierCurve,
  lc.LayerType.QuadraticCurve,
]);

function literalNumber(model: SourceModel, element: number, path: string[]): number | null {
  const state = model.describe(element, path);
  return state.kind === "literal" && typeof state.value === "number" ? state.value : null;
}

/**
 * The points of a line, curve, polygon or path that can be dragged, each written where the code
 * holds it as a number (a point whose value is computed has no handle).
 */
export function pointHandles(layer: Layer, run: RunResult, model: SourceModel): PointHandle[] {
  const source = run.sourceOf(layer);
  if (!source || source.count > 1) return [];
  const element = source.element;
  const handles: PointHandle[] = [];

  if (CURVES.has(layer.type)) {
    const coords = (
      id: string,
      xPath: string[],
      yPath: string[],
      control: boolean,
      anchor?: { x: number; y: number },
    ) => {
      const x = literalNumber(model, element, xPath);
      const y = literalNumber(model, element, yPath);
      if (x === null || y === null) return null;
      handles.push({ kind: "coords", id, x, y, element, xPath, yPath, control, anchor });
      return { x, y };
    };
    const start = coords("start", ["position", "x"], ["position", "y"], false);
    const end = coords("end", ["position", "endX"], ["position", "endY"], false);
    const items = model.items(element, ["controlPoints"]);
    if (items.kind === "items" && !items.single) {
      items.items.forEach((item, i) => {
        // The first control point pulls from the start; the last (of a cubic) towards the end.
        const anchor = i === 0 ? start : end;
        coords(`control-${i}`, [...item.path, "x"], [...item.path, "y"], true, anchor ?? undefined);
      });
    }
    return handles;
  }

  if (layer.type === lc.LayerType.Polygon) {
    const radius = literalNumber(model, element, ["size", "radius"]);
    if (radius === null || !layer.isDrawn()) return [];
    const box = layer.worldBounds();
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    handles.push({
      kind: "radius",
      id: "radius",
      x: centre.x + radius,
      y: centre.y,
      element,
      path: ["size", "radius"],
      centre,
      control: false,
    });
    return handles;
  }

  if (layer.type === lc.LayerType.Path) {
    const state = model.describe(element, ["path2D"]);
    if (state.kind !== "literal" || typeof state.value !== "string") return [];
    const d = state.value;
    const points = pathPoints(d);
    if (!points) return [];
    points.forEach((point, i) => {
      handles.push({
        kind: "path",
        id: `p${i}`,
        x: point.x,
        y: point.y,
        element,
        d,
        point,
        control: !point.end,
        anchor: point.anchor,
      });
    });
  }
  return handles;
}

/** The prop changes that drag a handle by `(dx, dy)` canvas pixels. */
export function planPoint(handle: PointHandle, dx: number, dy: number): PropChange[] {
  switch (handle.kind) {
    case "coords":
      return [
        { element: handle.element, path: handle.xPath, value: Math.round(handle.x + dx) },
        { element: handle.element, path: handle.yPath, value: Math.round(handle.y + dy) },
      ];
    case "radius": {
      const r = Math.hypot(handle.x + dx - handle.centre.x, handle.y + dy - handle.centre.y);
      return [{ element: handle.element, path: handle.path, value: Math.max(1, Math.round(r)) }];
    }
    case "path":
      return [
        {
          element: handle.element,
          path: ["path2D"],
          value: movePathPoint(handle.d, handle.point, Math.round(dx), Math.round(dy)),
        },
      ];
  }
}
