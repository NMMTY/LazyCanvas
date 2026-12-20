import { isSignal, unwrap } from "../core";
import { Matrix } from "../core/Matrix";
import { Bezier, Group, Line, Path2D, Quadratic, Text } from "../structures/components";
import { Gradient, Link, Pattern, Transform, type TransformProps } from "../structures/helpers";
import type { LayersManager } from "../structures/managers";
import {
  type AnyCentring,
  type AnyLayer,
  type AnyTextAlign,
  Centring,
  type ColorType,
  type ICanvas,
  ICanvasAdapter,
  type ICanvasRenderingContext2D,
  LayerType,
  LinkType,
  type PointNumber,
  type ScaleType,
  type ShapeStrokeOptions,
  type SubStringColor,
  TextAlign,
} from "../types";
import { LazyError, defaultArg } from "./LazyUtil";
import { sceneSize } from "./pixelRatio";

export function generateID(type: string) {
  return `${type}-${Math.random().toString(36).substr(2, 9)}`;
}

const percentReg = /^(-?\d+(?:\.\d+)?)%$/;
const pxReg = /^(-?\d+(?:\.\d+)?)px$/;
const canvasReg = /^(vw|vh|vmin|vmax)$/;
const linkReg = /^(link-w|link-h|link-x|link-y)-([A-Za-z0-9_]+)-(\d+(.\d+)?)$/;

const hexReg = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const rgbReg = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/;
const rgbaReg = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*(0|0?\.\d+|1(\.0)?)\)$/;
const hslReg = /^hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)$/;
const hslaReg = /^hsla\((\d+),\s*(\d+)%,\s*(\d+)%,\s*(0|0?\.\d+|1(\.0)?)\)$/;

export function isColor(v: ColorType | SubStringColor) {
  if (isSignal(v)) {
    return true;
  }

  if (
    typeof v === "object" &&
    v !== null &&
    !isSignal(v) &&
    "start" in v &&
    "end" in v &&
    "color" in v
  ) {
    return true;
  }

  if (v instanceof Gradient || v instanceof Pattern) {
    return true;
  }

  if (typeof v === "string") {
    return hexReg.test(v) || rgbReg.test(v) || rgbaReg.test(v) || hslReg.test(v) || hslaReg.test(v);
  }

  return false;
}

/** What `parseToNormal` is told about a value, shared so that parsing does not make an object for every call. */
export const ACROSS: Readonly<{ vertical: boolean; layer: boolean }> = Object.freeze({
  vertical: false,
  layer: false,
});
export const DOWN: Readonly<{ vertical: boolean; layer: boolean }> = Object.freeze({
  vertical: true,
  layer: false,
});
export const WITHIN: Readonly<{ vertical: boolean; layer: boolean }> = Object.freeze({
  vertical: false,
  layer: true,
});
/** The layer a value is relative to when there is none. */
export const NO_LAYER: Readonly<{ width: number; height: number }> = Object.freeze({
  width: 0,
  height: 0,
});

/**
 * A value of a layer as a number of pixels: the value itself when it already is one (almost always), parsed otherwise.
 *
 * @param {boolean} [vertical] - Whether a percentage is of the height of the canvas rather than its width.
 */
export function scalar(
  v: ScaleType,
  ctx: ICanvasRenderingContext2D,
  canvas: ICanvas,
  manager: LayersManager | undefined,
  vertical = false,
): number {
  return typeof v === "number"
    ? v
    : parseToNormal(v, ctx, canvas, NO_LAYER, vertical ? DOWN : ACROSS, manager);
}

