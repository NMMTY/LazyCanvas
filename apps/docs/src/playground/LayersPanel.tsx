"use client";

import { type RunResult, type SourceModel, childrenOf } from "@nmmty/editor-core";
import type { AnyLayer, Group } from "@nmmty/lazycanvas";
import styles from "./playground.module.scss";

type Layer = AnyLayer | Group;

interface LayersPanelProps {
  run: RunResult | null;
  model: SourceModel;
  selected: Layer | null;
  hovered: Layer | null;
  onSelect(layer: Layer): void;
  onHover(layer: Layer | null): void;
}

/** What a row of the layer list says about a layer: its tag, and its id or text. */
export function layerLabel(layer: Layer, run: RunResult, model: SourceModel): { tag: string; detail: string } {
  const source = run.sourceOf(layer);
  const tag = (source && model.elementName(source.element)) || layer.type;
  const props = layer.props as { id?: string; text?: unknown; src?: unknown };
  const detail =
    typeof props.id === "string"
      ? props.id
      : typeof props.text === "string"
        ? `“${props.text}”`
        : typeof props.src === "string"
          ? props.src.split("/").pop() ?? ""
          : "";
  return { tag, detail };
}

/** The tree of layers, top-most last as in the code. */
export function LayersPanel({ run, model, selected, hovered, onSelect, onHover }: LayersPanelProps) {
  if (!run) return <div className={styles.inspectorEmpty}>No layers yet.</div>;
  const rows: Array<{ layer: Layer; depth: number }> = [];
  const visit = (layer: Layer, depth: number) => {
    rows.push({ layer, depth });
    for (const child of childrenOf(layer)) visit(child, depth + 1);
  };
  for (const root of run.roots) visit(root, 0);

  return (
    <ul className={styles.layers} onMouseLeave={() => onHover(null)}>
      {rows.map(({ layer, depth }) => {
        const { tag, detail } = layerLabel(layer, run, model);
        const source = run.sourceOf(layer);
        const cls = [
          styles.layerRow,
          layer === selected ? styles.layerSelected : "",
          layer === hovered && layer !== selected ? styles.layerHovered : "",
        ].join(" ");
        return (
          <li key={layer.id}>
            <button
              type="button"
              className={cls}
              style={{ paddingLeft: 8 + depth * 14 }}
              onClick={() => onSelect(layer)}
              onMouseEnter={() => onHover(layer)}
            >
              <span className={styles.layerTag}>{tag}</span>
              {detail && <span className={styles.layerDetail}>{detail}</span>}
              {source && source.count > 1 && <span className={styles.badge}>×{source.count}</span>}
              {!layer.visible && <span className={styles.layerDetail}>hidden</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
