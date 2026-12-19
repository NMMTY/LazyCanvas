import {
  type ColorType,
  type ICanvas,
  type ICanvasAdapter,
  type ICanvasRenderingContext2D,
  LayerType,
} from "../../types";
import type { ShapeStrokeOptions } from "../../types";
import {
  DrawUtils,
  type Later,
  LazyError,
  LazyLog,
  createPath2D,
  generateID,
  isColor,
  parseFillStyle,
  resolvePath2D,
  withFill,
} from "../../utils";
import { composeLayer, type Decor, withDecor } from "../../effects/compose";
import type { LayerEffect } from "../../effects/types";
import type { TransformBox } from "../helpers/Transform";
import type { LayersManager } from "../managers";
import { BaseLayer, type IBaseLayer, type IBaseLayerMisc, type IBaseLayerProps } from "./BaseLayer";

export interface IPath2D extends IBaseLayer {
  type: LayerType.Path;
  props: IPath2DProps;
}

export interface IPath2DProps extends IBaseLayerProps {
  path2D: any;
  /**
   * The fill style (color or pattern) of the layer. Without it the shape is not filled; an outline that has
   * no color of its own is black then.
   */
  color?: ColorType;
  /** The outline, or several of them. Without `color`, `align` and `offset` it replaces the fill. */
  stroke?: ShapeStrokeOptions | ShapeStrokeOptions[];
  /** Effects of the layer (backdrop blur, glow, ...), see `@nmmty/lazycanvas/effects`. */
  effects?: LayerEffect[];
  loadFromSVG?: boolean;
  clipPath?: boolean;
}

/**
 * A layer that draws a `Path2D`: build it from an SVG path string or with the
 * path-building methods (`moveTo`, `lineTo`, `rect`, ...).
 */
export class Path2D extends BaseLayer<IPath2DProps> {
  id: string;
  type: LayerType.Path = LayerType.Path;
  zIndex: number;
  visible: boolean;
  props: IPath2DProps;


  constructor(props?: IPath2DProps, misc?: IBaseLayerMisc) {
    super(LayerType.Path, props || ({} as IPath2DProps), misc);
    this.id = misc?.id || generateID(LayerType.Path);
    this.zIndex = misc?.zIndex || 1;
    this.visible = misc?.visible || true;
    this.props = props ? props : ({} as IPath2DProps);
    this.props = this.validateProps(this.props);
  }

