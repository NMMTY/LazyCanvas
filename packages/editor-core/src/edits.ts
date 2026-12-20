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

/** Lines with their line breaks, so that joining them gives the text back. */
function linesOf(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

/**
 * Small edits that turn `before` into `after`, one for each run of changed lines (a diff of the
 * lines, each change narrowed to the characters that differ). Unlike {@link diffEdit}, an offset
 * between two changes maps to where that text is after them.
 */
export function diffEdits(before: string, after: string): TextEdit[] {
  if (before === after) return [];
  const a = linesOf(before);
  const b = linesOf(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  )
    tail++;
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  const whole = diffEdit(before, after);
  if (n * m > 4_000_000) return whole ? [whole] : [];

  // The longest common subsequence of the lines in between.
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] =
        a[head + i] === b[head + j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const starts: number[] = [];
  let at = 0;
  for (const line of a) {
    starts.push(at);
    at += line.length;
  }
  starts.push(at);

  const edits: TextEdit[] = [];
  const flush = (i0: number, i1: number, j0: number, j1: number) => {
    if (i0 === i1 && j0 === j1) return;
    const start = starts[head + i0];
    const end = starts[head + i1];
    const text = b.slice(head + j0, head + j1).join("");
    const narrow = diffEdit(before.slice(start, end), text);
    if (narrow)
      edits.push({ start: start + narrow.start, end: start + narrow.end, text: narrow.text });
  };
  let i = 0;
  let j = 0;
  let i0 = 0;
  let j0 = 0;
  while (i < n && j < m) {
    if (a[head + i] === b[head + j]) {
      flush(i0, i, j0, j);
      i++;
      j++;
      i0 = i;
      j0 = j;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++;
    else j++;
  }
  flush(i0, n, j0, m);
  return edits;
}
