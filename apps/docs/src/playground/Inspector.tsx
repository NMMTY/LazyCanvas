"use client";

import {
  type PropChange,
  type RunResult,
  type SourceModel,
  childrenOf,
  inFlow,
  moveMode,
  parentOf,
  sizePath,
} from "@nmmty/editor-core";
import { Group, Pattern } from "@nmmty/lazycanvas";
import { useEffect, useMemo, useState } from "react";
import { type EditContext, Fields, type Layer, SectionView } from "./editors";
import { type FieldDef, LENGTH, sectionsFor } from "./fields";
import { Readout } from "./inputs";
import styles from "./playground.module.scss";

interface InspectorProps {
  layer: Layer | null;
  run: RunResult | null;
  model: SourceModel;
  /** Applies prop changes to the code; returns why it could not, if so. */
  onChanges(changes: PropChange[]): string | null;
  /** Selects a range of the code in the editor. */
  onReveal(start: number, end: number): void;
  disabled: boolean;
  /** Image URLs that only loaded through the site's proxy. */
  proxied: ReadonlySet<string>;
  /** Opens the scene of the pattern the layer is filled with. */
  onOpenPattern(layer: Layer): void;
}

const CURVES = new Set(["line", "bezierCurve", "quadraticCurve"]);

/** The properties of the selected layer, each written to the code where it is defined. */
export function Inspector({
  layer,
  run,
  model,
  onChanges,
  onReveal,
  disabled,
  proxied,
  onOpenPattern,
}: InspectorProps) {
  const [error, setError] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new selection clears the message.
  useEffect(() => setError(null), [layer]);

  // The ids the code gives its layers: what a link can follow.
  const ids = useMemo(() => {
    if (!run) return [];
    const out: string[] = [];
    for (const l of run.layers) {
      const source = run.sourceOf(l);
      if (!source) continue;
      const state = model.describe(source.element, ["id"]);
      if (state.kind === "literal" && typeof state.value === "string" && !out.includes(state.value)) out.push(state.value);
    }
    return out;
  }, [run, model]);

  if (!layer || !run) {
    return <div className={styles.inspectorEmpty}>Select a layer on the canvas or in the list to edit it.</div>;
  }
  const source = run.sourceOf(layer);
  if (!source) return <div className={styles.inspectorEmpty}>This layer is not written in the code.</div>;
  const element = source.element;
  const name = model.elementName(element) ?? layer.type;
  const box = layer.isDrawn() ? layer.worldBounds() : null;

  const ctx: EditContext = {
    element,
    model,
    layer,
    disabled,
    apply: (changes) => setError(onChanges(changes)),
    reveal: onReveal,
    canvas: { width: run.width, height: run.height },
    box: box ? { x: box.x, y: box.y, width: box.width, height: box.height } : null,
    ids: ids.filter((id) => id !== layer.id),
    openPattern: () => onOpenPattern(layer),
  };
  const place = {
    flowItem: parentOf(layer) !== null && inFlow(layer),
    container: layer instanceof Group || childrenOf(layer).length > 0,
  };

  return (
    <div className={styles.inspector}>
      <div className={styles.inspectorHead}>
        <span className={styles.inspectorName}>{name}</span>
        {layer.id && model.describe(element, ["id"]).kind === "literal" && <span className={styles.inspectorId}>#{layer.id}</span>}
        {source.count > 1 && (
          <span className={styles.badge} title="Made by .map(): edits change every copy">
            {source.instance + 1} of {source.count}
          </span>
        )}
      </div>
      {error && <div className={styles.inspectorError}>{error}</div>}
      {proxiedSource(layer, proxied) && (
        <p className={styles.proxyNote}>
          The server of this image sends no CORS headers, so the preview loads it through this site. In a browser your
          app needs an image that allows it (or a proxy of its own); Node.js loads it as it is.
        </p>
      )}

      <PlaceSection ctx={ctx} run={run} />

      {sectionsFor(layer.type, place).map((section) => (
        <SectionView key={section.title} section={section} ctx={ctx} />
      ))}
    </div>
  );
}

/** The image or pattern URL of a layer when it only loaded through the proxy. */
function proxiedSource(layer: Layer, proxied: ReadonlySet<string>): string | null {
  const props = layer.props as { src?: unknown; color?: unknown };
  if (typeof props.src === "string" && proxied.has(props.src)) return props.src;
  if (props.color instanceof Pattern && typeof props.color.src === "string" && proxied.has(props.color.src)) {
    return props.color.src;
  }
  return null;
}

/** Where the layer is and how big: the fields follow how the code places it. */
function PlaceSection({ ctx, run }: { ctx: EditContext; run: RunResult }) {
  const { layer, model, box } = ctx;
  const round = (n: number | undefined) => (n === undefined ? "—" : Math.round(n));

  if (CURVES.has(layer.type)) {
    const point = (label: string, key: string, axis: "x" | "y"): FieldDef => ({
      label,
      path: ["position", key],
      kind: "unit",
      units: LENGTH,
      axis,
      half: true,
    });
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Points</h3>
        <Fields
          ctx={ctx}
          fields={[point("X1", "x", "x"), point("Y1", "y", "y"), point("X2", "endX", "x"), point("Y2", "endY", "y")]}
        />
        <p className={styles.hint}>Drag it on the canvas to move every point.</p>
      </section>
    );
  }

  const move = moveMode(layer, run, model);
  const nested = parentOf(layer) !== null;
  const byHand = nested && !inFlow(layer);
  const fields: FieldDef[] = [];
  const readouts: Array<[string, string | number]> = [];
  if (byHand) {
    fields.push(
      { label: "X", path: ["position", "x"], kind: "unit", units: LENGTH, axis: "x", half: true },
      { label: "Y", path: ["position", "y"], kind: "unit", units: LENGTH, axis: "y", half: true },
    );
  } else if (move.kind === "absolute") {
    fields.push(
      { label: "Left", path: ["layout", "left"], kind: "number", half: true },
      { label: "Top", path: ["layout", "top"], kind: "number", half: true },
    );
  } else {
    readouts.push(["X", round(box?.x)], ["Y", round(box?.y)]);
  }
  const sizeFields: FieldDef[] = [];
  for (const [label, key, axis] of [
    ["W", "width", "x"],
    ["H", "height", "y"],
  ] as const) {
    const path = sizePath(layer, run, model, key);
    if (path) {
      sizeFields.push({
        label,
        path,
        kind: "unit",
        units: path[0] === "layout" ? ["px", "%", "auto"] : LENGTH,
        axis,
        half: true,
      });
    }
  }

  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>Position and size</h3>
      {readouts.length > 0 && (
        <div className={styles.pair}>
          {readouts.map(([label, value]) => (
            <Readout key={label} label={label} value={value} />
          ))}
        </div>
      )}
      <Fields ctx={ctx} fields={fields} />
      {sizeFields.length === 2 ? (
        <Fields ctx={ctx} fields={sizeFields} />
      ) : (
        <div className={styles.pair}>
          <Readout label="W" value={round(box?.width)} title="Measured" />
          <Readout label="H" value={round(box?.height)} title="Measured" />
        </div>
      )}
      <p className={styles.hint}>
        {move.kind === "flow"
          ? "In auto layout: drag it to change its place among its siblings."
          : move.kind === "locked"
            ? move.reason
            : move.kind === "absolute"
              ? "Absolute in its parent's layout (layout.left / layout.top)."
              : "Placed by hand (position)."}
      </p>
    </section>
  );
}
