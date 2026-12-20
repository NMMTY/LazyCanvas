import type { CodeValue, Unit } from "@nmmty/editor-core";

/** How a prop is edited in the inspector. */
export type FieldKind =
  | "number"
  | "text"
  | "textarea"
  | "font"
  | "color"
  | "select"
  | "toggle"
  | "unit"
  /** A list of numbers, such as a dash pattern. */
  | "numbers"
  /** One number or a list, such as padding (`8` or `[8, 16]`). */
  | "sides"
  /** One number or `{ x, y }`, such as a scale. */
  | "scale";

export interface FieldDef {
  label: string;
  path: string[];
  kind: FieldKind;
  options?: readonly string[];
  /** The units a `unit` field offers. */
  units?: readonly Unit[];
  /** What 100% of a `unit` field is: the width or the height of the canvas. */
  axis?: "x" | "y";
  min?: number;
  max?: number;
  step?: number;
  /** Shown when the prop is not set and the layer has no value for it either. */
  fallback?: unknown;
  /** Half the width of the inspector, next to another half field. */
  half?: boolean;
}

/** An editor of its own for a part of a layer. */
export type Custom =
  | { kind: "fill"; path: string[]; title: string }
  | { kind: "stroke"; shape: boolean }
  | { kind: "effects" }
  | { kind: "points"; count: number }
  | { kind: "substrings" };

export interface Section {
  title: string;
  fields?: FieldDef[];
  custom?: Custom;
  /** A section for an optional prop: added with `create`, removed whole. */
  optional?: { path: string[]; create: CodeValue };
}

export const WEIGHTS = ["100", "200", "300", "400", "500", "600", "700", "800", "900", "950"] as const;

/**
 * Fonts every system has, Geist (bundled with LazyCanvas for Node.js), and a few Google Fonts. Any
 * other family is fetched from Google Fonts by name.
 */
export const FONTS = [
  "Geist",
  "sans-serif",
  "serif",
  "monospace",
  "Arial",
  "Helvetica",
  "Verdana",
  "Tahoma",
  "Trebuchet MS",
  "Georgia",
  "Times New Roman",
  "Courier New",
  "Inter",
  "Roboto",
  "Montserrat",
  "Poppins",
  "Playfair Display",
  "Pangolin",
] as const;

const BLENDS = [
  "source-over",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
  "lighter",
  "xor",
  "copy",
  "source-in",
  "source-out",
  "source-atop",
  "destination-over",
  "destination-in",
  "destination-out",
  "destination-atop",
] as const;

const CENTRINGS = [
  "center",
  "center-top",
  "center-bottom",
  "start",
  "start-top",
  "start-bottom",
  "end",
  "end-top",
  "end-bottom",
  "none",
] as const;

/** Lengths on the canvas. */
export const LENGTH: readonly Unit[] = ["px", "%", "vw", "vh", "vmin", "vmax", "link"];
/** Lengths the flex layout reads. */
const FLEX_LENGTH: readonly Unit[] = ["px", "%", "auto"];

export const EFFECT_FIELDS: Record<string, FieldDef[]> = {
  backdropBlur: [
    { label: "Radius", path: ["radius"], kind: "number", min: 0 },
    { label: "Saturate %", path: ["saturate"], kind: "number", min: 0 },
    { label: "Brightness %", path: ["brightness"], kind: "number", min: 0 },
  ],
  tint: [{ label: "Color", path: ["color"], kind: "color" }],
  noise: [
    { label: "Amount", path: ["opacity"], kind: "number", min: 0, max: 1, step: 0.01 },
    { label: "Grain", path: ["size"], kind: "number", min: 1, fallback: 1 },
    { label: "Seed", path: ["seed"], kind: "number", fallback: 1 },
  ],
  glow: [
    { label: "Color", path: ["color"], kind: "color" },
    { label: "Blur", path: ["blur"], kind: "number", min: 0 },
    { label: "Spread", path: ["spread"], kind: "number", min: 0, fallback: 0 },
    { label: "Strength", path: ["strength"], kind: "number", min: 1, fallback: 1 },
  ],
  innerShadow: [
    { label: "Color", path: ["color"], kind: "color" },
    { label: "Blur", path: ["blur"], kind: "number", min: 0 },
    { label: "Offset X", path: ["offsetX"], kind: "number", fallback: 0 },
    { label: "Offset Y", path: ["offsetY"], kind: "number", fallback: 0 },
  ],
  acrylic: [
    { label: "Tint", path: ["color"], kind: "color", fallback: "rgba(255, 255, 255, 0.16)" },
    { label: "Blur", path: ["blur"], kind: "number", min: 0, fallback: 30 },
    { label: "Saturate %", path: ["saturate"], kind: "number", min: 0, fallback: 160 },
    { label: "Noise", path: ["noise"], kind: "number", min: 0, max: 1, step: 0.01, fallback: 0.05 },
  ],
  frostedGlass: [
    { label: "Tint", path: ["color"], kind: "color", fallback: "rgba(255, 255, 255, 0.1)" },
    { label: "Blur", path: ["blur"], kind: "number", min: 0, fallback: 14 },
    { label: "Saturate %", path: ["saturate"], kind: "number", min: 0, fallback: 120 },
    { label: "Noise", path: ["noise"], kind: "number", min: 0, max: 1, step: 0.01, fallback: 0.03 },
  ],
};

