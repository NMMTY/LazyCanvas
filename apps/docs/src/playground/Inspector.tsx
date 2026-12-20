"use client";

import {
  type CodeValue,
  type PropChange,
  type PropState,
  type RunResult,
  type SourceModel,
  moveMode,
  resizeTarget,
} from "@nmmty/editor-core";
import type { AnyLayer, Group } from "@nmmty/lazycanvas";
import { useEffect, useState } from "react";
import { type FieldDef, sectionsFor } from "./fields";
import styles from "./playground.module.scss";

type Layer = AnyLayer | Group;

interface InspectorProps {
  layer: Layer | null;
  run: RunResult | null;
  model: SourceModel;
  /** Applies prop changes to the code; returns why it could not, if so. */
  onChanges(changes: PropChange[]): string | null;
  /** Selects a range of the code in the editor. */
  onReveal(start: number, end: number): void;
  disabled: boolean;
}

function read(obj: unknown, path: readonly string[]): unknown {
  let current = obj;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/** The properties of the selected layer, each written to the code where it is defined. */
export function Inspector({ layer, run, model, onChanges, onReveal, disabled }: InspectorProps) {
  const [error, setError] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new selection clears the message.
  useEffect(() => setError(null), [layer]);

  if (!layer || !run) {
    return (
      <div className={styles.inspectorEmpty}>
        Select a layer on the canvas or in the list to edit it.
      </div>
    );
  }
  const source = run.sourceOf(layer);
  if (!source) return <div className={styles.inspectorEmpty}>This layer is not written in the code.</div>;
  const element = source.element;
  const name = model.elementName(element) ?? layer.type;

  const apply = (changes: PropChange[]) => setError(onChanges(changes));
  const set = (path: string[], value: CodeValue) => apply([{ element, path, value }]);

  const move = moveMode(layer, run, model);
  const resize = resizeTarget(layer, run, model);
  const box = layer.isDrawn() ? layer.worldBounds() : null;

  return (
    <div className={styles.inspector}>
      <div className={styles.inspectorHead}>
        <span className={styles.inspectorName}>{name}</span>
        {source.count > 1 && (
          <span className={styles.badge} title="Made by .map(): edits change every copy">
            {source.instance + 1} of {source.count}
          </span>
        )}
      </div>
      {error && <div className={styles.inspectorError}>{error}</div>}

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Position and size</h3>
        <div className={styles.grid2}>
          {move.kind === "position" || move.kind === "absolute" ? (
            <>
              <NumberInput
                label="X"
                value={move.kind === "position" ? move.x : move.left}
                disabled={disabled}
                onCommit={(v) => set(move.kind === "position" ? ["position", "x"] : ["layout", "left"], v)}
              />
              <NumberInput
                label="Y"
                value={move.kind === "position" ? move.y : move.top}
                disabled={disabled}
                onCommit={(v) => set(move.kind === "position" ? ["position", "y"] : ["layout", "top"], v)}
              />
            </>
          ) : (
            <>
              <Readout label="X" value={box ? Math.round(box.x) : "—"} />
              <Readout label="Y" value={box ? Math.round(box.y) : "—"} />
            </>
          )}
          {"element" in resize && resize.width ? (
            <NumberInput
              label="W"
              value={resize.width.value}
              disabled={disabled}
              onCommit={(v) => set(resize.width!.path, v)}
            />
          ) : (
            <Readout label="W" value={box ? Math.round(box.width) : "—"} />
          )}
          {"element" in resize && resize.height ? (
            <NumberInput
              label="H"
              value={resize.height.value}
              disabled={disabled}
              onCommit={(v) => set(resize.height!.path, v)}
            />
          ) : (
            <Readout label="H" value={box ? Math.round(box.height) : "—"} />
          )}
        </div>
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

      {sectionsFor(layer.type).map((section) => (
        <section key={section.title} className={styles.section}>
          <h3 className={styles.sectionTitle}>{section.title}</h3>
          {section.fields.map((field) => (
            <Field
              key={field.path.join(".")}
              field={field}
              state={model.describe(element, field.path)}
              current={
                field.path[0] === "visible" ? layer.visible : field.path[0] === "id" ? undefined : read(layer.props, field.path)
              }
              disabled={disabled}
              onCommit={(value) => set(field.path, value)}
              onReveal={onReveal}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function Readout({ label, value }: { label: string; value: string | number }) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <span className={styles.readout} title="Placed by the layout">
        {value}
      </span>
    </div>
  );
}

interface FieldProps {
  field: FieldDef;
  state: PropState;
  current: unknown;
  disabled: boolean;
  onCommit(value: CodeValue): void;
  onReveal(start: number, end: number): void;
}

function Field({ field, state, current, disabled, onCommit, onReveal }: FieldProps) {
  if (state.kind === "expression") {
    return (
      <div className={styles.field}>
        <span className={styles.fieldLabel}>{field.label}</span>
        <button
          type="button"
          className={styles.locked}
          title={`${state.reason} Click to show it in the code.`}
          onClick={() => onReveal(state.start, state.end)}
        >
          <span className={styles.fx}>ƒx</span>
          <span className={styles.lockedCode}>{state.code}</span>
        </button>
      </div>
    );
  }
  const value = state.kind === "literal" ? state.value : undefined;
  const shown = value ?? current ?? field.fallback;
  const traced = state.kind === "literal" && state.traced;
  const label = (
    <span className={styles.fieldLabel} title={traced ? "Defined in a constant: editing it changes every use" : undefined}>
      {field.label}
      {traced && <span className={styles.traced}>↗</span>}
    </span>
  );
  const isSet = state.kind === "literal";
  switch (field.kind) {
    case "number":
      return (
        <NumberInput
          label={field.label}
          labelNode={label}
          value={typeof shown === "number" ? shown : undefined}
          placeholder={!isSet}
          min={field.min}
          max={field.max}
          step={field.step}
          disabled={disabled}
          onCommit={onCommit}
        />
      );
    case "toggle":
      return (
        <label className={styles.field}>
          {label}
          <input
            type="checkbox"
            checked={shown !== false}
            disabled={disabled}
            onChange={(e) => onCommit(e.target.checked)}
          />
        </label>
      );
    case "select":
      return (
        <label className={styles.field}>
          {label}
          <select
            className={isSet ? styles.input : `${styles.input} ${styles.unset}`}
            value={shown === undefined ? "" : String(shown)}
            disabled={disabled}
            onChange={(e) => {
              const v = e.target.value;
              onCommit(/^\d+$/.test(v) ? Number(v) : v);
            }}
          >
            {shown === undefined && <option value="">—</option>}
            {field.options!.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
      );
    case "color":
      return (
        <ColorInput
          labelNode={label}
          value={typeof shown === "string" ? shown : undefined}
          other={shown !== undefined && typeof shown !== "string"}
          placeholder={!isSet}
          disabled={disabled}
          onCommit={onCommit}
        />
      );
    default:
      return (
        <TextInput
          labelNode={label}
          value={typeof shown === "string" ? shown : shown === undefined ? "" : String(shown)}
          placeholder={!isSet}
          disabled={disabled}
          onCommit={onCommit}
        />
      );
  }
}

interface NumberInputProps {
  label: string;
  labelNode?: React.ReactNode;
  value: number | undefined;
  placeholder?: boolean;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  onCommit(value: number): void;
}

function NumberInput({ label, labelNode, value, placeholder, min, max, step = 1, disabled, onCommit }: NumberInputProps) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? "" : String(Math.round(value * 1000) / 1000));
  const commit = (raw: string) => {
    setText(null);
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n)) return;
    const clamped = Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? Number.NEGATIVE_INFINITY, n));
    if (clamped !== value) onCommit(clamped);
  };
  return (
    <label className={styles.field}>
      {labelNode ?? <span className={styles.fieldLabel}>{label}</span>}
      <input
        className={placeholder && text === null ? `${styles.input} ${styles.unset}` : styles.input}
        inputMode="decimal"
        value={shown}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
          if (e.key === "Escape") setText(null);
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const base = Number(shown) || 0;
            const delta = (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            commit(String(Math.round((base + delta) * 1000) / 1000));
          }
        }}
      />
    </label>
  );
}