export function parseToNormal(
  v: ScaleType,
  ctx: ICanvasRenderingContext2D,
  canvas: ICanvas,
  layer: { width: number; height: number } = { width: 0, height: 0 },
  options: { vertical?: boolean; layer?: boolean } = { vertical: false, layer: false },
  manager?: LayersManager,
): number {
  // Unwrap signal if present
  if (isSignal(v)) {
    v = unwrap(v) as number;
  }

  if (typeof v === "number") return v;

  if (typeof v === "string") {
    if (percentReg.test(v)) {
      const base = options.layer
        ? options.vertical
          ? layer.height
          : layer.width
        : options.vertical
          ? sceneSize(canvas).height
          : sceneSize(canvas).width;
      return (Number.parseFloat(v) / 100) * base;
    }
    if (pxReg.test(v)) return Number.parseFloat(v);

    if (canvasReg.test(v)) {
      const base = options.layer ? layer : sceneSize(canvas);
      switch (v) {
        case "vw":
          return base.width;
        case "vh":
          return base.height;
        case "vmin":
          return Math.min(base.width, base.height);
        case "vmax":
          return Math.max(base.width, base.height);
      }
    }

    if (linkReg.test(v)) {
      const match = v.match(linkReg) as RegExpMatchArray;
      if (!manager) return 0;

      const anyLayer = manager.get(match[2], true);
      if (!anyLayer || anyLayer instanceof Group || anyLayer instanceof Path2D) return 0;

      const parserInstance = parser(ctx, canvas, manager);
      const additionalSpacing = Number.parseInt(match[3]) || 0;

      switch (match[1]) {
        case "link-w":
          return getLayerWidth(anyLayer, ctx, canvas, manager, parserInstance) + additionalSpacing;
        case "link-h":
          return getLayerHeight(anyLayer, ctx, canvas, manager, parserInstance) + additionalSpacing;
        case "link-x":
          return parserInstance.parse(anyLayer.props.position?.x || 0) + additionalSpacing;
        case "link-y":
          return parserInstance.parse(anyLayer.props.position?.y || 0) + additionalSpacing;
      }
    }
  }

  if (v instanceof Link) {
    if (!manager) return 0;

    const anyLayer = manager.get(v.source, true);
    if (!anyLayer || anyLayer instanceof Group || anyLayer instanceof Path2D) return 0;

    const parserInstance = parser(ctx, canvas, manager);
    const additionalSpacing =
      parserInstance.parse(
        v.additionalSpacing,
        defaultArg.wh(layer.width, layer.height),
        defaultArg.vl(options.vertical, options.layer),
      ) || 0;

    switch (v.type) {
      case LinkType.Width:
        return getLayerWidth(anyLayer, ctx, canvas, manager, parserInstance) + additionalSpacing;
      case LinkType.Height:
        return getLayerHeight(anyLayer, ctx, canvas, manager, parserInstance) + additionalSpacing;
      case LinkType.X:
        return parserInstance.parse(anyLayer.props.position?.x || 0) + additionalSpacing;
      case LinkType.Y:
        return parserInstance.parse(anyLayer.props.position?.y || 0) + additionalSpacing;
    }
  }

  return 0;
}

function getLayerWidth(
  anyLayer: AnyLayer,
  ctx: ICanvasRenderingContext2D,
  canvas: ICanvas,
  manager: LayersManager,
  parserInstance: any,
): number {
  if (anyLayer instanceof Line || anyLayer instanceof Bezier || anyLayer instanceof Quadratic) {
    return anyLayer.getBoundingBox(ctx, canvas, manager).width;
  }
  if (anyLayer instanceof Text) {
    return anyLayer.measureText(ctx, canvas).width;
  }
  return anyLayer instanceof Path2D ? 0 : parserInstance.parse(anyLayer.props.size.width) || 0;
}

function getLayerHeight(
  anyLayer: AnyLayer,
  ctx: ICanvasRenderingContext2D,
  canvas: ICanvas,
  manager: LayersManager,
  parserInstance: any,
): number {
  if (anyLayer instanceof Line || anyLayer instanceof Bezier || anyLayer instanceof Quadratic) {
    return anyLayer.getBoundingBox(ctx, canvas, manager).height;
  }
  if (anyLayer instanceof Text) {
    return anyLayer.measureText(ctx, canvas).height;
  }
  return anyLayer instanceof Path2D ? 0 : parserInstance.parse(anyLayer.props.size.height) || 0;
}

export function parser(ctx: ICanvasRenderingContext2D, canvas: ICanvas, manager?: LayersManager) {
  return {
    parse(
      v: ScaleType,
      layer: { width: number; height: number } = defaultArg.wh(),
      options: { vertical?: boolean; layer?: boolean } = defaultArg.vl(),
    ) {
      return parseToNormal(v, ctx, canvas, layer, options, manager);
    },
    parseBatch(
      values: Record<
        string,
        {
          v: ScaleType;
          layer?: { width: number; height: number };
          options?: { vertical?: boolean; layer?: boolean };
        }
      >,
    ) {
      const result: Record<string, number> = {};
      for (const key in values) {
        const { v, layer, options } = values[key];
        result[key] = parseToNormal(
          v,
          ctx,
          canvas,
          layer ?? defaultArg.wh(),
          options ?? defaultArg.vl(),
          manager,
        );
      }
      return result;
    },
  };
}

