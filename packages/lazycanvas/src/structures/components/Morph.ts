import {
  type AnyCentring,
  type ColorType,
  type ICanvas,
  type ICanvasRenderingContext2D,
  type ICanvasAdapter,
  LayerType,
  type RadiusCorner,
  type ScaleType,
  type ShapeStrokeOptions,
} from "../../types";
import {
  ACROSS,
  DOWN,
  DrawUtils,
  type Later,
  LazyError,
  LazyLog,
  NO_LAYER,
  WITHIN,
  centring,
  defaultArg,
  isColor,
  parseFillStyle,
  parseToNormal,
  withFill,
} from "../../utils";
import { composeLayer, type Decor, strokeFromArgs, withDecor } from "../../effects/compose";
import type { LayerEffect } from "../../effects/types";
import { Link } from "../helpers";
import type { LayersManager } from "../managers";
import { BaseLayer, type IBaseLayer, type IBaseLayerMisc, type IBaseLayerProps } from "./BaseLayer";

/**
 * Interface representing a Morph Layer.
 */
export interface IMorph extends IBaseLayer {
  /**
   * The type of the layer, which is `Morph`.
   */
  type: LayerType.Morph;

  /**
   * The properties specific to the Morph Layer.
   */
  props: IMorphProps;
}

/**
 * Interface representing the properties of a Morph Layer.
 */
export interface IMorphProps extends IBaseLayerProps {
  /**
   * The size of the Morph Layer, including width, height, and radius.
   */
  size: {
    /**
     * The width of the Morph Layer.
     */
    width: ScaleType;

    /**
     * The height of the Morph Layer.
     */
    height: ScaleType;

    /**
     * The radius of the Morph Layer.
     */
    radius?: { [corner in RadiusCorner]?: ScaleType };
  };

  /**
   * The fill style (color or pattern) of the layer. Without it the shape is not filled; an outline that has
   * no color of its own is black then.
   */
  color?: ColorType;

  /**
   * The outline, or several of them. Without `color`, `align` and `offset` it replaces the fill.
   */
  stroke?: ShapeStrokeOptions | ShapeStrokeOptions[];

  /**
   * Effects of the layer (backdrop blur, glow, ...), see `@nmmty/lazycanvas/effects`.
   */
  effects?: LayerEffect[];
}

/**
 * Class representing a Morph Layer, extending the BaseLayer class.
 */
export class Morph extends BaseLayer<IMorphProps> {
  /**
   * The properties of the Morph Layer.
   */
  props: IMorphProps;


  /**
   * Constructs a new Morph instance.
   * @param {IMorphProps} [props] - The properties of the Morph Layer.
   * @param {IBaseLayerMisc} [misc] - Miscellaneous options for the layer.
   */
  constructor(props?: IMorphProps, misc?: IBaseLayerMisc) {
    super(LayerType.Morph, props || ({} as IMorphProps), misc);
    this.props = props ? props : ({} as IMorphProps);
    this.props = this.validateProps(this.props);
  }

  /**
   * Sets the size of the Morph Layer.
   * @param {ScaleType} [width] - The width of the Morph Layer.
   * @param {ScaleType} [height] - The height of the Morph Layer.
   * @param {{ [corner in radiusCorner]?: ScaleType }} [radius] - The radius of the Morph Layer (optional).
   * @returns {this} The current instance for chaining.
   */
  setSize(
    width: ScaleType,
    height: ScaleType,
    radius?: { [corner in RadiusCorner]?: ScaleType },
  ): this {
    this.props.size = {
      width: width,
      height: height,
      radius: radius || { all: 0 },
    };
    return this;
  }

  /**
   * Sets the color of the Morph Layer.
   * @param {ColorType} [color] - The color of the layer.
   * @returns {this} The current instance for chaining.
   * @throws {LazyError} If the color is not provided or invalid.
   */
  setColor(color: ColorType): this {
    if (!color) throw new LazyError("The color of the layer must be provided");
    if (!isColor(color)) throw new LazyError("The color of the layer must be a valid color");
    this.props.color = color;
    return this;
  }

  /**
   * Sets the outline of the layer: options (`color`, `align`, `offset`, ...), a list of them, or the plain
   * width with cap, join and dashes.
   */
  setStroke(stroke: ShapeStrokeOptions | ShapeStrokeOptions[]): this;
  setStroke(
    width: number,
    cap?: CanvasLineCap,
    join?: CanvasLineJoin,
    dash?: number[],
    dashOffset?: number,
    miterLimit?: number,
  ): this;
  setStroke(
    first: number | ShapeStrokeOptions | ShapeStrokeOptions[],
    cap?: CanvasLineCap,
    join?: CanvasLineJoin,
    dash?: number[],
    dashOffset?: number,
    miterLimit?: number,
  ): this {
    this.props.stroke = strokeFromArgs(first, cap, join, dash, dashOffset, miterLimit);
    return this;
  }

  /**
   * Sets the effects of the layer.
   * @param {...LayerEffect} [effects] - The effects, such as `backdropBlur(20)` or `...acrylic()`.
   * @returns {this} The current instance for chaining.
   */
  setEffects(...effects: LayerEffect[]): this {
    this.props.effects = effects;
    return this;
  }

