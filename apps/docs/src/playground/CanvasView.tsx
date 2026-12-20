"use client";

import {
  type Handle,
  type MoveMode,
  type PropChange,
  type RunResult,
  type SourceModel,
  moveMode,
  planMove,
  planReorder,
  planResize,
  resizeTarget,
} from "@nmmty/editor-core";
import type { AnyLayer, Group, Scene } from "@nmmty/lazycanvas";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./playground.module.scss";

type Layer = AnyLayer | Group;
type Point = { x: number; y: number };

interface CanvasViewProps {
  width: number;
  height: number;
  onCanvas(canvas: HTMLCanvasElement | null): void;
  /** The run on screen, its scene and the model of the code it came from. */
  drawn: { run: RunResult; scene: Scene; model: SourceModel } | null;
  /** Whether the code on screen is the committed code, so edits can be planned against it. */
  editable: boolean;
  selected: Layer | null;
  hovered: Layer | null;
  onSelect(layer: Layer | null): void;
  onHover(layer: Layer | null): void;
  /** Shows the result of the changes without committing them (a drag in progress). */
  onPreview(changes: PropChange[] | null): void;
  /** Commits changes as one step. */
  onCommit(changes: PropChange[]): void;
  /** Moves an element among its siblings. */
  onReorder(element: number, parent: number, before: number | null): void;
  onHint(text: string | null): void;
}

const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const DRAG_THRESHOLD = 3;

type Drag =
  | { kind: "pending"; layer: Layer; start: Point; pointer: number }
  | { kind: "move"; layer: Layer; mode: MoveMode; start: Point }
  | {
      kind: "reorder";
      layer: Layer;
      mode: Extract<MoveMode, { kind: "flow" }>;
      start: Point;
      drop: { before: number | null; index: number; unchanged: boolean; mark: { x1: number; y1: number; x2: number; y2: number } | null } | null;
    }
  | { kind: "resize"; layer: Layer; handle: Handle; start: Point; target: Exclude<ReturnType<typeof resizeTarget>, { reason: string } & { element?: never }> }
  | { kind: "pan"; start: Point; origin: Point };