/** Fields every single effect has. */
export const EFFECT_BASE: FieldDef[] = [
  { label: "Opacity", path: ["opacity"], kind: "number", min: 0, max: 1, step: 0.05, fallback: 1 },
  { label: "Blend", path: ["blend"], kind: "select", options: BLENDS },
];

/** The effects the "+" of the effects section adds, with the fields a new one starts with. */
export const NEW_EFFECTS: Array<{ label: string; helper: string; fields: Record<string, CodeValue> }> = [
  { label: "Drop glow", helper: "glow", fields: { color: "#ffffff", blur: 16 } },
  { label: "Inner shadow", helper: "innerShadow", fields: { color: "rgba(0, 0, 0, 0.5)", blur: 8, offsetY: 2 } },
  { label: "Backdrop blur", helper: "backdropBlur", fields: { radius: 20 } },
  { label: "Tint", helper: "tint", fields: { color: "rgba(255, 255, 255, 0.16)" } },
  { label: "Noise", helper: "noise", fields: { opacity: 0.05 } },
  { label: "Acrylic (preset)", helper: "acrylic", fields: {} },
  { label: "Frosted glass (preset)", helper: "frostedGlass", fields: {} },
];

const layer: Section = {
  title: "Layer",
  fields: [
    { label: "Opacity", path: ["opacity"], kind: "number", min: 0, max: 1, step: 0.05, fallback: 1 },
    { label: "Visible", path: ["visible"], kind: "toggle", fallback: true },
    { label: "Id", path: ["id"], kind: "text" },
    { label: "Z index", path: ["zIndex"], kind: "number", step: 1 },
    { label: "Blend", path: ["globalComposite"], kind: "select", options: BLENDS },
    { label: "Filter", path: ["filter"], kind: "text" },
    { label: "Cache", path: ["cache"], kind: "toggle", fallback: false },
  ],
};

const centring: FieldDef = {
  label: "Anchor",
  path: ["centring"],
  kind: "select",
  options: CENTRINGS,
  fallback: "center",
};

const shadow: Section = {
  title: "Shadow",
  optional: { path: ["shadow"], create: { color: "rgba(0, 0, 0, 0.5)", blur: 16, offsetX: 0, offsetY: 6 } },

  fields: [
    { label: "Color", path: ["shadow", "color"], kind: "color" },
    { label: "Blur", path: ["shadow", "blur"], kind: "number", min: 0, half: true },
    { label: "X", path: ["shadow", "offsetX"], kind: "number", fallback: 0, half: true },
    { label: "Y", path: ["shadow", "offsetY"], kind: "number", fallback: 0, half: true },
  ],
};

const transform: Section = {
  title: "Transform",
  optional: { path: ["transform"], create: { rotate: 0 } },
  fields: [
    { label: "Rotate°", path: ["transform", "rotate"], kind: "number", fallback: 0 },
    { label: "Scale", path: ["transform", "scale"], kind: "scale", step: 0.05, fallback: 1 },
    { label: "Move X", path: ["transform", "translate", "x"], kind: "number", fallback: 0, half: true },
    { label: "Move Y", path: ["transform", "translate", "y"], kind: "number", fallback: 0, half: true },
    { label: "Skew X°", path: ["transform", "skew", "x"], kind: "number", fallback: 0, half: true },
    { label: "Skew Y°", path: ["transform", "skew", "y"], kind: "number", fallback: 0, half: true },
    {
      label: "Origin",
      path: ["transform", "origin"],
      kind: "select",
      options: ["center", "top-left", "top", "top-right", "left", "right", "bottom-left", "bottom", "bottom-right"],
    },
  ],
};