export function parseFillStyle(
  ctx: ICanvasRenderingContext2D,
  color: ColorType | SubStringColor,
  opts: {
    debug?: boolean;
    layer?: { width: number; height: number; x: number; y: number; align: AnyCentring };
    manager?: LayersManager;
  },
): string | Promise<CanvasPattern> | CanvasGradient {
  if (!ctx) throw new LazyError("The context is not defined");
  if (!color) throw new LazyError("The color is not defined");

  if (color instanceof Gradient || color instanceof Pattern) {
    return color.draw(ctx, opts);
  }

  if (isSignal(color)) {
    return parseFillStyle(ctx, unwrap<ColorType | SubStringColor>(color), opts);
  }

  if (
    typeof color === "object" &&
    color !== null &&
    "start" in color &&
    "end" in color &&
    "color" in color
  ) {
    return unwrap(color.color);
  }

  if (typeof color === "string") {
    return color;
  }

  return "#000000";
}

/**
 * Applies a layer's transform to the context.
 *
 * With an `origin` or a `skew` the transform is one matrix around that pivot. Without them it
 * works as it always has: translate, rotate around the centre of the layer (text has its own
 * rules), scale from the canvas origin, then the matrix.
 *
 * `layer` is the box the old rules use; `box` is where `origin` is measured, and defaults to `layer`.
 */
export function transform(
  ctx: ICanvasRenderingContext2D,
  input: Transform | TransformProps,
  layer: { width: number; height: number; x: number; y: number; type: LayerType } = {
    width: 0,
    height: 0,
    x: 0,
    y: 0,
    type: LayerType.Morph,
  },
  extra: { text: string; textAlign: AnyTextAlign; fontSize: number; multiline: boolean } = {
    text: "",
    textAlign: TextAlign.Left,
    fontSize: 0,
    multiline: false,
  },
  box?: { x: number; y: number; width: number; height: number },
): Matrix | undefined {
  if (!input) return undefined;
  // Layers carry an empty `{}` unless a transform was given, and most never get one.
  if (isEmptyTransform(input)) return undefined;
  const t = Transform.from(input);

  // The whole transform is worked out as numbers and handed to the context in one call: asking a
  // canvas to translate, rotate and scale one by one costs a call into the native library each.
  const matrix = t.legacy ? legacyMatrix(t, layer, extra) : t.toMatrix(box ?? layer);

  // `rotate: 0` and the like change nothing; spare the call into the canvas.
  if (!matrix.equals(Matrix.identity(), 0)) ctx.transform(...matrix.toArray());
  return matrix;
}

/** Whether a transform has no field at all: a layer carries an empty `{}` unless it was given one. */
export function isEmptyTransform(input: object): boolean {
  for (const key in input) {
    if ((input as Record<string, unknown>)[key] !== undefined) return false;
  }
  return true;
}

/** The matrix of a transform with no `origin` or `skew`: the rules from before they existed. */
function legacyMatrix(
  t: Transform,
  layer: { width: number; height: number; x: number; y: number; type: LayerType },
  extra: { text: string; textAlign: AnyTextAlign; fontSize: number; multiline: boolean },
): Matrix {
  // Reads every number, and rejects an incomplete matrix before anything is drawn.
  const values = t.resolved();
  let m = Matrix.identity();

  if (t.translate !== undefined) {
    m = m.multiply(Matrix.translation(values.translate.x, values.translate.y));
  }
  if (values.rotate) {
    const rotateAround = (px: number, py: number) => {
      m = m
        .multiply(Matrix.translation(px, py))
        .multiply(Matrix.rotation(values.rotate))
        .multiply(Matrix.translation(-px, -py));
    };

    switch (layer.type) {
      case LayerType.Image:
      case LayerType.Morph:
      case LayerType.BezierCurve:
      case LayerType.QuadraticCurve:
      case LayerType.Line:
      case LayerType.Polygon:
      case LayerType.Group:
        rotateAround(layer.x + layer.width / 2, layer.y + layer.height / 2);
        break;
      case LayerType.Text:
        if (extra.multiline) {
          rotateAround(layer.x + layer.width / 2, layer.y + layer.height / 2);
        } else if (extra.textAlign === TextAlign.Center) {
          rotateAround(layer.x, layer.y);
        } else if (extra.textAlign === TextAlign.Left || extra.textAlign === TextAlign.Start) {
          rotateAround(layer.x + (extra.fontSize * extra.text.length) / 2, layer.y);
        } else if (extra.textAlign === TextAlign.Right || extra.textAlign === TextAlign.End) {
          rotateAround(layer.x - (extra.fontSize * extra.text.length) / 2, layer.y);
        }
        break;
    }
  }
  if (t.scale !== undefined) {
    m = m.multiply(Matrix.scaling(values.scale.x, values.scale.y));
  }
  if (values.matrix) {
    m = m.multiply(values.matrix);
  }
  return m;
}

