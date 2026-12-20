/** How a prop is edited in the inspector. */
export type FieldKind = "number" | "text" | "color" | "select" | "toggle";

export interface FieldDef {
  label: string;
  path: string[];
  kind: FieldKind;
  options?: readonly string[];
  min?: number;
  max?: number;
  step?: number;
  /** Shown when the prop is not set and the layer has no value for it either. */
  fallback?: unknown;
}

export interface Section {
  title: string;
  fields: FieldDef[];
}

const WEIGHTS = ["100", "200", "300", "400", "500", "600", "700", "800", "900"] as const;

const layer: Section = {
  title: "Layer",
  fields: [
    { label: "Opacity", path: ["opacity"], kind: "number", min: 0, max: 1, step: 0.05, fallback: 1 },
    { label: "Visible", path: ["visible"], kind: "toggle", fallback: true },
    { label: "Id", path: ["id"], kind: "text" },
  ],
};

const flex: Section = {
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
    { label: "Padding", path: ["layout", "padding"], kind: "number", min: 0, fallback: 0 },
  ],
};

/** The sections of the inspector for a layer, by its type (`morph`, `text`, …). */
export function sectionsFor(type: string): Section[] {
  switch (type) {
    case "morph":
      return [
        {
          title: "Fill",
          fields: [
            { label: "Color", path: ["color"], kind: "color" },
            { label: "Radius", path: ["size", "radius", "all"], kind: "number", min: 0, fallback: 0 },
          ],
        },
        flex,
        layer,
      ];
    case "text":
      return [
        {
          title: "Text",
          fields: [
            { label: "Text", path: ["text"], kind: "text" },
            { label: "Color", path: ["color"], kind: "color" },
            { label: "Font", path: ["font", "family"], kind: "text" },
            { label: "Size", path: ["font", "size"], kind: "number", min: 1 },
            { label: "Weight", path: ["font", "weight"], kind: "select", options: WEIGHTS },
            {
              label: "Align",
              path: ["align"],
              kind: "select",
              options: ["left", "center", "right", "start", "end"],
              fallback: "left",
            },
          ],
        },
        layer,
      ];
    case "image":
      return [
        { title: "Image", fields: [{ label: "URL", path: ["src"], kind: "text" }] },
        layer,
      ];
    case "group":
      return [flex, layer];
    default:
      return [{ title: "Style", fields: [{ label: "Color", path: ["color"], kind: "color" }] }, layer];
  }
}
