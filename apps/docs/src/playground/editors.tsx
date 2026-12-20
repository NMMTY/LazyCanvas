"use client";

import {
  type CodeValue,
  type ItemState,
  type PropChange,
  REMOVE,
  RawCode,
  type SourceModel,
  helperCall,
  toCodeValue,
} from "@nmmty/editor-core";
import { type AnyLayer, Gradient, type Group, Pattern, isPatternScene } from "@nmmty/lazycanvas";
import { Fragment } from "react";
import {
  EFFECT_BASE,
  EFFECT_FIELDS,
  FONTS,
  type FieldDef,
  NEW_EFFECTS,
  type Section,
  strokeFields,
} from "./fields";
import {
  ColorBox,
  ColorInput,
  FieldLabel,
  LockedValue,
  NumberBox,
  NumberInput,
  NumbersInput,
  SelectInput,
  TextInput,
  ToggleInput,
  UnitInput,
} from "./inputs";
import styles from "./playground.module.scss";

export type Layer = AnyLayer | Group;

/** What every editor of the inspector works with. */
export interface EditContext {
  element: number;
  model: SourceModel;
  layer: Layer;
  disabled: boolean;
  apply(changes: PropChange[]): void;
  reveal(start: number, end: number): void;
  canvas: { width: number; height: number };
  /** The box the layer was drawn in, on the canvas. */
  box: { x: number; y: number; width: number; height: number } | null;
  /** Ids of the layers a link may follow. */
  ids: string[];
  /** Opens the scene of the pattern the layer is filled with. */
  openPattern?: () => void;
}

export function setOf(ctx: EditContext, path: string[], value: CodeValue | typeof REMOVE) {
  ctx.apply([{ element: ctx.element, path, value }]);
}

/** A value of the layer as it was drawn; `#2` reads the third item of a list. */
export function readValue(obj: unknown, path: readonly string[]): unknown {
  let current = obj;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    const k = key.startsWith("#") ? key.slice(1) : key;
    current = (current as Record<string, unknown>)[k];
  }
  return current;
}

/** The index in the code's list of an item path that ends in `#n`. */
function indexOf(item: ItemState): number {
  const last = item.path[item.path.length - 1];
  return last?.startsWith("#") ? Number(last.slice(1)) : 0;
}

/** Removes an item of a list prop, or the prop when it holds one value. */
function removeItem(ctx: EditContext, path: string[], item: ItemState, single: boolean) {
  if (single) setOf(ctx, path, REMOVE);
  else ctx.apply([{ element: ctx.element, path, value: null, op: "remove-item", index: indexOf(item) }]);
}

function insertItem(ctx: EditContext, path: string[], value: CodeValue, spread = false) {
  ctx.apply([{ element: ctx.element, path, value, op: "insert", spread }]);
}

const pixelsFor = (ctx: EditContext, path: readonly string[], current: unknown): number | undefined => {
  if (typeof current === "number") return current;
  const key = path[path.length - 1];
  if (!ctx.box) return undefined;
  if (key === "width") return ctx.box.width;
  if (key === "height") return ctx.box.height;
  if (key === "x") return ctx.box.x;
  if (key === "y") return ctx.box.y;
  return undefined;
};

