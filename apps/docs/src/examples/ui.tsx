"use client";

import type { ReactNode } from "react";

/** The controls under a canvas: a label on the left, the control on the right, one row each. */
export function Controls({ children }: { children: ReactNode }) {
  return <div className="lc-controls">{children}</div>;
}

/** A labelled slider. */
export function Range({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  unit = "",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  return (
    <label className="lc-row">
      <span className="lc-name">{label}</span>
      <span className="lc-field">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="lc-readout">
          {value}
          {unit}
        </span>
      </span>
    </label>
  );
}

/** One of a few choices, as buttons. */
export function Choice<const T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: readonly T[];
  onChange: (value: NoInfer<T>) => void;
}) {
  return (
    <div className={label ? "lc-row" : "lc-row lc-bare"}>
      {label && <span className="lc-name">{label}</span>}
      <span className="lc-field lc-pills">
        {options.map((option) => (
          <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>
            {option}
          </button>
        ))}
      </span>
    </div>
  );
}

/** A plain button. */
export function Action({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <div className="lc-row lc-bare">
      <button type="button" onClick={onClick}>
        {children}
      </button>
    </div>
  );
}

/** A text box. */
export function TextInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="lc-row">
      <span className="lc-name">{label}</span>
      <span className="lc-field">
        <input className="lc-input" type="text" value={value} onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}