/** How a layer sits in the flex layout of its parent. */
const flexItem: Section = {
  title: "In auto layout",
  fields: [
    { label: "Width", path: ["layout", "width"], kind: "unit", units: FLEX_LENGTH, axis: "x" },
    { label: "Height", path: ["layout", "height"], kind: "unit", units: FLEX_LENGTH, axis: "y" },
    { label: "Grow", path: ["layout", "flexGrow"], kind: "number", min: 0, fallback: 0, half: true },
    { label: "Shrink", path: ["layout", "flexShrink"], kind: "number", min: 0, fallback: 0, half: true },
    { label: "Basis", path: ["layout", "flexBasis"], kind: "unit", units: FLEX_LENGTH, axis: "x" },
    { label: "Margin", path: ["layout", "margin"], kind: "sides", fallback: 0 },
    {
      label: "Position",
      path: ["layout", "position"],
      kind: "select",
      options: ["relative", "absolute"],
      fallback: "relative",
    },
    { label: "Top", path: ["layout", "top"], kind: "number", half: true },
    { label: "Left", path: ["layout", "left"], kind: "number", half: true },
    { label: "Bottom", path: ["layout", "bottom"], kind: "number", half: true },
    { label: "Right", path: ["layout", "right"], kind: "number", half: true },
  ],
};

/** How a layer lays out the layers inside it. */
const flexContainer: Section = {
  title: "Auto layout",
  fields: [
    {
      label: "Direction",
      path: ["layout", "flexDirection"],
      kind: "select",
      options: ["column", "row", "column-reverse", "row-reverse"],
      fallback: "column",
    },
    {
      label: "Justify",
      path: ["layout", "justifyContent"],
      kind: "select",
      options: ["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"],
      fallback: "flex-start",
    },
    {
      label: "Align",
      path: ["layout", "alignItems"],
      kind: "select",
      options: ["flex-start", "center", "flex-end", "stretch", "baseline"],
      fallback: "stretch",
    },
    { label: "Gap", path: ["layout", "gap"], kind: "number", min: 0, fallback: 0 },
    { label: "Padding", path: ["layout", "padding"], kind: "sides", fallback: 0 },
  ],
};

const radius: Section = {
  title: "Corners",

  fields: [
    { label: "All", path: ["size", "radius", "all"], kind: "unit", units: ["px", "%"], axis: "x", fallback: 0 },
    { label: "↖", path: ["size", "radius", "leftTop"], kind: "unit", units: ["px", "%"], axis: "x", half: true },
    { label: "↗", path: ["size", "radius", "rightTop"], kind: "unit", units: ["px", "%"], axis: "x", half: true },
    { label: "↙", path: ["size", "radius", "leftBottom"], kind: "unit", units: ["px", "%"], axis: "x", half: true },
    { label: "↘", path: ["size", "radius", "rightBottom"], kind: "unit", units: ["px", "%"], axis: "x", half: true },
  ],
};

const fill = (title = "Fill"): Section => ({ title, custom: { kind: "fill", path: ["color"], title } });
const shapeStroke: Section = { title: "Stroke", custom: { kind: "stroke", shape: true } };
const lineStroke: Section = { title: "Stroke", custom: { kind: "stroke", shape: false } };
const effects: Section = { title: "Effects", custom: { kind: "effects" } };

/** Where the layer sits in its parent and what it holds. */
export interface LayerPlace {
  /**
   * Its parent's flex layout places it (the scene lays out the top-level layers itself; a layer
   * with a `position` and no `layout` is placed by hand).
   */
  flowItem: boolean;
  /** It lays out layers inside it. */
  container: boolean;
}

