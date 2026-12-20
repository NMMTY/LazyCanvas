"use client";

import {
  type CodeValue,
  type PropState,
  type Unit,
  type UnitValue,
  convertUnit,
  readUnit,
  unitHasAmount,
  writeUnit,
} from "@nmmty/editor-core";
import { useId, useState } from "react";
import styles from "./playground.module.scss";

export function FieldLabel({ label, traced }: { label: string; traced?: boolean }) {
  return (
    <span
      className={styles.fieldLabel}
      title={traced ? "Defined in a constant: editing it changes every use" : label}
    >
      {label}
      {traced && <span className={styles.traced}>↗</span>}
    </span>
  );
}

export function Readout({ label, value, title }: { label: string; value: string | number; title?: string }) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <span className={styles.readout} title={title ?? "Placed by the layout"}>
        {value}
      </span>
    </div>
  );
}

/** A value only the code can change: shows the expression and selects it in the editor. */
export function LockedValue({
  label,
  state,
  onReveal,
}: {
  label: string;
  state: Extract<PropState, { kind: "expression" }>;
  onReveal(start: number, end: number): void;
}) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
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

const cls = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");

interface NumberBoxProps {
  value: number | undefined;
  placeholder?: boolean;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  title?: string;
  onCommit(value: number): void;
}

/** A number box: Enter or leaving it commits, arrows step (Shift: ten steps). */
export function NumberBox({ value, placeholder, min, max, step = 1, disabled, title, onCommit }: NumberBoxProps) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? "" : String(Math.round(value * 1000) / 1000));
  const commit = (raw: string) => {
    setText(null);
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n)) return;
    const clamped = Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? Number.NEGATIVE_INFINITY, n));
    if (clamped !== value || placeholder) onCommit(clamped);
  };
  return (
    <input
      className={cls(styles.input, placeholder && text === null && styles.unset)}
      inputMode="decimal"
      value={shown}
      disabled={disabled}
      title={title}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => text !== null && commit(e.target.value)}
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
  );
}

export function NumberInput(props: NumberBoxProps & { label: string; labelNode?: React.ReactNode }) {
  return (
    <label className={styles.field}>
      {props.labelNode ?? <span className={styles.fieldLabel}>{props.label}</span>}
      <NumberBox {...props} />
    </label>
  );
}

export function TextInput({
  labelNode,
  value,
  placeholder,
  disabled,
  multiline,
  suggestions,
  onCommit,
}: {
  labelNode: React.ReactNode;
  value: string;
  placeholder: boolean;
  disabled: boolean;
  multiline?: boolean;
  suggestions?: readonly string[];
  onCommit(v: string): void;
}) {
  const [text, setText] = useState<string | null>(null);
  const listId = useId();
  const commit = (raw: string) => {
    setText(null);
    if (raw !== value || placeholder) onCommit(raw);
  };
  const className = cls(styles.input, multiline && styles.textarea, placeholder && text === null && styles.unset);
  return (
    <label className={cls(styles.field, multiline && styles.fieldTall)}>
      {labelNode}
      {multiline ? (
        <textarea
          className={className}
          value={text ?? value}
          disabled={disabled}
          rows={Math.min(6, Math.max(2, (text ?? value).split("\n").length))}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => text !== null && commit(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds a line; Ctrl+Enter commits.
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) commit((e.target as HTMLTextAreaElement).value);
            if (e.key === "Escape") setText(null);
          }}
        />
      ) : (
        <>
          <input
            className={className}
            value={text ?? value}
            disabled={disabled}
            list={suggestions ? listId : undefined}
            onChange={(e) => setText(e.target.value)}
            onBlur={(e) => text !== null && commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
              if (e.key === "Escape") setText(null);
            }}
          />
          {suggestions && (
            <datalist id={listId}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </>
      )}
    </label>
  );
}