export function generateRandomName() {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

export function isImageUrlValid(src: string) {
  if (typeof Image === "undefined") {
    return true;
  }
  try {
    const img = new Image();
    img.src = src;
    return true;
  } catch (error) {
    return false;
  }
}

export async function loadImageFallback(src: string | ArrayBuffer | Uint8Array): Promise<any> {
  if (typeof Image === "undefined") {
    return null;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    if (src instanceof ArrayBuffer) {
      const blob = new Blob([src]);
      img.src = URL.createObjectURL(blob);
    } else if (src instanceof Uint8Array) {
      const blob = new Blob([src.buffer as ArrayBuffer]);
      img.src = URL.createObjectURL(blob);
    } else {
      img.src = src;
    }
  });
}

export function centring(
  centring: AnyCentring,
  type: LayerType,
  width: number,
  height: number,
  x: number,
  y: number,
) {
  switch (centring) {
    case Centring.Center:
    case "center":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          x -= width / 2;
          y -= height / 2;
          break;
      }
      return { x, y };
    case Centring.CenterBottom:
    case "center-bottom":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          x -= width / 2;
          break;
      }
      return { x, y };
    case Centring.CenterTop:
    case "center-top":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          x -= width / 2;
          y -= height;
          break;
      }
      return { x, y };
    case Centring.Start:
    case "start":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          y -= height / 2;
          break;
      }
      return { x, y };
    case Centring.StartBottom:
    case "start-bottom":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          y -= height;
          break;
      }
      return { x, y };
    case Centring.StartTop:
    case "start-top":
      return { x, y };
    case Centring.End:
    case "end":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          x -= width;
          y -= height / 2;
          break;
      }
      return { x, y };
    case Centring.EndBottom:
    case "end-bottom":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          x -= width;
          y -= height;
          break;
      }
      return { x, y };
    case Centring.EndTop:
    case "end-top":
      switch (type) {
        case LayerType.Image:
        case LayerType.Morph:
        case LayerType.Clear:
        case LayerType.Polygon:
          x -= width;
          break;
      }
      return { x, y };
    case Centring.None:
    case "none":
      return { x, y };
  }
}

