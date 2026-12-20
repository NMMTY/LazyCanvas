/** A box on the canvas. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The lines a dragged box can snap to: the edges and centres of other boxes and of the canvas. */
export interface SnapTargets {
  xs: number[];
  ys: number[];
}

export function snapTargets(
  boxes: readonly Box[],
  canvas: { width: number; height: number },
): SnapTargets {
  const xs = [0, canvas.width / 2, canvas.width];
  const ys = [0, canvas.height / 2, canvas.height];
  for (const b of boxes) {
    xs.push(b.x, b.x + b.width / 2, b.x + b.width);
    ys.push(b.y, b.y + b.height / 2, b.y + b.height);
  }
  return { xs, ys };
}

/** Which lines of the dragged box snap: its start, centre or end on each axis. */
export type SnapEdge = "start" | "center" | "end";

export interface Snap {
  /** What to add to the drag so the box lands on a line. */
  dx: number;
  dy: number;
  /** The lines it landed on, to draw as guides. */
  guideX: number | null;
  guideY: number | null;
}

function nearest(values: number[], targets: number[], threshold: number) {
  let best: { delta: number; at: number } | null = null;
  for (const v of values) {
    for (const t of targets) {
      const delta = t - v;
      if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
        best = { delta, at: t };
      }
    }
  }
  return best;
}

/**
 * How far to nudge `box` (already moved by the drag) so that one of its `edges` lies on a target
 * line, when one is within `threshold`.
 */
export function snapBox(
  box: Box,
  targets: SnapTargets,
  threshold: number,
  edges: { x: readonly SnapEdge[]; y: readonly SnapEdge[] },
): Snap {
  const line = (start: number, size: number, edge: SnapEdge) =>
    edge === "start" ? start : edge === "center" ? start + size / 2 : start + size;
  const bx = nearest(
    edges.x.map((e) => line(box.x, box.width, e)),
    targets.xs,
    threshold,
  );
  const by = nearest(
    edges.y.map((e) => line(box.y, box.height, e)),
    targets.ys,
    threshold,
  );
  return {
    dx: bx?.delta ?? 0,
    dy: by?.delta ?? 0,
    guideX: bx ? bx.at : null,
    guideY: by ? by.at : null,
  };
}