/** The sections of the inspector for a layer, by its type (`morph`, `text`, …). */
export function sectionsFor(type: string, place: LayerPlace): Section[] {
  const layout = [...(place.container ? [flexContainer] : []), ...(place.flowItem ? [flexItem] : [])];
  const tail = [shadow, transform, layer];
  switch (type) {
    case "morph":
      return [fill(), radius, shapeStroke, effects, ...layout, { title: "Anchor", fields: [centring] }, ...tail];
    case "text":
      return [
        {
          title: "Text",
          fields: [
            { label: "Text", path: ["text"], kind: "textarea" },
            { label: "Font", path: ["font", "family"], kind: "font" },
            { label: "Size", path: ["font", "size"], kind: "number", min: 1, half: true },
            { label: "Weight", path: ["font", "weight"], kind: "select", options: WEIGHTS, half: true },
            {
              label: "Align",
              path: ["align"],
              kind: "select",
              options: ["left", "center", "right", "start", "end"],
              fallback: "left",
            },
            {
              label: "Baseline",
              path: ["baseline"],
              kind: "select",
              options: ["top", "hanging", "middle", "alphabetic", "ideographic", "bottom"],
              fallback: "alphabetic",
            },
            {
              label: "Direction",
              path: ["direction"],
              kind: "select",
              options: ["ltr", "rtl", "ttb", "btt", "inherit"],
              fallback: "inherit",
            },
            { label: "Letter sp.", path: ["letterSpacing"], kind: "number", fallback: 0, half: true },
            { label: "Word sp.", path: ["wordSpacing"], kind: "number", fallback: 0, half: true },
          ],
        },
        fill("Color"),
        {
          title: "Wrapping",
          optional: { path: ["multiline"], create: { enabled: true } },
          fields: [
            { label: "Wrap", path: ["multiline", "enabled"], kind: "toggle", fallback: false },
            { label: "Line gap", path: ["multiline", "spacing"], kind: "number", min: 0 },
            { label: "Box W", path: ["size", "width"], kind: "unit", units: LENGTH, axis: "x" },
            { label: "Box H", path: ["size", "height"], kind: "unit", units: LENGTH, axis: "y" },
          ],
        },
        {
          title: "Vertical text",
          optional: { path: ["vertical"], create: { mode: "ideographs" } },
          fields: [
            { label: "Mode", path: ["vertical", "mode"], kind: "select", options: ["words", "ideographs"] },
            { label: "Columns", path: ["vertical", "columns"], kind: "select", options: ["rl", "lr"], fallback: "rl" },
            { label: "Gap", path: ["vertical", "gap"], kind: "number", min: 0 },
          ],
        },
        { title: "Coloured ranges", custom: { kind: "substrings" } },
        shapeStroke,
        effects,
        ...layout,
        { title: "Anchor", fields: [centring] },
        ...tail,
      ];
    case "image":
      return [
        {
          title: "Image",
          fields: [
            { label: "URL", path: ["src"], kind: "text" },
            { label: "Downscale", path: ["downscale"], kind: "toggle", fallback: true },
          ],
        },
        radius,
        shapeStroke,
        effects,
        ...layout,
        { title: "Anchor", fields: [centring] },
        ...tail,
      ];
    case "polygon":
      return [
        {
          title: "Polygon",
          fields: [
            { label: "Sides", path: ["size", "count"], kind: "number", min: 3, step: 1 },
            { label: "Radius", path: ["size", "radius"], kind: "number", min: 0 },
          ],
        },
        fill(),
        shapeStroke,
        effects,
        ...layout,
        { title: "Anchor", fields: [centring] },
        ...tail,
      ];
    case "line":
      return [
        fill("Color"),
        { title: "Shape", fields: [{ label: "Filled", path: ["filled"], kind: "toggle", fallback: false }] },
        lineStroke,
        ...tail,
      ];
    case "bezierCurve":
      return [{ title: "Control points", custom: { kind: "points", count: 2 } }, fill("Color"), lineStroke, ...tail];
    case "quadraticCurve":
      return [
        { title: "Control point", custom: { kind: "points", count: 1 } },
        fill("Color"),
        { title: "Shape", fields: [{ label: "Filled", path: ["filled"], kind: "toggle", fallback: false }] },
        lineStroke,
        ...tail,
      ];
    case "path":
      return [
        {
          title: "Path",
          fields: [
            { label: "SVG path", path: ["path2D"], kind: "textarea" },
            { label: "Clip", path: ["clipPath"], kind: "toggle", fallback: false },
          ],
        },
        fill(),
        shapeStroke,
        effects,
        ...tail,
      ];
    case "group":
      return [...layout, shadow, transform, layer];
    default:
      return [fill(), ...tail];
  }
}

/** The fields of one stroke: every layer but lines has the outline options. */
export function strokeFields(shape: boolean): FieldDef[] {
  return [
    { label: "Width", path: ["width"], kind: "number", min: 0, half: shape },
    ...(shape
      ? ([
          {
            label: "Align",
            path: ["align"],
            kind: "select",
            options: ["inside", "center", "outside"],
            fallback: "center",
            half: true,
          },
          { label: "Color", path: ["color"], kind: "color" },
          { label: "Offset", path: ["offset"], kind: "number", fallback: 0, half: true },
          { label: "Gap", path: ["gap"], kind: "number", min: 0, fallback: 0, half: true },
        ] satisfies FieldDef[])
      : []),
    { label: "Cap", path: ["cap"], kind: "select", options: ["butt", "round", "square"], fallback: "butt", half: true },
    { label: "Join", path: ["join"], kind: "select", options: ["miter", "round", "bevel"], fallback: "miter", half: true },
    { label: "Dash", path: ["dash"], kind: "numbers" },
    { label: "Dash off.", path: ["dashOffset"], kind: "number", fallback: 0, half: true },
    { label: "Miter", path: ["miterLimit"], kind: "number", min: 1, fallback: 10, half: true },
  ];
}