  /** Sets the fill color. */
  setColor(color: ColorType): this {
    if (!color) throw new LazyError("The color of the layer must be provided");
    if (!isColor(color)) throw new LazyError("The color of the layer must be a valid color");
    this.props.color = color;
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

  /** Sets the path from an SVG path string or an existing `Path2D`. */
  setPath(path: any | string): this {
    // Strings are kept as-is and turned into a Path2D on first use, so the
    // layer can be built before an adapter (and therefore a Path2D) exists.
    this.props.path2D = path;
    return this;
  }

  /**
   * Returns the layer's `Path2D`, creating it on first use.
   *
   * @param {object} [adapter] - Adapter to take the Path2D implementation from.
   * @returns {any} The path instance, or undefined if no implementation exists.
   */
  private ensurePath(adapter?: { Path2D?: any }): any {
    const current = this.props.path2D;
    if (current !== undefined && current !== null && typeof current !== "string") return current;
    if (!resolvePath2D(adapter)) return undefined;
    this.props.path2D = createPath2D(typeof current === "string" ? current : undefined, adapter);
    return this.props.path2D;
  }

  loadFromSVG(path: true): this {
    this.props.loadFromSVG = path;
    return this;
  }

  /** Clips to the path instead of filling it. */
  setClipPath(clipPath: boolean): this {
    this.props.clipPath = clipPath;
    return this;
  }

  /** The path as an SVG path string (empty when the adapter's `Path2D` cannot export one). */
  toSVGString(): string {
    const path = this.ensurePath();
    if (path && typeof path.toSVGString === "function") {
      return path.toSVGString();
    }
    return "";
  }

  /** Appends another path, optionally transformed. */
  addPath(path: any, transform?: DOMMatrix2DInit | undefined): this {
    const self = this.ensurePath();
    if (self && typeof self.addPath === "function") {
      self.addPath(path, transform);
    }
    return this;
  }

  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    anticlockwise?: boolean,
  ): this {
    const path = this.ensurePath();
    if (path && typeof path.arc === "function") {
      path.arc(x, y, radius, startAngle, endAngle, anticlockwise);
    }
    return this;
  }

  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): this {
    const path = this.ensurePath();
    if (path && typeof path.arcTo === "function") {
      path.arcTo(x1, y1, x2, y2, radius);
    }
    return this;
  }

  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number,
  ): this {
    const path = this.ensurePath();
    if (path && typeof path.bezierCurveTo === "function") {
      path.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y);
    }
    return this;
  }

  closePath(): this {
    const path = this.ensurePath();
    if (path && typeof path.closePath === "function") {
      path.closePath();
    }
    return this;
  }

  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
    anticlockwise?: boolean,
  ): this {
    const path = this.ensurePath();
    if (path && typeof path.ellipse === "function") {
      path.ellipse(x, y, radiusX, radiusY, rotation, startAngle, endAngle, anticlockwise);
    }
    return this;
  }

  lineTo(x: number, y: number): this {
    const path = this.ensurePath();
    if (path && typeof path.lineTo === "function") {
      path.lineTo(x, y);
    }
    return this;
  }

  moveTo(x: number, y: number): this {
    const path = this.ensurePath();
    if (path && typeof path.moveTo === "function") {
      path.moveTo(x, y);
    }
    return this;
  }

  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): this {
    const path = this.ensurePath();
    if (path && typeof path.quadraticCurveTo === "function") {
      path.quadraticCurveTo(cpx, cpy, x, y);
    }
    return this;
  }

  rect(x: number, y: number, width: number, height: number): this {
    const path = this.ensurePath();
    if (path && typeof path.rect === "function") {
      path.rect(x, y, width, height);
    }
    return this;
  }

  /** Strokes the underlying `Path2D` (a no-op when the adapter's `Path2D` has no `stroke`). */
  stroke(stroke?: any): this {
    const path = this.ensurePath();
    if (path && typeof path.stroke === "function") {
      path.stroke(stroke);
    }
    return this;
  }

  op(path: any, op: string): this {
    const self = this.ensurePath();
    if (self && typeof self.op === "function") {
      self.op(path, op);
    }
    return this;
  }

  getFillType(): any {
    const path = this.ensurePath();
    if (path && typeof path.getFillType === "function") {
      return path.getFillType();
    }
    return 0;
  }

  getFillTypeString(): string {
    const path = this.ensurePath();
    if (path && typeof path.getFillTypeString === "function") {
      return path.getFillTypeString();
    }
    return "winding";
  }

  setFillType(fillType: any): this {
    const path = this.ensurePath();
    if (path && typeof path.setFillType === "function") {
      path.setFillType(fillType);
    }
    return this;
  }

  simplify(): this {
    const path = this.ensurePath();
    if (path && typeof path.simplify === "function") {
      path.simplify();
    }
    return this;
  }

  asWinding(): this {
    const path = this.ensurePath();
    if (path && typeof path.asWinding === "function") {
      path.asWinding();
    }
    return this;
  }

  transform(matrix: DOMMatrix2DInit): this {
    const path = this.ensurePath();
    if (path && typeof path.transform === "function") {
      path.transform(matrix);
    }
    return this;
  }

  getBounds(): [left: number, top: number, right: number, bottom: number] {
    const path = this.ensurePath();
    if (path && typeof path.getBounds === "function") {
      return path.getBounds();
    }
    return [0, 0, 0, 0];
  }

  computeTightBounds(): [left: number, top: number, right: number, bottom: number] {
    const path = this.ensurePath();
    if (path && typeof path.computeTightBounds === "function") {
      return path.computeTightBounds();
    }
    return [0, 0, 0, 0];
  }

  trim(start: number, end: number, isComplement?: boolean): this {
    const path = this.ensurePath();
    if (path && typeof path.trim === "function") {
      path.trim(start, end, isComplement);
    }
    return this;
  }

  equals(other: Path2D): boolean {
    const self = this.ensurePath();
    if (self && typeof self.equals === "function") {
      return self.equals(other.props.path2D);
    }
    return false;
  }

  roundRect(x: number, y: number, width: number, height: number, radius: number): this {
    const path = this.ensurePath();
    if (path && typeof path.roundRect === "function") {
      path.roundRect(x, y, width, height, radius);
    }
    return this;
  }

  draw(
    ctx: ICanvasRenderingContext2D,
    canvas: ICanvas,
    manager: LayersManager,
    debug: boolean,
    adapter?: ICanvasAdapter,
  ): Later {
    // Node has no global Path2D, so the implementation comes from the adapter.
    const path = this.ensurePath(adapter);
    if (!path) {
      throw new LazyError(
        `Path2D "${this.id}" cannot be drawn: no Path2D implementation available from the canvas adapter`,
      );
    }

    // A path that is filled needs its fill style; it is found before anything is drawn, since a pattern has to
    // be waited for.
    const color = this.props.color;
    if (this.props.clipPath) return this.paint(ctx, canvas, path, undefined, debug);
    const opts = { debug, manager };
    const fill =
      typeof color === "string" || !color ? color || undefined : parseFillStyle(ctx, color, opts);
    return withFill(fill, (fillStyle) =>
      withDecor(ctx, this.props, opts, (decor) =>
        this.paint(ctx, canvas, path, fillStyle, debug, decor, adapter ?? manager?.adapter),
      ),
    );
  }

  /** Draws the path, clips to it, or does neither, once its fill style (if it has one) is known. */
  private paint(
    ctx: ICanvasRenderingContext2D,
    canvas: ICanvas,
    path: any,
    fillStyle: string | CanvasGradient | CanvasPattern | undefined,
    debug: boolean,
    decor?: Decor,
    adapter?: ICanvasAdapter,
  ): void {
    ctx.beginPath();
    ctx.save();
    try {
      if (debug)
        LazyLog.log("none", "Drawing Path2D Layer: ", {
          layerId: this.id,
          type: this.type,
        });

      // A path has no known box, so an `origin` is measured from the point (0, 0).
      this.applyTransformAt(ctx, 0, 0, 0, 0);

      if (decor) {
        composeLayer({
          ctx,
          canvas,
          adapter,
          props: this.props,
          decor,
          color: fillStyle,
          shape: {
            box: this.pathBox(path),
            fill: (target) => target.fill(path),
            stroke: (target) => target.stroke(path),
            content: (target) => {
              if (fillStyle === undefined) return;
              target.fillStyle = fillStyle;
              target.fill(path);
            },
          },
        });
        return;
      }

      DrawUtils.opacity(ctx, this.props.opacity);

      if (this.props.clipPath) {
        ctx.clip(path);
      } else {
        if (this.props.globalComposite) {
          ctx.globalCompositeOperation = this.props.globalComposite;
        }

        // A stroke that gets this far is the plain kind: everything else is composed above.
        const stroke = this.props.stroke as ShapeStrokeOptions | undefined;
        const paint = fillStyle ?? (stroke ? "#000000" : undefined);
        if (paint !== undefined) {
          DrawUtils.drawShadow(ctx, this.props.shadow);
          DrawUtils.filters(ctx, this.props.filter);
          DrawUtils.fillStyle(ctx, paint, stroke);

          if (stroke) {
            ctx.stroke(path);
          } else {
            ctx.fill(path);
          }
        }
      }
    } finally {
      ctx.restore();
    }
    ctx.closePath();
  }

  /** The box around the path, when the `Path2D` of the adapter can tell (the browser's cannot). */
  private pathBox(path: any): TransformBox | undefined {
    const bounds = path.computeTightBounds?.() ?? path.getBounds?.();
    if (!bounds) return undefined;
    const [left, top, right, bottom] = bounds;
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  /** Serialises the layer. */
  toJSON(): IPath2D {
    return super.toJSON() as IPath2D;
  }

  protected validateProps(data: IPath2DProps): IPath2DProps {
    return {
      ...super.validateProps(data),
      color: data.color || undefined,
      // Materialised lazily by `ensurePath()` once a Path2D implementation is known.
      path2D: data.path2D ?? null,
      loadFromSVG: data.loadFromSVG || false,
      clipPath: data.clipPath || false,
    };
  }
}
