import { toJSONDocument } from "./codegen";
import { type PropChange, REMOVE, applyChanges } from "./model";
import type { RunResult } from "./runtime";
import { toCodeValue } from "./values";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export type JSONEditOutcome =
  | { ok: true; source: string; changes: number }
  | { ok: false; reason: string };

/** Fields of a serialized layer that are written as props in JSX. */
const LAYER_FIELDS = ["id", "zIndex", "visible"] as const;

/**
 * Applies an edited JSON document to the code: every value that differs from what the code
 * produced becomes a patch of the prop that holds it. The JSON must keep the same layers in the
 * same order; adding, removing or reordering layers is done in the TSX.
 */
export function applyJSONEdit(source: string, result: RunResult, text: string): JSONEditOutcome {
  let next: { options?: { width?: unknown; height?: unknown }; layers?: unknown };
  try {
    next = JSON.parse(text);
  } catch (error) {
    return { ok: false, reason: `Invalid JSON: ${(error as Error).message}` };
  }
  const current = JSON.parse(JSON.stringify(toJSONDocument(result))) as {
    options: { width: number; height: number };
    layers: Json[];
  };
  const changes: PropChange[] = [];

  const sceneStart = result.scene;
  for (const key of ["width", "height"] as const) {
    const value = next.options?.[key];
    if (value !== current.options[key]) {
      if (typeof value !== "number" || !(value > 0)) {
        return { ok: false, reason: `options.${key} must be a positive number.` };
      }
      changes.push({ element: sceneStart, path: [key], value });
    }
  }

  if (!Array.isArray(next.layers)) return { ok: false, reason: "`layers` must be an array." };
  const problem = diffLayers(
    current.layers,
    next.layers as Json[],
    result.roots,
    result,
    changes,
    "layers",
  );
  if (problem) return { ok: false, reason: problem };

  if (changes.length === 0) return { ok: true, source, changes: 0 };
  const applied = applyChanges(source, changes);
  if (applied.ok === false) return { ok: false, reason: applied.reason };
  return { ok: true, source: applied.source, changes: changes.length };
}

function diffLayers(
  before: Json[],
  after: Json[],
  layers: readonly unknown[],
  result: RunResult,
  changes: PropChange[],
  where: string,
): string | null {
  if (before.length !== after.length) {
    return `${where}: the number of layers changed. Add or remove layers in the TSX.`;
  }
  for (let i = 0; i < before.length; i++) {
    const a = before[i] as Record<string, Json>;
    const b = after[i] as Record<string, Json>;
    const here = `${where}[${i}]`;
    if (!b || typeof b !== "object" || Array.isArray(b)) return `${here} must be an object.`;
    if (a.type !== b.type) return `${here}: the type of a layer cannot change in JSON.`;
    const layer = layers[i] as { layers?: unknown[]; children?: unknown[] };
    const source = result.sourceOf(layer as never);
    const collect = (path: string[], value: Json | undefined) => {
      if (!source) return;
      changes.push({
        element: source.element,
        path,
        value: value === undefined ? REMOVE : toCodeValue(value),
      });
    };

    for (const field of LAYER_FIELDS) {
      if (!deepEqual(a[field], b[field])) {
        if (!source) return `${here}: this layer is not written in the code.`;
        collect([field], b[field]);
      }
    }
    const pa = (a.props ?? {}) as Record<string, Json>;
    const pb = (b.props ?? {}) as Record<string, Json>;
    const diffs: Array<[string[], Json | undefined]> = [];
    diffObject(pa, pb, [], diffs);
    if (diffs.length > 0 && !source) return `${here}: this layer is not written in the code.`;
    for (const [path, value] of diffs) collect(path, value);

    const kidsA = (a.layers ?? []) as Json[];
    const kidsB = (b.layers ?? []) as Json[];
    const kids = (layer.layers ?? layer.children ?? []) as unknown[];
    const nested = diffLayers(kidsA, kidsB, kids, result, changes, `${here}.layers`);
    if (nested) return nested;
  }
  return null;
}

/** The paths where two props objects differ, with the new value (`undefined`: removed). */
function diffObject(
  a: Record<string, Json>,
  b: Record<string, Json>,
  path: string[],
  out: Array<[string[], Json | undefined]>,
): void {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = a[key];
    const vb = b[key];
    if (deepEqual(va, vb)) continue;
    const isObj = (v: unknown) => v !== null && typeof v === "object" && !Array.isArray(v);
    // Gradients and patterns are replaced whole: they are constructed values, not plain objects.
    const isFill = (v: unknown) =>
      isObj(v) && typeof (v as { fillType?: unknown }).fillType === "string";
    if (isObj(va) && isObj(vb) && !isFill(va) && !isFill(vb)) {
      diffObject(va as Record<string, Json>, vb as Record<string, Json>, [...path, key], out);
    } else {
      out.push([[...path, key], vb]);
    }
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) =>
    deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}