function quadraticBezier(
  p0: PointNumber,
  p1: PointNumber,
  p2: PointNumber,
  t: number,
): PointNumber {
  const x = (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t ** 2 * p2.x;
  const y = (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t ** 2 * p2.y;
  return { x, y };
}

function cubicBezier(
  p0: PointNumber,
  p1: PointNumber,
  p2: PointNumber,
  p3: PointNumber,
  t: number,
): PointNumber {
  const x =
    (1 - t) ** 3 * p0.x + 3 * (1 - t) ** 2 * t * p1.x + 3 * (1 - t) * t ** 2 * p2.x + t ** 3 * p3.x;
  const y =
    (1 - t) ** 3 * p0.y + 3 * (1 - t) ** 2 * t * p1.y + 3 * (1 - t) * t ** 2 * p2.y + t ** 3 * p3.y;
  return { x, y };
}

export function getBoundingBoxBezier(points: PointNumber[], steps = 100) {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let p: PointNumber;

    if (points.length === 3) {
      p = quadraticBezier(points[0], points[1], points[2], t);
    } else if (points.length === 4) {
      p = cubicBezier(points[0], points[1], points[2], points[3], t);
    } else {
      throw new LazyError("Invalid number of points");
    }

    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }

  return {
    min: { x: minX, y: minY },
    max: { x: maxX, y: maxY },
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function resize(value: ScaleType, ratio: number): number | string {
  // Handle Signal - return as is (signals are not resized)
  if (isSignal(value)) {
    return resize(unwrap<ScaleType>(value), ratio);
  }

  if (typeof value === "number") {
    return value * ratio;
  }
  if (typeof value === "string") {
    if (pxReg.test(value)) {
      return Number.parseFloat(value) * ratio;
    }
    if (linkReg.test(value)) {
      const match = value.match(linkReg) as RegExpMatchArray;
      return `${match[1]}-${match[2]}-${Number.parseFloat(match[3]) * ratio}`;
    }
    return value;
  }
  if (value instanceof Link) {
    return `${value.type}-${value.source}-${resize(value.additionalSpacing, ratio)}`;
  }
  return 0;
}

export function resizeLayers(layers: Array<AnyLayer | Group>, ratio: number) {
  const newLayers: Array<AnyLayer | Group> = [];
  if (layers.length > 0) {
    for (const layer of layers) {
      if (!(layer instanceof Group || layer instanceof Path2D)) {
        if (layer.props.position) {
          layer.props.position.x = resize(layer.props.position.x, ratio) as ScaleType;
          layer.props.position.y = resize(layer.props.position.y, ratio) as ScaleType;
        }

        if ("size" in layer.props && layer.props.size) {
          layer.props.size.width = resize(layer.props.size.width, ratio) as ScaleType;
          layer.props.size.height = resize(layer.props.size.height, ratio) as ScaleType;
          if ("radius" in layer.props.size) {
            if (typeof layer.props.size.radius === "number") {
              layer.props.size.radius = resize(layer.props.size.radius, ratio) as number;
            } else if (typeof layer.props.size.radius === "object") {
              for (const corner in layer.props.size.radius) {
                // @ts-ignore
                layer.props.size.radius[corner] = resize(
                  // @ts-ignore
                  layer.props.size.radius[corner],
                  ratio,
                ) as ScaleType;
              }
            }
          }
        }

        if ("stroke" in layer.props && layer.props.stroke) {
          for (const stroke of [layer.props.stroke].flat() as ShapeStrokeOptions[]) {
            stroke.width = resize(stroke.width, ratio) as number;
            if (stroke.offset) stroke.offset = resize(stroke.offset, ratio) as number;
            if (stroke.gap) stroke.gap = resize(stroke.gap, ratio) as number;
          }
        }

        if (
          layer.props.position &&
          "endX" in layer.props.position &&
          "endY" in layer.props.position
        ) {
          layer.props.position.endX = resize(layer.props.position.endX, ratio) as ScaleType;
          layer.props.position.endY = resize(layer.props.position.endY, ratio) as ScaleType;
        }

        if ("controlPoints" in layer.props) {
          for (const point of layer.props.controlPoints) {
            point.x = resize(point.x, ratio) as ScaleType;
            point.y = resize(point.y, ratio) as ScaleType;
          }
        }

        if ("font" in layer.props) {
          layer.props.font.size = resize(layer.props.font.size, ratio) as number;
        }

        if ("transform" in layer.props && layer.props.transform) {
          const t = layer.props.transform as {
            translate?: { x: number; y: number };
            scale?: number | { x: number; y: number };
          };
          // Signals and a single-number scale are left alone: there is no `{ x, y }` to resize.
          if (t.translate && typeof t.translate === "object" && "x" in t.translate) {
            t.translate.x = resize(t.translate.x, ratio) as number;
            t.translate.y = resize(t.translate.y, ratio) as number;
          }
          if (t.scale && typeof t.scale === "object" && "x" in t.scale) {
            t.scale.x = resize(t.scale.x, ratio) as number;
            t.scale.y = resize(t.scale.y, ratio) as number;
          }
        }
      } else if (layer instanceof Group) {
        layer.layers = resizeLayers(layer.layers, ratio);
      }
      newLayers.push(layer);
    }
  }
  return newLayers;
}

/**
 * Lets the event loop run, where it matters.
 *
 * In Node, memory held by native objects (the pixels behind every `getImageData`) is only released from
 * the event loop; a loop made only of `await`ed promises never gives it the chance, and a few hundred frames
 * fill gigabytes. A browser frees these in the ordinary course of garbage collection and does not need it.
 */
export function yieldToEventLoop(): Promise<void> {
  return typeof setImmediate === "function"
    ? new Promise((resolve) => setImmediate(resolve))
    : Promise.resolve();
}