  /**
   * Draws the Morph Layer on the canvas.
   * @param {SKRSContext2D} [ctx] - The canvas rendering context.
   * @param {Canvas | SvgCanvas} [canvas] - The canvas instance.
   * @param {LayersManager} [manager] - The layer's manager.
   * @param {boolean} [debug] - Whether to enable debug logging.
   */
  draw(
    ctx: ICanvasRenderingContext2D,
    canvas: ICanvas,
    manager: LayersManager,
    debug: boolean,
    adapter?: ICanvasAdapter,
  ): Later {
    const props = this.props;
    const position = props.position;
    const size = props.size;

    // Numbers need no parsing, and most values are: checking costs less than the objects `parser()` makes
    // on every call.
    const xv = position?.x || 0;
    const xs =
      typeof xv === "number" ? xv : parseToNormal(xv, ctx, canvas, NO_LAYER, ACROSS, manager);
    const yv = position?.y || 0;
    const ys =
      typeof yv === "number" ? yv : parseToNormal(yv, ctx, canvas, NO_LAYER, DOWN, manager);
    const wv = size.width;
    const w =
      typeof wv === "number" ? wv : parseToNormal(wv, ctx, canvas, NO_LAYER, ACROSS, manager);
    const hv = size.height;
    const h =
      typeof hv === "number" ? hv : parseToNormal(hv, ctx, canvas, defaultArg.wh(w), DOWN, manager);

    let rad: { [corner in RadiusCorner]?: number } | undefined;
    const radius = size.radius;
    if (typeof radius === "object" && radius !== null && (radius as unknown) !== Link) {
      for (const corner in radius) {
        const value = (radius as Record<string, ScaleType>)[corner];
        (rad ??= {})[corner as RadiusCorner] =
          typeof value === "number"
            ? value
            : parseToNormal(value, ctx, canvas, defaultArg.wh(w / 2, h / 2), WITHIN, manager);
      }
    }

    const { x, y } = centring(props.centring as AnyCentring, this.type, w, h, xs, ys);

    // A plain colour is the fill style as it is; anything else (gradient, pattern) may have to wait.
    const color = props.color;
    const plain = typeof color === "string" && color !== "";
    if (!color && !props.effects && !props.stroke) return;
    if (plain && !props.effects && !props.stroke) {
      return this.paint(ctx, canvas, color, x, y, w, h, rad, debug);
    }
    const opts = {
      debug,
      layer: { width: w, height: h, x: xs, y: ys, align: props.centring as AnyCentring },
      manager,
    };
    const fill = plain || !color ? color || undefined : parseFillStyle(ctx, color, opts);
    return withFill(fill, (fillStyle) =>
      withDecor(ctx, props, opts, (decor) =>
        this.paint(
          ctx,
          canvas,
          fillStyle,
          x,
          y,
          w,
          h,
          rad,
          debug,
          decor,
          adapter ?? manager?.adapter,
        ),
      ),
    );
  }

  /** Draws the shape, once its fill style is known. */
  private paint(
    ctx: ICanvasRenderingContext2D,
    canvas: ICanvas,
    fillStyle: string | CanvasGradient | CanvasPattern | undefined,
    x: number,
    y: number,
    w: number,
    h: number,
    rad: { [corner in RadiusCorner]?: number } | undefined,
    debug: boolean,
    decor?: Decor,
    adapter?: ICanvasAdapter,
  ): void {
    if (debug) LazyLog.log("none", "Morph:", { x, y, w, h, rad });

    const trace = (target: ICanvasRenderingContext2D) => {
      target.beginPath();
      if (rad) DrawUtils.roundedRect(target, x, y, w, h, rad);
      else target.rect(x, y, w, h);
      target.closePath();
    };

    ctx.save();
    try {
      this.applyTransformAt(ctx, x, y, w, h);
      if (decor) {
        composeLayer({
          ctx,
          canvas,
          adapter,
          props: this.props,
          decor,
          color: fillStyle,
          shape: {
            box: { x, y, width: w, height: h },
            fill: (target) => {
              trace(target);
              target.fill();
            },
            stroke: (target) => {
              trace(target);
              target.stroke();
            },
            content: (target) => {
              if (fillStyle === undefined) return;
              trace(target);
              target.fillStyle = fillStyle;
              target.fill();
            },
          },
        });
        return;
      }
      trace(ctx);

      DrawUtils.drawShadow(ctx, this.props.shadow);
      DrawUtils.opacity(ctx, this.props.opacity);
      DrawUtils.filters(ctx, this.props.filter);
      // A stroke that gets this far is the plain kind: everything else is composed above.
      const stroke = this.props.stroke as ShapeStrokeOptions | undefined;
      // Nothing to fill and no outline: the shape is not there to be seen.
      const paint = fillStyle ?? (stroke ? "#000000" : undefined);
      if (paint === undefined) return;
      DrawUtils.fillStyle(ctx, paint, stroke);

      if (stroke) {
        ctx.stroke();
      } else {
        ctx.fill();
      }
    } finally {
      ctx.restore();
    }
  }

  /**
   * Converts the Morph Layer to a JSON representation.
   * @returns {IMorph} The JSON representation of the Morph Layer.
   */
  toJSON(): IMorph {
    const data = super.toJSON();
    const copy: any = { ...data.props };

    for (const key of ["x", "y", "size.width", "size.height", "size.radius", "fillStyle"]) {
      if (copy[key] && typeof copy[key] === "object" && "toJSON" in copy[key]) {
        copy[key] = copy[key].toJSON();
      }
    }

    return { ...data, props: copy } as IMorph;
  }

  /**
   * Validates the properties of the Morph Layer.
   * @param {IMorphProps} [data] - The properties to validate.
   * @returns {IMorphProps} The validated properties.
   */
  protected validateProps(data: IMorphProps): IMorphProps {
    return {
      ...super.validateProps(data),
      color: data.color || undefined,
      size: {
        width: data.size?.width || 100,
        height: data.size?.height || 100,
        radius: data.size?.radius || { all: 0 },
      },
    };
  }
}
