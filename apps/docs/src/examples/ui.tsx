"use client";

import type { ReactNode } from "react";

/** A row of controls above or below a canvas. */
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
    <label>
      <span>{label}</span>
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
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
      {label && <span>{label}</span>}
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </span>
  );
}

/** A plain button. */
export function Action({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  );
}

/** A text box. */
export function TextInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label>
      <span>{label}</span>
      <input className="lc-input" type="text" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