export function SelectInput({
  labelNode,
  value,
  options,
  placeholder,
  disabled,
  onCommit,
}: {
  labelNode: React.ReactNode;
  value: string | undefined;
  options: readonly string[];
  placeholder: boolean;
  disabled: boolean;
  onCommit(v: string): void;
}) {
  const known = value === undefined || options.includes(value);
  return (
    <label className={styles.field}>
      {labelNode}
      <select
        className={cls(styles.input, placeholder && styles.unset)}
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onCommit(e.target.value)}
      >
        {value === undefined && <option value="">—</option>}
        {!known && <option value={value}>{value}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ToggleInput({
  labelNode,
  checked,
  disabled,
  onCommit,
}: {
  labelNode: React.ReactNode;
  checked: boolean;
  disabled: boolean;
  onCommit(v: boolean): void;
}) {
  return (
    <label className={styles.field}>
      {labelNode}
      <span>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onCommit(e.target.checked)} />
      </span>
    </label>
  );
}

/** `#rgb`, `#rrggbb` or `#rrggbbaa` as `#rrggbb` for the colour picker; rgb() and rgba() too. */
export function toHex6(color: string | undefined): string {
  if (!color) return "#000000";
  const text = color.trim();
  const hex = /^#([0-9a-f]{3,8})$/i.exec(text);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    return `#${h.slice(0, 6)}`;
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(text);
  if (rgb) {
    return `#${rgb
      .slice(1, 4)
      .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0"))
      .join("")}`;
  }
  return "#000000";
}

/** The colour picker's `#rrggbb` in the form of the colour it replaces, keeping its alpha. */
function fromPicker(picked: string, previous: string | undefined): string {
  const prev = previous?.trim() ?? "";
  const rgba = /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)$/i.exec(prev);
  if (rgba) {
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(picked.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${rgba[1]})`;
  }
  const hex8 = /^#[0-9a-f]{8}$/i.exec(prev);
  if (hex8) return `${picked}${prev.slice(7)}`;
  return picked;
}

export function ColorBox({
  value,
  placeholder,
  disabled,
  onCommit,
}: {
  value: string | undefined;
  placeholder: boolean;
  disabled: boolean;
  onCommit(v: string): void;
}) {
  const [text, setText] = useState<string | null>(null);
  const commit = (v: string) => {
    setText(null);
    if (v !== value || placeholder) onCommit(v);
  };
  return (
    <span className={styles.colorRow}>
      <input
        type="color"
        className={styles.swatch}
        value={toHex6(value)}
        disabled={disabled}
        onChange={(e) => onCommit(fromPicker(e.target.value, value))}
      />
      <input
        className={cls(styles.input, placeholder && text === null && styles.unset)}
        value={text ?? value ?? ""}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => text !== null && commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
          if (e.key === "Escape") setText(null);
        }}
      />
    </span>
  );
}

export function ColorInput(props: {
  labelNode: React.ReactNode;
  value: string | undefined;
  placeholder: boolean;
  disabled: boolean;
  onCommit(v: string): void;
}) {
  return (
    <label className={styles.field}>
      {props.labelNode}
      <ColorBox {...props} />
    </label>
  );
}

const UNIT_LABEL: Record<Unit, string> = {
  px: "px",
  "%": "%",
  vw: "vw",
  vh: "vh",
  vmin: "vmin",
  vmax: "vmax",
  auto: "auto",
  link: "link",
};

export interface UnitContext {
  /** Pixels the value measures now, for converting it to another unit. */
  pixels?: number;
  /** What 100% is, in pixels. */
  base?: number;
  /** Ids of the layers a link may follow. */
  ids: readonly string[];
  /** What a new link follows by default. */
  linkType?: "width" | "height" | "x" | "y";
}

/**
 * A length in any of `units`: a number and its unit; a link also picks the layer it follows and
 * what of it.
 */
export function UnitInput({
  labelNode,
  value,
  placeholder,
  units,
  context,
  disabled,
  onCommit,
}: {
  labelNode: React.ReactNode;
  value: unknown;
  placeholder: boolean;
  units: readonly Unit[];
  context: UnitContext;
  disabled: boolean;
  onCommit(v: CodeValue): void;
}) {
  const read = readUnit(value);
  const current: UnitValue = read ?? { unit: "px", amount: typeof context.pixels === "number" ? context.pixels : 0 };
  const commit = (next: UnitValue) => onCommit(writeUnit(next));
  const unitOptions = units.includes(current.unit) ? units : [...units, current.unit];
  const link = current.link;
  return (
    <>
      <div className={styles.field}>
        {labelNode}
        <span className={styles.unitRow}>
          {unitHasAmount(current.unit) ? (
            <NumberBox
              value={read ? current.amount : context.pixels}
              placeholder={placeholder || !read}
              disabled={disabled}
              title={current.unit === "link" ? "Added to what it follows" : undefined}
              onCommit={(amount) => commit({ ...current, amount })}
            />
          ) : (
            <span className={styles.readout}>{current.unit === "auto" ? "auto" : `100 ${current.unit}`}</span>
          )}
          <select
            className={cls(styles.input, styles.unitSelect)}
            value={current.unit}
            disabled={disabled}
            aria-label="Unit"
            onChange={(e) => {
              const unit = e.target.value as Unit;
              commit(
                convertUnit(current, unit, context.pixels ?? current.amount, context.base ?? 0, {
                  source: context.ids[0] ?? "",
                  type: context.linkType ?? "width",
                  form: "class",
                }),
              );
            }}
          >
            {unitOptions.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABEL[u]}
              </option>
            ))}
          </select>
        </span>
      </div>
      {current.unit === "link" && link && (
        <div className={cls(styles.field, styles.linkRow)}>
          <span className={styles.fieldLabel} title="The layer it follows, and what of it">
            ↳
          </span>
          <span className={styles.unitRow}>
            <select
              className={styles.input}
              value={link.source}
              disabled={disabled}
              aria-label="Layer it follows"
              onChange={(e) => commit({ ...current, link: { ...link, source: e.target.value } })}
            >
              {!context.ids.includes(link.source) && <option value={link.source}>{link.source || "— id —"}</option>}
              {context.ids.map((id) => (
                <option key={id} value={id}>
                  #{id}
                </option>
              ))}
            </select>
            <select
              className={cls(styles.input, styles.linkKind)}
              value={link.type}
              disabled={disabled}
              aria-label="What it follows"
              onChange={(e) =>
                commit({ ...current, link: { ...link, type: e.target.value as typeof link.type } })
              }
            >
              {(["width", "height", "x", "y"] as const).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </span>
        </div>
      )}
    </>
  );
}

/** A list of numbers written as `4, 2`. */
export function NumbersInput({
  labelNode,
  value,
  placeholder,
  disabled,
  single,
  onCommit,
}: {
  labelNode: React.ReactNode;
  value: unknown;
  placeholder: boolean;
  disabled: boolean;
  /** One number may stand for the whole list (padding, margin). */
  single?: boolean;
  onCommit(v: CodeValue): void;
}) {
  const text = Array.isArray(value) ? value.join(", ") : typeof value === "number" ? String(value) : "";
  return (
    <TextInput
      labelNode={labelNode}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      onCommit={(raw) => {
        const numbers = raw
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(Number)
          .filter((n) => Number.isFinite(n));
        if (single && numbers.length === 1) onCommit(numbers[0]);
        else onCommit(numbers);
      }}
    />
  );
}