/** One field of the registry, at `base` + its path. */
export function FieldView({
  field,
  ctx,
  base = [],
  current: given,
}: {
  field: FieldDef;
  ctx: EditContext;
  base?: string[];
  /** What the layer uses when the code does not set it; read from the drawn layer if left out. */
  current?: unknown;
}) {
  const path = [...base, ...field.path];
  const state = ctx.model.describe(ctx.element, path);
  if (state.kind === "expression") return <LockedValue label={field.label} state={state} onReveal={ctx.reveal} />;
  const current =
    given !== undefined
      ? given
      : path[0] === "visible"
        ? ctx.layer.visible
        : path[0] === "id" || path[0] === "zIndex"
          ? undefined
          : readValue(ctx.layer.props, path);
  const isSet = state.kind === "literal";
  const value = isSet ? state.value : undefined;
  const shown = value ?? current ?? field.fallback;
  const labelNode = <FieldLabel label={field.label} traced={isSet && state.traced} />;
  const commit = (v: CodeValue) => setOf(ctx, path, v);
  const disabled = ctx.disabled;

  switch (field.kind) {
    case "number":
      return (
        <NumberInput
          label={field.label}
          labelNode={labelNode}
          value={typeof shown === "number" ? shown : undefined}
          placeholder={!isSet}
          min={field.min}
          max={field.max}
          step={field.step}
          disabled={disabled}
          onCommit={commit}
        />
      );
    case "scale":
      if (shown !== null && typeof shown === "object") {
        return (
          <div className={styles.pair}>
            <FieldView field={{ ...field, label: `${field.label} X`, kind: "number", path: [...field.path, "x"] }} ctx={ctx} base={base} />
            <FieldView field={{ ...field, label: "Y", kind: "number", path: [...field.path, "y"] }} ctx={ctx} base={base} />
          </div>
        );
      }
      return <FieldView field={{ ...field, kind: "number" }} ctx={ctx} base={base} current={given} />;
    case "toggle":
      return <ToggleInput labelNode={labelNode} checked={shown === true} disabled={disabled} onCommit={commit} />;
    case "select":
      return (
        <SelectInput
          labelNode={labelNode}
          value={shown === undefined ? undefined : String(shown)}
          options={field.options!}
          placeholder={!isSet}
          disabled={disabled}
          onCommit={(v) => commit(/^\d+$/.test(v) ? Number(v) : v)}
        />
      );
    case "color":
      if (shown instanceof Gradient || shown instanceof Pattern) {
        return (
          <div className={styles.field}>
            {labelNode}
            <span className={styles.readout}>{shown instanceof Gradient ? "Gradient" : "Pattern"}</span>
          </div>
        );
      }
      return (
        <ColorInput
          labelNode={labelNode}
          value={typeof shown === "string" ? shown : undefined}
          placeholder={!isSet}
          disabled={disabled}
          onCommit={commit}
        />
      );
    case "unit":
      return (
        <UnitInput
          labelNode={labelNode}
          value={isSet ? value : current}
          placeholder={!isSet}
          units={field.units ?? ["px"]}
          context={{
            pixels: pixelsFor(ctx, path, current),
            base: field.axis === "y" ? ctx.canvas.height : ctx.canvas.width,
            ids: ctx.ids,
            linkType: field.axis === "y" ? "height" : "width",
          }}
          disabled={disabled}
          onCommit={commit}
        />
      );
    case "numbers":
    case "sides":
      return (
        <NumbersInput
          labelNode={labelNode}
          value={shown}
          placeholder={!isSet}
          disabled={disabled}
          single={field.kind === "sides"}
          onCommit={commit}
        />
      );
    default:
      if (path[0] === "path2D" && shown !== undefined && typeof shown !== "string") {
        return (
          <div className={styles.field}>
            {labelNode}
            <span className={styles.readout}>Built in the code</span>
          </div>
        );
      }
      return (
        <TextInput
          labelNode={labelNode}
          value={typeof shown === "string" ? shown : shown === undefined || shown === null ? "" : String(shown)}
          placeholder={!isSet}
          disabled={disabled}
          multiline={field.kind === "textarea"}
          suggestions={field.kind === "font" ? FONTS : undefined}
          onCommit={commit}
        />
      );
  }
}

/** Fields in order, two `half` fields side by side. */
export function Fields({
  fields,
  ctx,
  base,
  current,
}: {
  fields: FieldDef[];
  ctx: EditContext;
  base?: string[];
  /** The value of the whole object the fields are in, as drawn. */
  current?: Record<string, unknown>;
}) {
  const rows: FieldDef[][] = [];
  for (const field of fields) {
    const last = rows[rows.length - 1];
    if (field.half && last && last.length === 1 && last[0].half) last.push(field);
    else rows.push([field]);
  }
  const view = (field: FieldDef) => (
    <FieldView
      key={field.path.join(".")}
      field={field}
      ctx={ctx}
      base={base}
      current={current ? readValue(current, field.path) : undefined}
    />
  );
  return (
    <>
      {rows.map((row) =>
        row.length === 2 ? (
          <div key={row[0].path.join(".")} className={styles.pair}>
            {row.map(view)}
          </div>
        ) : (
          view(row[0])
        ),
      )}
    </>
  );
}