function TextInput({
  labelNode,
  value,
  placeholder,
  disabled,
  onCommit,
}: { labelNode: React.ReactNode; value: string; placeholder: boolean; disabled: boolean; onCommit(v: string): void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = (raw: string) => {
    setText(null);
    if (raw !== value) onCommit(raw);
  };
  return (
    <label className={styles.field}>
      {labelNode}
      <input
        className={placeholder && text === null ? `${styles.input} ${styles.unset}` : styles.input}
        value={text ?? value}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => text !== null && commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
          if (e.key === "Escape") setText(null);
        }}
      />
    </label>
  );
}

/** `#rgb`, `#rrggbb` or `#rrggbbaa` as `#rrggbb` for the colour picker. */
function toHex6(color: string | undefined): string {
  if (!color) return "#000000";
  const m = /^#([0-9a-f]{3,8})$/i.exec(color.trim());
  if (!m) return "#000000";
  const h = m[1];
  if (h.length === 3 || h.length === 4) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
  return `#${h.slice(0, 6)}`;
}

function ColorInput({
  labelNode,
  value,
  other,
  placeholder,
  disabled,
  onCommit,
}: {
  labelNode: React.ReactNode;
  value: string | undefined;
  other: boolean;
  placeholder: boolean;
  disabled: boolean;
  onCommit(v: string): void;
}) {
  const [text, setText] = useState<string | null>(null);
  if (other) {
    return (
      <div className={styles.field}>
        {labelNode}
        <span className={styles.readout}>Gradient or pattern</span>
      </div>
    );
  }
  return (
    <label className={styles.field}>
      {labelNode}
      <span className={styles.colorRow}>
        <input
          type="color"
          className={styles.swatch}
          value={toHex6(value)}
          disabled={disabled}
          onChange={(e) => onCommit(e.target.value)}
        />
        <input
          className={placeholder && text === null ? `${styles.input} ${styles.unset}` : styles.input}
          value={text ?? value ?? ""}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => {
            setText(null);
            if (text !== null && e.target.value !== value) onCommit(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              setText(null);
              const v = (e.target as HTMLInputElement).value;
              if (v !== value) onCommit(v);
            }
          }}
        />
      </span>
    </label>
  );
}