/** The canvas with selection, hover, dragging, resizing, zoom and pan. */
export function CanvasView(props: CanvasViewProps) {
  const { width, height, drawn, selected, hovered } = props;
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [space, setSpace] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const propsRef = useRef(props);
  propsRef.current = props;

  const fit = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pad = 48;
    const z = Math.min(1, (vp.clientWidth - pad * 2) / width, (vp.clientHeight - pad * 2) / height);
    const zz = Math.max(0.05, z);
    setZoom(zz);
    setPan({ x: (vp.clientWidth - width * zz) / 2, y: (vp.clientHeight - height * zz) / 2 });
  }, [width, height]);

  // Fit the image when its size changes and when the viewport is resized for the first time.
  useLayoutEffect(() => {
    fit();
  }, [fit]);
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      fit();
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [fit]);

  // Space held: drag to pan.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isTyping(e.target)) {
        setSpace(true);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => e.code === "Space" && setSpace(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Wheel: pan, or zoom around the pointer with Ctrl/Cmd (and trackpad pinch).
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.01);
        setZoom((z) => {
          const next = Math.min(16, Math.max(0.05, z * factor));
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          setPan((p) => ({ x: mx - ((mx - p.x) * next) / z, y: my - ((my - p.y) * next) / z }));
          return next;
        });
      } else {
        setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
      }
    };
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, []);

  /** A point of the viewport in canvas pixels. */
  const toCanvas = (e: { clientX: number; clientY: number }): Point => {
    const rect = viewportRef.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left - pan.x) / zoom, y: (e.clientY - rect.top - pan.y) / zoom };
  };

  const hit = (p: Point): Layer | null => {
    if (!drawn) return null;
    if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) return null;
    try {
      return (drawn.scene.layerAt(p) as Layer | undefined) ?? null;
    } catch {
      return null;
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || space) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ kind: "pan", start: { x: e.clientX, y: e.clientY }, origin: pan });
      return;
    }
    if (e.button !== 0) return;
    const p = toCanvas(e);
    const handle = (e.target as HTMLElement).dataset.handle as Handle | undefined;
    if (handle && selected && drawn) {
      e.currentTarget.setPointerCapture(e.pointerId);
      if (!props.editable) return props.onHint("Fix the errors in the code to edit on the canvas.");
      const target = resizeTarget(selected, drawn.run, drawn.model);
      if (!("element" in target)) return props.onHint(target.reason);
      if (target.reason) props.onHint(target.reason);
      setDrag({ kind: "resize", layer: selected, handle, start: p, target: target as never });
      return;
    }
    const layer = hit(p);
    props.onSelect(layer);
    if (!layer) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ kind: "pending", layer, start: p, pointer: e.pointerId });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) {
      props.onHover(hit(toCanvas(e)));
      return;
    }
    if (d.kind === "pan") {
      setPan({ x: d.origin.x + e.clientX - d.start.x, y: d.origin.y + e.clientY - d.start.y });
      return;
    }
    const p = toCanvas(e);
    if (d.kind === "pending") {
      if (Math.hypot(p.x - d.start.x, p.y - d.start.y) * zoom < DRAG_THRESHOLD) return;
      if (!drawn) return;
      if (!props.editable) {
        props.onHint("Fix the errors in the code to edit on the canvas.");
        setDrag(null);
        return;
      }
      const mode = moveMode(d.layer, drawn.run, drawn.model);
      if (mode.kind === "locked") {
        props.onHint(mode.reason);
        setDrag(null);
        return;
      }
      setDrag(mode.kind === "flow" ? { kind: "reorder", layer: d.layer, mode, start: d.start, drop: null } : { kind: "move", layer: d.layer, mode, start: d.start });
      return;
    }
    if (d.kind === "move") {
      props.onPreview(planMove(d.mode, p.x - d.start.x, p.y - d.start.y));
    } else if (d.kind === "resize") {
      props.onPreview(planResize(d.target as never, d.handle, p.x - d.start.x, p.y - d.start.y));
    } else if (d.kind === "reorder" && drawn) {
      const drop = planReorder(d.layer, d.mode, p, drawn.run, drawn.model);
      setDrag({ ...d, drop: { ...drop, mark: reorderMark(d.layer, d.mode, drop.index) } });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    setDrag(null);
    if (!d) return;
    const p = toCanvas(e);
    if (d.kind === "move") {
      props.onPreview(null);
      const changes = planMove(d.mode, p.x - d.start.x, p.y - d.start.y);
      if (p.x !== d.start.x || p.y !== d.start.y) props.onCommit(changes);
    } else if (d.kind === "resize") {
      props.onPreview(null);
      if (p.x !== d.start.x || p.y !== d.start.y) {
        props.onCommit(planResize(d.target as never, d.handle, p.x - d.start.x, p.y - d.start.y));
      }
    } else if (d.kind === "reorder" && d.drop && !d.drop.unchanged) {
      props.onReorder(d.mode.element, d.mode.parent, d.drop.before);
    }
  };

  const zoomBy = (factor: number) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const mx = vp.clientWidth / 2;
    const my = vp.clientHeight / 2;
    const next = Math.min(16, Math.max(0.05, zoom * factor));
    setPan((p) => ({ x: mx - ((mx - p.x) * next) / zoom, y: my - ((my - p.y) * next) / zoom }));
    setZoom(next);
  };

  const outline = (layer: Layer | null): string | null => {
    if (!layer || !drawn) return null;
    try {
      if (!layer.isDrawn()) return null;
      return layer
        .worldCorners()
        .map((c) => `${c.x * zoom},${c.y * zoom}`)
        .join(" ");
    } catch {
      return null;
    }
  };

  const selectedBox = (() => {
    if (!selected || !drawn) return null;
    // Handles only where resizing can write a size.
    if (!("element" in resizeTarget(selected, drawn.run, drawn.model))) return null;
    try {
      return selected.isDrawn() ? selected.worldBounds() : null;
    } catch {
      return null;
    }
  })();
  const siblingsOfSelection = (() => {
    if (!selected || !drawn) return [];
    const src = drawn.run.sourceOf(selected);
    if (!src || src.count < 2) return [];
    return drawn.run.layersOf(src.element).filter((l) => l !== selected);
  })();

  const cursor = drag?.kind === "pan" || space ? (drag ? "grabbing" : "grab") : drag?.kind === "move" || drag?.kind === "reorder" ? "move" : "default";

  return (
    <div className={styles.canvasArea}>
      <div
        ref={viewportRef}
        className={styles.viewport}
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => !dragRef.current && props.onHover(null)}
      >
        <div
          className={styles.stage}
          style={{ transform: `translate(${pan.x}px, ${pan.y}px)`, width: width * zoom, height: height * zoom }}
        >
          <canvas
            ref={props.onCanvas}
            className={styles.canvas}
            width={width}
            height={height}
            style={{ width: width * zoom, height: height * zoom }}
          />
          <svg className={styles.overlay} width={width * zoom} height={height * zoom}>
            {hovered && hovered !== selected && outline(hovered) && (
              <polygon points={outline(hovered)!} className={styles.hoverOutline} />
            )}
            {siblingsOfSelection.map((l) => {
              const pts = outline(l);
              return pts ? <polygon key={l.id} points={pts} className={styles.instanceOutline} /> : null;
            })}
            {selected && outline(selected) && <polygon points={outline(selected)!} className={styles.selectOutline} />}
            {drag?.kind === "reorder" && drag.drop?.mark && !drag.drop.unchanged && (
              <line
                x1={drag.drop.mark.x1 * zoom}
                y1={drag.drop.mark.y1 * zoom}
                x2={drag.drop.mark.x2 * zoom}
                y2={drag.drop.mark.y2 * zoom}
                className={styles.dropMark}
              />
            )}
          </svg>
          {selectedBox && !drag && (
            <div
              className={styles.handles}
              style={{
                left: selectedBox.x * zoom,
                top: selectedBox.y * zoom,
                width: selectedBox.width * zoom,
                height: selectedBox.height * zoom,
              }}
            >
              {HANDLES.map((h) => (
                <span key={h} data-handle={h} className={`${styles.handle} ${styles[`h_${h}`]}`} />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className={styles.zoomBar}>
        <button type="button" className={styles.iconButton} onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out">
          −
        </button>
        <button type="button" className={styles.zoomValue} onClick={fit} title="Fit to screen">
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className={styles.iconButton} onClick={() => zoomBy(1.25)} aria-label="Zoom in">
          +
        </button>
      </div>
    </div>
  );
}

/** Where the insertion mark goes when a layer is dropped at `index` among its siblings. */
function reorderMark(
  layer: Layer,
  mode: Extract<MoveMode, { kind: "flow" }>,
  index: number,
): { x1: number; y1: number; x2: number; y2: number } | null {
  const parent = (layer as { parent?: Layer }).parent;
  if (!parent) return null;
  const siblings = ((parent as { layers?: Layer[]; children?: Layer[] }).layers ??
    (parent as { children?: Layer[] }).children ??
    []).filter((s) => s.isDrawn() && (s.props as { layout?: { position?: string } }).layout?.position !== "absolute");
  const pb = parent.worldBounds();
  const row = mode.direction === "row";
  const at = (i: number) => {
    const s = siblings[Math.min(i, siblings.length - 1)];
    const b = s.worldBounds();
    if (row) return i >= siblings.length ? b.x + b.width + 2 : b.x - 2;
    return i >= siblings.length ? b.y + b.height + 2 : b.y - 2;
  };
  if (siblings.length === 0) return null;
  const v = at(index);
  return row ? { x1: v, y1: pb.y, x2: v, y2: pb.y + pb.height } : { x1: pb.x, y1: v, x2: pb.x + pb.width, y2: v };
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}