interface HeadAction {
  label: string;
  title: string;
  onClick(): void;
  disabled: boolean;
}

function isHeadAction(action: unknown): action is HeadAction {
  return typeof action === "object" && action !== null && "onClick" in action && "label" in action;
}

/** What a literal holds, `undefined` for anything else. */
function literalOf(state: { kind: string; value?: unknown }): unknown {
  return state.kind === "literal" ? state.value : undefined;
}

function SectionHead({
  title,
  action,
}: {
  title: string;
  action?: HeadAction | React.ReactElement | false | null;
}) {
  return (
    <div className={styles.sectionHead}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {isHeadAction(action) ? (
        <button
          type="button"
          className={styles.iconButton}
          title={action.title}
          disabled={action.disabled}
          onClick={action.onClick}
        >
          {action.label}
        </button>
      ) : (
        action
      )}
    </div>
  );
}

/** A section of the registry: its fields, or its own editor. */
export function SectionView({ section, ctx }: { section: Section; ctx: EditContext }) {
  const custom = section.custom;
  if (custom) {
    switch (custom.kind) {
      case "fill":
        return <FillEditor ctx={ctx} path={custom.path} title={custom.title} />;
      case "stroke":
        return <StrokeEditor ctx={ctx} shape={custom.shape} />;
      case "effects":
        return <EffectsEditor ctx={ctx} />;
      case "points":
        return <PointsEditor ctx={ctx} title={section.title} />;
      case "substrings":
        return <SubstringsEditor ctx={ctx} title={section.title} />;
    }
  }
  const optional = section.optional;
  const present = optional ? ctx.model.describe(ctx.element, optional.path).kind !== "absent" : true;
  return (
    <section className={styles.section}>
      <SectionHead
        title={section.title}
        action={
          optional && {
            label: present ? "−" : "+",
            title: present ? `Remove ${section.title.toLowerCase()}` : `Add ${section.title.toLowerCase()}`,
            disabled: ctx.disabled,
            onClick: () => setOf(ctx, optional.path, present ? REMOVE : optional.create),
          }
        }
      />
      {present && section.fields && <Fields fields={section.fields} ctx={ctx} />}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Fill: a colour, a gradient or a pattern
// ---------------------------------------------------------------------------------------------

type FillMode = "solid" | "gradient" | "pattern";

function centre(ctx: EditContext) {
  const b = ctx.box ?? { x: 0, y: 0, width: ctx.canvas.width, height: ctx.canvas.height };
  return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), r: Math.round(Math.max(b.width, b.height) / 2) };
}

/** A gradient of the type with the stops kept, and points that cover the layer. */
function makeGradient(ctx: EditContext, type: string, stops: Gradient["stops"], angle = 0): CodeValue {
  const c = centre(ctx);
  const points =
    type === "radial"
      ? [
          { x: c.x, y: c.y, r: 0 },
          { x: c.x, y: c.y, r: c.r },
        ]
      : type === "conic"
        ? [{ x: c.x, y: c.y }]
        : [];
  return toCodeValue(new Gradient({ props: { type: type as "linear", points, stops, angle } }));
}

