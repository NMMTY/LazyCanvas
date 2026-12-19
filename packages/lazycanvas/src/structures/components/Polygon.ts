import {
  type AnyCentring,
  type ColorType,
  type ICanvas,
  type ICanvasAdapter,
  type ICanvasRenderingContext2D,
  LayerType,
  type ScaleType,
  type ShapeStrokeOptions,
} from "../../types";
import {
  DOWN,
  DrawUtils,
  type Later,
  LazyError,
  LazyLog,
  centring,
  defaultArg,
  isColor,
  parseFillStyle,
  parseToNormal,
  scalar,
  withFill,
} from "../../utils";
import { composeLayer, strokeFromArgs, withDecor } from "../../effects/compose";
import type { LayerEffect } from "../../effects/types";
import type { LayersManager } from "../managers";
import { BaseLayer, type IBaseLayer, type IBaseLayerMisc, type IBaseLayerProps } from "./BaseLayer";

export interface IPolygon extends IBaseLayer {
  /**
   * The type of the layer, which is `Polygon`.
   */
  type: LayerType.Polygon;

  /**
   * The properties specific to the Polygon Layer.
   */
  props: IPolygonProps;
}

export interface IPolygonProps extends IBaseLayerProps {
  /**
   * The size of the Polygon Layer, including width, height, and radius.
   */
  size: {
    /**
     * The width of the Polygon Layer.
     */
    width: ScaleType;

    /**
     * The height of the Polygon Layer.
     */
    height: ScaleType;

    /**
     * The radius of corners in the Polygon Layer.
     */
    radius: number;

    /**
     * The number of sides of the polygon.
     */
    count: number;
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

export class Polygon extends BaseLayer<IPolygonProps> {
  props: IPolygonProps;


  constructor(props?: IPolygonProps, misc?: IBaseLayerMisc) {
    super(LayerType.Polygon, props || ({} as IPolygonProps), misc);
    this.props = props ? props : ({} as IPolygonProps);
    this.props = this.validateProps(this.props);
  }

  /**
   * Sets the size of the Polygon layer.
   * @param {ScaleType} [width] - The width of the Polygon layer.
   * @param {ScaleType} [height] - The height of the Polygon layer.
   * @param {number} [count] - The number of sides of the polygon.
   * @param {number} [radius] - The radius of the Polygon Layer (optional).
   * @returns {this} The current instance for chaining.
   */
  setSize(width: ScaleType, height: ScaleType, count: number, radius?: number): this {
    this.props.size = {
      width: width,
      height: height,
      count: count,
      radius: radius || 0,
    };
    return this;
  }

  /**
   * Sets the color of the Polygon layer.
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
   * Draws the Polygon layer on the given canvas context.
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
    const position = this.props.position;
    const size = this.props.size;
    const xs = scalar(position?.x || 0, ctx, canvas, manager);
    const ys = scalar(position?.y || 0, ctx, canvas, manager, true);
    const w = scalar(size.width, ctx, canvas, manager);
    const h =
      typeof size.height === "number"
        ? size.height
        : parseToNormal(size.height, ctx, canvas, defaultArg.wh(w), DOWN, manager);

    const { x, y } = centring(this.props.centring as AnyCentring, this.type, w, h, xs, ys);
    // A plain colour is the fill style as it is; anything else (gradient, pattern) may have to wait.
    const color = this.props.color;
    const opts = {
      debug,
      layer: { width: w, height: h, x: xs, y: ys, align: this.props.centring as AnyCentring },
      manager,
    };
    const fill =
      typeof color === "string" || !color ? color || undefined : parseFillStyle(ctx, color, opts);
    return withFill(fill, (fillStyle) =>
      withDecor(ctx, this.props, opts, (decor) => {
        if (debug)
          LazyLog.log("none", "Polygon:", {
            x,
            y,
            w,
            h,
            count: this.props.size.count,
            radius: this.props.size.radius,
          });

        const trace = (target: ICanvasRenderingContext2D) => this.trace(target, x, y, w, h);
        ctx.save();
        try {
          this.applyTransform(ctx, { x, y, width: w, height: h });
          if (decor) {
            composeLayer({
              ctx,
              canvas,
              adapter: adapter ?? manager?.adapter,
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

          // A stroke that gets this far is the plain kind: everything else is composed above.
          const stroke = this.props.stroke as ShapeStrokeOptions | undefined;
          DrawUtils.drawShadow(ctx, this.props.shadow);
          DrawUtils.opacity(ctx, this.props.opacity);
          DrawUtils.filters(ctx, this.props.filter);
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
      }),
    );
  }

  /** Puts the outline of the polygon, inscribed in the box, on the context as its path. */
  private trace(ctx: ICanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.beginPath();

    // Calculate polygon vertices
    const vertices: { x: number; y: number }[] = [];
    for (let i = 0; i < this.props.size.count; i++) {
      const angle = (i / this.props.size.count) * (2 * Math.PI) - Math.PI / 2;
      vertices.push({
        x: x + w / 2 + (w / 2) * Math.cos(angle),
        y: y + h / 2 + (h / 2) * Math.sin(angle),
      });
    }

    if (this.props.size.radius > 0) {
      // Draw polygon with rounded corners
      for (let i = 0; i < vertices.length; i++) {
        const current = vertices[i];
        const next = vertices[(i + 1) % vertices.length];
        const prev = vertices[(i - 1 + vertices.length) % vertices.length];

        // Calculate vectors from current vertex to adjacent vertices
        const dx1 = current.x - prev.x;
        const dy1 = current.y - prev.y;
        const dx2 = next.x - current.x;
        const dy2 = next.y - current.y;

        // Normalize vectors
        const len1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
        const len2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
        const ndx1 = dx1 / len1;
        const ndy1 = dy1 / len1;
        const ndx2 = dx2 / len2;
        const ndy2 = dy2 / len2;

        // Calculate the maximum radius based on edge lengths
        const maxRadius = Math.max(len1 / 2, len2 / 2);
        const cornerRadius = Math.min(this.props.size.radius, maxRadius);

        // Calculate arc start and end points
        const arcStart = {
          x: current.x - ndx1 * cornerRadius,
          y: current.y - ndy1 * cornerRadius,
        };
        const arcEnd = {
          x: current.x + ndx2 * cornerRadius,
          y: current.y + ndy2 * cornerRadius,
        };

        if (i === 0) {
          ctx.moveTo(arcStart.x, arcStart.y);
        } else {
          ctx.lineTo(arcStart.x, arcStart.y);
        }

        // Draw arc at corner
        ctx.arcTo(current.x, current.y, arcEnd.x, arcEnd.y, cornerRadius);
      }
      ctx.closePath();
    } else {
      // Draw polygon without rounded corners (original behavior)
      for (let i = 0; i < vertices.length; i++) {
        if (i === 0) {
          ctx.moveTo(vertices[i].x, vertices[i].y);
        } else {
          ctx.lineTo(vertices[i].x, vertices[i].y);
        }
      }
      ctx.closePath();
    }
  }

  /**
   * Converts the Polygon layer to a JSON representation.
   * @returns {IPolygon} The JSON representation of the Polygon layer.
   */
  toJSON(): IPolygon {
    const data = super.toJSON();
    const copy: any = { ...data.props };

    for (const key of ["x", "y", "size.width", "size.height", "fillStyle"]) {
      if (copy[key] && typeof copy[key] === "object" && "toJSON" in copy[key]) {
        copy[key] = copy[key].toJSON();
      }
    }

    return { ...data, props: copy } as IPolygon;
  }

  /**
   * Validates the properties of the Morph Layer.
   * @param {IPolygonProps} [data] - The properties to validate.
   * @returns {IPolygonProps} The validated properties.
   */
  protected validateProps(data: IPolygonProps): IPolygonProps {
    return {
      ...super.validateProps(data),
      size: {
        width: data.size?.width || 100,
        height: data.size?.height || 100,
        radius: data.size?.radius || 0,
        count: data.size?.count || 3,
      },
      color: data.color || undefined,
    };
  }
}
