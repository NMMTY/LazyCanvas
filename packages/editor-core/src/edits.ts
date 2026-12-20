/** A change of the source text: replaces `[start, end)` with `text`. Offsets are UTF-16 code units. */
export interface TextEdit {
  start: number;
  end: number;
  text: string;
}

/** A problem found in the source, with the range it covers. */
export interface Diagnostic {
  message: string;
  start: number;
  end: number;
  severity: "error" | "warning";
}

/** What an edit operation produced: the text edits to apply, or why it cannot be done. */
export type EditResult =
  | { ok: true; edits: TextEdit[] }
  | { ok: false; reason: string; start?: number; end?: number };

/** Sorts edits from the end of the text to its start, so applying them in order keeps offsets valid. */
function descending(edits: readonly TextEdit[]): TextEdit[] {
  return [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
}

/**
 * Applies edits that were all computed against `source`. They may not overlap; an insertion may
 * touch the end of a replaced range.
 */
export function applyEdits(source: string, edits: readonly TextEdit[]): string {
  let out = source;
  let limit = Number.POSITIVE_INFINITY;
  for (const edit of descending(edits)) {
    if (edit.end > limit) throw new Error("Overlapping text edits");
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
    limit = edit.start;
  }
  return out;
}

/**
 * Where `offset` of the old text is after the edits. An insertion at `offset` pushes it forward
 * (an element that something was inserted before moves); an offset inside a replaced range lands
 * at the start of the replacement.
 */
export function mapOffset(offset: number, edits: readonly TextEdit[]): number {
  let delta = 0;
  for (const edit of edits) {
    if (edit.end <= offset) {
      delta += edit.text.length - (edit.end - edit.start);
    } else if (edit.start < offset && offset < edit.end) {
      delta += edit.start - offset;
    }
  }
  return offset + delta;
}

/** The smallest single edit that turns `before` into `after`. */
export function diffEdit(before: string, after: string): TextEdit | null {
  if (before === after) return null;
  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  let endBefore = before.length;
  let endAfter = after.length;
  while (
    endBefore > start &&
    endAfter > start &&
    before.charCodeAt(endBefore - 1) === after.charCodeAt(endAfter - 1)
  ) {
    endBefore--;
    endAfter--;
  }
  return { start, end: endBefore, text: after.slice(start, endAfter) };
}