export function FillEditor({ ctx, path, title }: { ctx: EditContext; path: string[]; title: string }) {
  const state = ctx.model.describe(ctx.element, path);
  const drawnValue = readValue(ctx.layer.props, path);
  // A pattern of layers is not a literal, but its fields are written in the code.
  if (state.kind === "expression" && !(drawnValue instanceof Pattern)) {
    return (
      <section className={styles.section}>
        <SectionHead title={title} />
        <LockedValue label="Value" state={state} onReveal={ctx.reveal} />
      </section>
    );
  }
  const value = state.kind === "literal" ? state.value : drawnValue;
  const mode: FillMode = value instanceof Gradient ? "gradient" : value instanceof Pattern ? "pattern" : "solid";
  const solid = typeof value === "string" ? value : undefined;
  const set = (v: CodeValue) => setOf(ctx, path, v);

  const switchTo = (next: FillMode) => {
    if (next === mode) return;
    if (next === "solid") {
      set(value instanceof Gradient ? (value.stops[0]?.color as string) ?? "#ffffff" : "#ffffff");
    } else if (next === "gradient") {
      set(
        makeGradient(ctx, "linear", [
          { offset: 0, color: (solid ?? "#ffffff") as never },
          { offset: 1, color: "#000000" },
        ]),
      );
    } else {
      set(toCodeValue(new Pattern({ props: { type: "repeat", src: "/example/stars.png" } })));
    }
  };

  return (
    <section className={styles.section}>
      <SectionHead
        title={title}
        action={
          <span className={styles.segmented}>
            {(["solid", "gradient", "pattern"] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={ctx.disabled}
                className={m === mode ? styles.segmentActive : styles.segment}
                onClick={() => switchTo(m)}
              >
                {m === "solid" ? "Solid" : m === "gradient" ? "Gradient" : "Pattern"}
              </button>
            ))}
          </span>
        }
      />
      {mode === "solid" && (
        <div className={styles.field}>
          <FieldLabel label="Color" traced={state.kind === "literal" && state.traced} />
          <ColorBox value={solid} placeholder={state.kind !== "literal"} disabled={ctx.disabled} onCommit={set} />
        </div>
      )}
      {mode === "gradient" && <GradientFields ctx={ctx} path={path} gradient={value as Gradient} />}
      {mode === "pattern" && <PatternFields ctx={ctx} path={path} pattern={value as Pattern} />}
    </section>
  );
}

/** A tile of layers a new pattern scene starts with. */
const NEW_TILE = new RawCode(
  `{ width: 20, height: 20, layers: (<Group><Morph color="#94a3b8" size={{ width: 10, height: 10 }} position={{ x: 0, y: 0 }} centring="none" /></Group>) }`,
  [
    { name: "Group", from: "@nmmty/adapter-react" },
    { name: "Morph", from: "@nmmty/adapter-react" },
  ],
);

function PatternFields({ ctx, path, pattern }: { ctx: EditContext; path: string[]; pattern: Pattern }) {
  const scene = isPatternScene(pattern.src);
  const repeat: FieldDef = {
    label: "Repeat",
    path: ["type"],
    kind: "select",
    options: ["repeat", "repeat-x", "repeat-y", "no-repeat"],
    fallback: "repeat",
  };
  return (
    <>
      <div className={styles.field}>
        <FieldLabel label="Tile" />
        <span className={styles.segmented}>
          <button
            type="button"
            disabled={ctx.disabled}
            className={scene ? styles.segment : styles.segmentActive}
            onClick={() => scene && setOf(ctx, [...path, "src"], "/example/stars.png")}
          >
            Image
          </button>
          <button
            type="button"
            disabled={ctx.disabled}
            className={scene ? styles.segmentActive : styles.segment}
            onClick={() => !scene && setOf(ctx, [...path, "src"], NEW_TILE)}
          >
            Layers
          </button>
        </span>
      </div>
      {scene ? (
        <>
          <Fields
            ctx={ctx}
            base={path}
            fields={[
              repeat,
              { label: "Tile W", path: ["src", "width"], kind: "number", min: 1, half: true },
              { label: "Tile H", path: ["src", "height"], kind: "number", min: 1, half: true },
            ]}
          />
          <button type="button" className={styles.wideButton} disabled={!ctx.openPattern} onClick={() => ctx.openPattern?.()}>
            Edit the tile
          </button>
          <p className={styles.hint}>Or double-click the layer on the canvas. Esc goes back.</p>
        </>
      ) : (
        <Fields ctx={ctx} base={path} fields={[repeat, { label: "Image URL", path: ["src"], kind: "text" }]} />
      )}
    </>
  );
}

function GradientFields({ ctx, path, gradient }: { ctx: EditContext; path: string[]; gradient: Gradient }) {
  const type = String(gradient.type);
  const byAngle = type === "conic" || (type === "linear" && gradient.points.length < 2);
  const points = ctx.model.items(ctx.element, [...path, "points"]);
  const stops = ctx.model.items(ctx.element, [...path, "stops"]);
  const current = gradient as unknown as Record<string, unknown>;
  return (
    <>
      <div className={styles.field}>
        <FieldLabel label="Type" />
        <select
          className={styles.input}
          value={type}
          disabled={ctx.disabled}
          onChange={(e) => setOf(ctx, path, makeGradient(ctx, e.target.value, gradient.stops, gradient.angle ?? 0))}
        >
          {["linear", "radial", "conic"].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      {byAngle && (
        <Fields
          ctx={ctx}
          base={path}
          current={current}
          fields={[{ label: "Angle°", path: ["angle"], kind: "number", fallback: 0 }]}
        />
      )}
      {points.kind === "expression" && <LockedValue label="Points" state={points} onReveal={ctx.reveal} />}
      {points.kind === "items" &&
        !points.single &&
        points.items.map((item, i) => (
          <Fragment key={item.path.join(".")}>
            <div className={styles.subhead}>{type === "radial" ? (i === 0 ? "Inner circle" : "Outer circle") : i === 0 ? "Centre / start" : "End"}</div>
            <Fields
              ctx={ctx}
              current={item.state.kind === "literal" ? (literalOf(item.state) as Record<string, unknown>) : undefined}
              base={item.path}
              fields={[
                { label: "X", path: ["x"], kind: "unit", units: ["px", "%"], axis: "x", half: true },
                { label: "Y", path: ["y"], kind: "unit", units: ["px", "%"], axis: "y", half: true },
                ...(type === "radial" ? [{ label: "Radius", path: ["r"], kind: "number", min: 0 } satisfies FieldDef] : []),
              ]}
            />
          </Fragment>
        ))}
      <div className={styles.subhead}>
        Stops
        <button
          type="button"
          className={styles.iconButton}
          title="Add a stop"
          disabled={ctx.disabled || stops.kind === "expression"}
          onClick={() => insertItem(ctx, [...path, "stops"], { offset: 1, color: "#ffffff" })}
        >
          +
        </button>
      </div>
      {stops.kind === "expression" && <LockedValue label="Stops" state={stops} onReveal={ctx.reveal} />}
      {stops.kind === "items" &&
        stops.items.map((item) =>
          item.state.kind === "expression" ? (
            <LockedValue key={item.path.join(".")} label="Stop" state={item.state} onReveal={ctx.reveal} />
          ) : (
            <StopRow key={item.path.join(".")} ctx={ctx} item={item} onRemove={() => removeItem(ctx, [...path, "stops"], item, stops.single)} />
          ),
        )}
    </>
  );
}

function StopRow({ ctx, item, onRemove }: { ctx: EditContext; item: ItemState; onRemove(): void }) {
  const offset = ctx.model.describe(ctx.element, [...item.path, "offset"]);
  const color = ctx.model.describe(ctx.element, [...item.path, "color"]);
  return (
    <div className={styles.stopRow}>
      {offset.kind === "expression" ? (
        <LockedValue label="" state={offset} onReveal={ctx.reveal} />
      ) : (
        <NumberBox
          value={offset.kind === "literal" ? (offset.value as number) : undefined}
          min={0}
          max={1}
          step={0.05}
          disabled={ctx.disabled}
          title="Offset, from 0 to 1"
          onCommit={(v) => setOf(ctx, [...item.path, "offset"], v)}
        />
      )}
      {color.kind === "expression" ? (
        <LockedValue label="" state={color} onReveal={ctx.reveal} />
      ) : (
        <ColorBox
          value={color.kind === "literal" ? String(color.value) : undefined}
          placeholder={false}
          disabled={ctx.disabled}
          onCommit={(v) => setOf(ctx, [...item.path, "color"], v)}
        />
      )}
      <button type="button" className={styles.iconButton} title="Remove the stop" disabled={ctx.disabled} onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Lists: strokes, effects, control points, coloured ranges
// ---------------------------------------------------------------------------------------------

function Card({
  title,
  onRemove,
  disabled,
  children,
}: {
  title: string;
  onRemove?: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <span>{title}</span>
        {onRemove && (
          <button type="button" className={styles.iconButton} title={`Remove ${title.toLowerCase()}`} disabled={disabled} onClick={onRemove}>
            ×
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function StrokeEditor({ ctx, shape }: { ctx: EditContext; shape: boolean }) {
  const path = ["stroke"];
  const items = ctx.model.items(ctx.element, path);
  const fields = strokeFields(shape);
  const add = () => {
    const value = shape ? { width: 2, color: "#ffffff" } : { width: 2 };
    if (items.kind === "absent") setOf(ctx, path, value);
    else insertItem(ctx, path, value);
  };
  const canAdd = items.kind === "absent" || (shape && items.kind === "items");
  return (
    <section className={styles.section}>
      <SectionHead
        title="Stroke"
        action={canAdd && { label: "+", title: "Add a stroke", disabled: ctx.disabled, onClick: add }}
      />
      {items.kind === "expression" && <LockedValue label="Stroke" state={items} onReveal={ctx.reveal} />}
      {items.kind === "items" &&
        items.items.map((item, i) =>
          item.state.kind === "expression" ? (
            <LockedValue key={item.path.join(".")} label="Stroke" state={item.state} onReveal={ctx.reveal} />
          ) : (
            <Card
              key={item.path.join(".")}
              title={items.items.length > 1 ? `Stroke ${i + 1}` : "Stroke"}
              disabled={ctx.disabled}
              onRemove={() => removeItem(ctx, path, item, items.single)}
            >
              <Fields
                fields={fields}
                ctx={ctx}
                base={item.path}
                current={item.state.kind === "literal" ? (literalOf(item.state) as Record<string, unknown>) : undefined}
              />
            </Card>
          ),
        )}
      {shape && items.kind === "items" && (
        <p className={styles.hint}>Without a colour, the layer is outlined in its own colour instead of filled.</p>
      )}
    </section>
  );
}

const EFFECT_NAMES: Record<string, string> = {
  backdropBlur: "Backdrop blur",
  tint: "Tint",
  noise: "Noise",
  glow: "Glow",
  innerShadow: "Inner shadow",
  acrylic: "Acrylic",
  frostedGlass: "Frosted glass",
};

function EffectsEditor({ ctx }: { ctx: EditContext }) {
  const path = ["effects"];
  const items = ctx.model.items(ctx.element, path);
  const add = (index: number) => {
    const spec = NEW_EFFECTS[index];
    insertItem(ctx, path, helperCall(spec.helper, spec.fields), spec.helper === "acrylic" || spec.helper === "frostedGlass");
  };
  return (
    <section className={styles.section}>
      <SectionHead
        title="Effects"
        action={
          <select
            className={styles.addSelect}
            value=""
            disabled={ctx.disabled || items.kind === "expression"}
            aria-label="Add an effect"
            onChange={(e) => e.target.value !== "" && add(Number(e.target.value))}
          >
            <option value="">+ Add</option>
            {NEW_EFFECTS.map((spec, i) => (
              <option key={spec.helper} value={i}>
                {spec.label}
              </option>
            ))}
          </select>
        }
      />
      {items.kind === "expression" && <LockedValue label="Effects" state={items} onReveal={ctx.reveal} />}
      {items.kind === "items" &&
        items.items.map((item) => {
          const value = item.state.kind === "literal" ? item.state.value : undefined;
          const type =
            item.helper ??
            (value && typeof value === "object" && !Array.isArray(value) ? String((value as { type?: unknown }).type) : null);
          const own = type ? EFFECT_FIELDS[type] : undefined;
          const preset = item.helper === "acrylic" || item.helper === "frostedGlass";
          const remove = () => removeItem(ctx, path, item, items.single);
          if (item.state.kind === "expression" || !own) {
            return (
              <Card key={item.path.join(".")} title={type ? (EFFECT_NAMES[type] ?? type) : "Effect"} disabled={ctx.disabled} onRemove={remove}>
                {item.state.kind === "expression" ? (
                  <LockedValue label="Code" state={item.state} onReveal={ctx.reveal} />
                ) : (
                  <p className={styles.hint}>A custom effect: edit its options in the code.</p>
                )}
              </Card>
            );
          }
          const fields = preset ? own : [...own, ...EFFECT_BASE.filter((b) => !own.some((f) => f.path[0] === b.path[0]))];
          return (
            <Card key={item.path.join(".")} title={EFFECT_NAMES[type!] ?? type!} disabled={ctx.disabled} onRemove={remove}>
              <Fields
                fields={fields}
                ctx={ctx}
                base={item.path}
                current={preset ? {} : (value as Record<string, unknown>)}
              />
            </Card>
          );
        })}
      {items.kind === "items" && items.items.some((i) => i.helper === "acrylic" || i.helper === "frostedGlass") && (
        <p className={styles.hint}>A preset is several effects: its options set them all.</p>
      )}
    </section>
  );
}

function PointsEditor({ ctx, title }: { ctx: EditContext; title: string }) {
  const items = ctx.model.items(ctx.element, ["controlPoints"]);
  return (
    <section className={styles.section}>
      <SectionHead title={title} />
      {items.kind === "expression" && <LockedValue label="Points" state={items} onReveal={ctx.reveal} />}
      {items.kind === "items" &&
        !items.single &&
        items.items.map((item, i) =>
          item.state.kind === "expression" ? (
            <LockedValue key={item.path.join(".")} label={`Point ${i + 1}`} state={item.state} onReveal={ctx.reveal} />
          ) : (
            <Fields
              key={item.path.join(".")}
              ctx={ctx}
              base={item.path}
              current={literalOf(item.state) as Record<string, unknown>}
              fields={[
                { label: `${i + 1} · X`, path: ["x"], kind: "unit", units: ["px", "%"], axis: "x", half: true },
                { label: "Y", path: ["y"], kind: "unit", units: ["px", "%"], axis: "y", half: true },
              ]}
            />
          ),
        )}
    </section>
  );
}

function SubstringsEditor({ ctx, title }: { ctx: EditContext; title: string }) {
  const path = ["subStringColors"];
  const items = ctx.model.items(ctx.element, path);
  const text = String(readValue(ctx.layer.props, ["text"]) ?? "");
  return (
    <section className={styles.section}>
      <SectionHead
        title={title}
        action={
          items.kind !== "expression" && {
            label: "+",
            title: "Colour a range of the text",
            disabled: ctx.disabled,
            onClick: () => insertItem(ctx, path, { start: 0, end: Math.min(5, text.length || 5), color: "#f43f5e" }),
          }
        }
      />
      {items.kind === "expression" && <LockedValue label="Ranges" state={items} onReveal={ctx.reveal} />}
      {items.kind === "items" &&
        items.items.map((item) =>
          item.state.kind === "expression" ? (
            <LockedValue key={item.path.join(".")} label="Range" state={item.state} onReveal={ctx.reveal} />
          ) : (
            <Card
              key={item.path.join(".")}
              title={`“${text.slice(Number((literalOf(item.state) as { start?: number }).start ?? 0), Number((literalOf(item.state) as { end?: number }).end ?? 0))}”`}
              disabled={ctx.disabled}
              onRemove={() => removeItem(ctx, path, item, items.single)}
            >
              <Fields
                ctx={ctx}
                base={item.path}
                current={literalOf(item.state) as Record<string, unknown>}
                fields={[
                  { label: "From", path: ["start"], kind: "number", min: 0, half: true },
                  { label: "To", path: ["end"], kind: "number", min: 0, half: true },
                  { label: "Color", path: ["color"], kind: "color" },
                ]}
              />
            </Card>
          ),
        )}
    </section>
  );
}
