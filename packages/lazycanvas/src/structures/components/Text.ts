import { type Signal, unwrap } from "../../core";
import {
  type AnyColumnDirection,
  type AnyTextAlign,
  type AnyTextBaseline,
  type AnyTextDirection,
  type AnyVerticalTextMode,
  type AnyWeight,
  type ColorType,
  ColumnDirection,
  FontWeight,
  type ICanvas,
  type ICanvasAdapter,
  type ICanvasRenderingContext2D,
  LayerType,
  type LineCap,
  type LineJoin,
  type ScaleType,
  type ShapeStrokeOptions,
  type StrokeOptions,
  type SubStringColor,
  TextAlign,
  VerticalTextMode,
} from "../../types";
import {
  DOWN,
  DrawUtils,
  type Later,
  LazyError,
  LazyLog,
  type VerticalTextLayout,
  canvasDirection,
  cssFont,
  defaultArg,
  isColor,
  isEmptyTransform,
  isVerticalDirection,
  layoutVerticalText,
  parseFillStyle,
  parseToNormal,
  scalar,
  withFill,
} from "../../utils";
import {
  composeLayer,
  type Decor,
  isExtendedStroke,
  strokeFromArgs,
  withDecor,
} from "../../effects/compose";
import type { LayerEffect } from "../../effects/types";
import type { LayersManager } from "../managers";
import { BaseLayer, type IBaseLayer, type IBaseLayerMisc, type IBaseLayerProps } from "./BaseLayer";

/** A piece of text and where it is drawn. */
interface TextRun {
  text: string;
  x: number;
  y: number;
  /** The width it is squeezed into. */
  maxWidth: number;
  /** Where the piece starts in the whole text, for `subStringColors`. */
  offset: number;
  align?: string;
}

/**
 * Interface representing a Text layer.
 */
export interface IText extends IBaseLayer {
  /**
   * The type of the layer, which is `Text`.
   */
  type: LayerType.Text;

  /**
   * The properties specific to the Text layer.
   */
  props: ITextProps;
}

/**
 * Interface representing the properties of a Text layer.
 */
export interface ITextProps extends IBaseLayerProps {
  /**
   * The text content of the layer.
   */
  text: string | Signal<string>;

  /**
   * The fill style (color or pattern) of the layer.
   */
  color: ColorType;

  /**
   * Array of substring color configurations for partial text coloring.
   */
  subStringColors?: SubStringColor[];

  /**
   * The font configuration for the text.
   */
  font: {
    /**
     * The font family.
     */
    family: string;

    /**
     * The font size.
     */
    size: number;

    /**
     * The font weight.
     */
    weight: AnyWeight;
  };

  /**
   * Configuration for multiline text.
   */
  multiline?: {
    /**
     * Whether multiline is enabled.
     */
    enabled: boolean;

    /**
     * The spacing between lines (optional).
     */
    spacing?: number;
  };

  /**
   * The size of the Text layer, including width and height.
   */
  size?: {
    /**
     * The width of the Text layer.
     */
    width: ScaleType;

    /**
     * The height of the Text layer.
     */
    height: ScaleType;
  };

  /**
   * The alignment of the text.
   */
  align: AnyTextAlign;

  /**
   * The baseline of the text.
   */
  baseline?: AnyTextBaseline;

  /**
   * The direction of the text.
   *
   * `ltr` and `rtl` lay the text out in rows and are handed to the canvas.
   * `ttb` and `btt` lay it out in columns, which the layer does itself — see
   * {@link vertical} for how the column is filled.
   */
  direction?: AnyTextDirection;

  /**
   * Options for the vertical directions (`ttb` and `btt`). Ignored otherwise.
   *
   * Columns wrap only when `multiline.enabled` is set, using `size.height` as
   * the limit — the same opt-in horizontal text uses. Under the layout engine
   * the computed box wins, so a stretching flex parent sets the wrap height
   * just as it sets the wrap width for horizontal multiline text.
   */
  vertical?: {
    /**
     * What occupies one slot of the column: a whole upright word, or a single
     * upright character. Defaults to `words`.
     */
    mode?: AnyVerticalTextMode;

    /**
     * Which way the columns advance when the text wraps. Defaults to `rl`,
     * matching traditional CJK typesetting.
     */
    columns?: AnyColumnDirection;

    /**
     * Space between columns, in pixels. Defaults to 0.
     */
    gap?: number;
  };

  /**
   * The spacing between letters.
   */
  letterSpacing?: number;

  /**
   * The spacing between words.
   */
  wordSpacing?: number;

  /**
   * The stroke properties of the text.
   */
  stroke?: ShapeStrokeOptions | ShapeStrokeOptions[];

  /**
   * Effects of the layer (glow, tint, ...), see `@nmmty/lazycanvas/effects`.
   */
  effects?: LayerEffect[];
}

/**
 * Class representing a Text layer, extending the BaseLayer class.
 */
export class Text extends BaseLayer<ITextProps> {
  /**
   * The properties of the Text Layer.
   */
  props: ITextProps;

  /**
   * Constructs a new Text instance.
   * @param {ITextProps} [props] - The properties of the Text layer.
   * @param {IBaseLayerMisc} [misc] - Miscellaneous options for the layer.
   */
  constructor(props?: ITextProps, misc?: IBaseLayerMisc) {
    super(LayerType.Text, props || ({} as ITextProps), misc);
    this.props = props ? props : ({} as ITextProps);
    this.props = this.validateProps(this.props);
  }

  /**
   * Sets the text of the text layer.
   * @param {string} [text] - The text content of the layer.
   * @returns {this} The current instance for chaining.
   */
  setText(text: string): this {
    this.props.text = text;
    return this;
  }

  /**
   * Sets the font of the text layer.
   * @param {string | { family: string; size: number; weight: AnyWeight }} [familyOrConfig] - The font family or configuration object.
   * @param {number} [size] - The font size (required if `familyOrConfig` is a string).
   * @param {AnyWeight} [weight] - The font weight (required if `familyOrConfig` is a string).
   * @returns {this} The current instance for chaining.
   * @throws {LazyError} If size or weight is not provided when `familyOrConfig` is a string.
   */
  setFont(
    familyOrConfig: string | { family: string; size: number; weight: AnyWeight },
    size?: number,
    weight?: AnyWeight,
  ): this {
    if (typeof familyOrConfig === "string") {
      if (!size) throw new LazyError("The size of the font must be provided");
      if (!weight) throw new LazyError("The weight of the font must be provided");
      this.props.font = {
        family: familyOrConfig,
        size,
        weight,
      };
    } else {
      this.props.font = {
        family: familyOrConfig.family,
        size: familyOrConfig.size,
        weight: familyOrConfig.weight,
      };
    }
    return this;
  }

  /**
   * Configures the multiline properties of the text layer.
   * @param {ScaleType} [width] - The width of the multiline text area.
   * @param {ScaleType} [height] - The height of the multiline text area.
   * @param {number} [spacing] - The spacing between lines (optional).
   * @returns {this} The current instance for chaining.
   */
  setMultiline(width: ScaleType, height: ScaleType, spacing?: number): this {
    this.props.multiline = {
      enabled: true,
      spacing: spacing || 1.1,
    };
    this.props.size = {
      width,
      height,
    };
    return this;
  }

  /**
   * Sets the color of the text layer.
   * @param {ColorType} [color] - The base color of the text.
   * @param {SubStringColor[]} [sub] - Optional substring colors for partial text coloring.
   * @returns {this} The current instance for chaining.
   * @throws {LazyError} If the color is not provided or invalid.
   */
  setColor(color: ColorType, ...sub: SubStringColor[]): this {
    if (!color) throw new LazyError("The color of the layer must be provided");
    if (!isColor(color)) throw new LazyError("The color of the layer must be a valid color");
    this.props.color = color;
    if (sub && sub.length > 0) {
      this.props.subStringColors = sub;
    }
    return this;
  }

  /**
   * Sets the alignment of the text layer.
   * @param {AnyTextAlign} [align] - The alignment of the text.
   * @returns {this} The current instance for chaining.
   */
  setAlign(align: AnyTextAlign): this {
    this.props.align = align;
    return this;
  }

  /**
   * Sets the baseline of the text layer.
   * @param {AnyTextBaseline} [baseline] - The baseline of the text.
   * @returns {this} The current instance for chaining.
   */
  setBaseline(baseline: AnyTextBaseline): this {
    this.props.baseline = baseline;
    return this;
  }

  /**
   * Sets the direction of the text layer.
   * @param {AnyTextDirection} [direction] - The direction of the text.
   * @returns {this} The current instance for chaining.
   */
  setDirection(direction: AnyTextDirection): this {
    this.props.direction = direction;
    return this;
  }

  /**
   * Configures vertical writing, used when the direction is `ttb` or `btt`.
   *
   * @param {AnyVerticalTextMode} [mode] - Stack whole words, or one character per slot.
   * @param {Object} [opts] - Further options.
   * @param {AnyColumnDirection} [opts.columns] - Which way columns advance when wrapping.
   * @param {number} [opts.gap] - Space between columns, in pixels.
   * @returns {this} The current instance for chaining.
   */
  setVertical(
    mode: AnyVerticalTextMode,
    opts?: { columns?: AnyColumnDirection; gap?: number },
  ): this {
    this.props.vertical = {
      mode,
      columns: opts?.columns ?? this.props.vertical?.columns,
      gap: opts?.gap ?? this.props.vertical?.gap,
    };
    return this;
  }

  /**
   * Sets the outline of the text: options (`color`, `align`, `offset`, ...), a list of them, or the plain
   * width with cap, join and dashes.
   */
  setStroke(stroke: ShapeStrokeOptions | ShapeStrokeOptions[]): this;
  setStroke(
    width: number,
    cap?: LineCap,
    join?: LineJoin,
    dash?: number[],
    dashOffset?: number,
    miterLimit?: number,
  ): this;
  setStroke(
    first: number | ShapeStrokeOptions | ShapeStrokeOptions[],
    cap?: LineCap,
    join?: LineJoin,
    dash?: number[],
    dashOffset?: number,
    miterLimit?: number,
  ): this {
    this.props.stroke = strokeFromArgs(
      first,
      cap as CanvasLineCap,
      join as CanvasLineJoin,
      dash,
      dashOffset,
      miterLimit,
    );
    return this;
  }

  /**
   * Sets the effects of the layer.
   * @param {...LayerEffect} [effects] - The effects, such as `glow("#fff", 20)`.
   * @returns {this} The current instance for chaining.
   */
  setEffects(...effects: LayerEffect[]): this {
    this.props.effects = effects;
    return this;
  }

  /**
   * Sets the spacing between words in the text layer.
   * @param {number} [wordSpacing] - The spacing between words.
   * @returns {this} The current instance for chaining.
   */
  setWordSpacing(wordSpacing: number): this {
    this.props.wordSpacing = wordSpacing;
    return this;
  }

  /**
   * Sets the spacing between letters in the text layer.
   * @param {number} [letterSpacing] - The spacing between letters.
   * @returns {this} The current instance for chaining.
   */
  setLetterSpacing(letterSpacing: number): this {
    this.props.letterSpacing = letterSpacing;
    return this;
  }

  /**
   * Height of one slot in a column, and of one line in horizontal text.
   */
  private get lineHeight(): number {
    return this.props.font.size * (this.props.multiline?.spacing || 1.1);
  }

  /**
   * Lays this layer's text out in columns.
   *
   * Columns only wrap when `multiline.enabled` is set, using `size.height` as
   * the limit — the same opt-in that horizontal text uses for wrapping, which
   * also lets the layout engine measure the natural, unwrapped size.
   *
   * @param {ICanvasRenderingContext2D} [ctx] - Context used to measure text.
   * @param {ICanvas} [canvas] - Canvas the layer is drawn on.
   * @returns {VerticalTextLayout} Positioned units and the block's size.
   */
  private layoutVertical(ctx: ICanvasRenderingContext2D, canvas: ICanvas): VerticalTextLayout {
    const wrap = this.props.multiline?.enabled === true;
    const maxHeight = wrap
      ? parseToNormal(
          this.props.size?.height || 0,
          ctx,
          canvas,
          { width: 0, height: 0 },
          { vertical: true },
        )
      : 0;

    return layoutVerticalText({
      text: unwrap(this.props.text),
      direction: this.props.direction as AnyTextDirection,
      mode: this.props.vertical?.mode || VerticalTextMode.Words,
      columnDirection: this.props.vertical?.columns || ColumnDirection.RightToLeft,
      lineHeight: this.lineHeight,
      maxHeight,
      columnGap: this.props.vertical?.gap ?? 0,
      measure: (t) => ctx.measureText(t).width,
    });
  }

  /**
   * Top-left corner of a text block anchored at (x, y).
   *
   * `align` anchors the block horizontally and `baseline` vertically, so a
   * vertical block is positioned the same way a horizontal line would be.
   */
  private anchorBlock(
    x: number,
    y: number,
    width: number,
    height: number,
  ): { x: number; y: number } {
    const align = this.props.align as string;
    const baseline = (this.props.baseline || "top") as string;

    let left = x;
    if (align === "center") left = x - width / 2;
    else if (align === "right" || align === "end") left = x - width;

    let top = y;
    if (baseline === "middle") top = y - height / 2;
    else if (baseline === "bottom" || baseline === "ideographic" || baseline === "alphabetic") {
      top = y - height;
    }

    return { x: left, y: top };
  }

  /**
   * Measures the dimensions of the text.
   * @param {SKRSContext2D} [ctx] - The canvas rendering context.
   * @param {Canvas | SvgCanvas} [canvas] - The canvas instance.
   * @returns {Object} The width and height of the text.
   */
  measureText(ctx: ICanvasRenderingContext2D, canvas: ICanvas): { width: number; height: number } {
    ctx.font = cssFont(this.props.font);

    if (isVerticalDirection(this.props.direction)) {
      const layout = this.layoutVertical(ctx, canvas);
      return { width: layout.width, height: layout.height };
    }

    if (this.props?.multiline?.enabled) {
      const w = parseToNormal(this.props.size?.width || "vw", ctx, canvas);

      // Calculate actual height based on text wrapping
      const words = unwrap(this.props.text).split(" ");
      let line = "";
      let linesCount = 1;

      for (const word of words) {
        const linePlus = `${line + word} `;
        if (ctx.measureText(linePlus).width > w) {
          linesCount++;
          line = `${word} `;
        } else {
          line = linePlus;
        }
      }

      const lineHeight = this.props.font.size * (this.props.multiline.spacing || 1.1);
      const calculatedHeight = linesCount * lineHeight;

      // If height is fixed in props, use it, otherwise use calculated height
      const fixedHeight = this.props.size?.height
        ? parseToNormal(
            this.props.size.height,
            ctx,
            canvas,
            { width: w, height: 0 },
            { vertical: true },
          )
        : 0;

      return { width: w, height: fixedHeight || calculatedHeight };
    }
    const data = ctx.measureText(unwrap(this.props.text));
    return { width: data.width, height: this.props.font.size };
  }

  /**
   * Draws the text layer on the canvas.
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
    const x = scalar(position?.x || 0, ctx, canvas, manager);
    const y = scalar(position?.y || 0, ctx, canvas, manager, true);
    const w = scalar(size?.width || "vw", ctx, canvas, manager);
    const hv = size?.height || 0;
    const h =
      typeof hv === "number" ? hv : parseToNormal(hv, ctx, canvas, defaultArg.wh(w), DOWN, manager);

    if (debug) LazyLog.log("none", "Text:", { x, y, w, h });

    // The fill style is found before anything is drawn, since a pattern has to be waited for.
    const color = this.props.color;
    const opts = { debug, layer: { width: w, height: h, x, y, align: "center" as const }, manager };
    const fill =
      typeof color === "string" && color !== "" ? color : parseFillStyle(ctx, color, opts);
    // A plain stroke is drawn by the text itself, substring colours and all.
    const decorated = {
      effects: this.props.effects,
      stroke: isExtendedStroke(this.props.stroke) ? this.props.stroke : undefined,
    };
    return withFill(fill, (fillStyle) =>
      withDecor(ctx, decorated, opts, (decor) =>
        this.paint(ctx, canvas, fillStyle, x, y, w, h, decor, adapter ?? manager?.adapter),
      ),
    );
  }

  /** Draws the text, once its fill style is known. */
  private paint(
    ctx: ICanvasRenderingContext2D,
    canvas: ICanvas,
    fillStyle: string | CanvasGradient | CanvasPattern,
    x: number,
    y: number,
    w: number,
    h: number,
    decor?: Decor,
    adapter?: ICanvasAdapter,
  ): void {
    ctx.save();
    try {
      // The details of the text are only needed to work out a transform.
      const given = this.props.transform;
      const transformed = !!given && !isEmptyTransform(given);
      const box = transformed ? { x, y, width: w, height: h } : undefined;
      const extra = transformed
        ? {
            text: unwrap(this.props.text),
            textAlign: this.props.align,
            fontSize: this.props.font.size,
            multiline: this.props?.multiline?.enabled || false,
          }
        : undefined;
      ctx.beginPath();
      // With effects, the compositor puts these on the finished layer instead.
      if (!decor) {
        DrawUtils.drawShadow(ctx, this.props.shadow);
        DrawUtils.opacity(ctx, this.props.opacity);
        DrawUtils.filters(ctx, this.props.filter);
      }

      // When layout is managed by Yoga, always use top-left alignment
      // since Yoga calculates position as top-left corner
      const useLayoutAlignment = (this.props as any)._computedLayout === true;

      // Vertical text positions every unit itself, so the context is pinned to
      // the top-left of each slot and alignment is applied while laying out.
      const vertical = isVerticalDirection(this.props.direction);

      const textAlign = vertical || useLayoutAlignment ? "left" : this.props.align;
      const textBaseline =
        vertical || useLayoutAlignment ? "top" : this.props.baseline || "alphabetic";
      // ctx.direction only understands ltr/rtl/inherit; ttb and btt are ours.
      const nativeDirection = canvasDirection(this.props.direction);
      // What a context has to be set to before this text can be drawn on it.
      const setup = (target: ICanvasRenderingContext2D) => {
        target.textAlign = textAlign;
        if (this.props.letterSpacing) target.letterSpacing = `${this.props.letterSpacing}px`;
        if (this.props.wordSpacing) target.wordSpacing = `${this.props.wordSpacing}px`;
        target.textBaseline = textBaseline;
        if (nativeDirection) target.direction = nativeDirection;
      };
      setup(ctx);

      const runs: TextRun[] = [];

      if (vertical) {
        ctx.font = cssFont(this.props.font);
        const layout = this.layoutVertical(ctx, canvas);
        const origin = useLayoutAlignment
          ? { x, y }
          : this.anchorBlock(x, y, layout.width, layout.height);
        if (box) {
          this.applyTransform(
            ctx,
            { x: origin.x, y: origin.y, width: layout.width, height: layout.height },
            extra,
            box,
          );
        } else {
          this.applyTransformAt(ctx, origin.x, origin.y, layout.width, layout.height);
        }

        for (const unit of layout.units) {
          runs.push({
            text: unit.text,
            x: origin.x + unit.x,
            y: origin.y + unit.y,
            maxWidth: w,
            offset: unit.startOffset,
            align: "left",
          });
        }
      } else if (this.props?.multiline?.enabled) {
        if (box) this.applyTransform(ctx, box, extra);
        else this.applyTransformAt(ctx, x, y, w, h);
        const words = unwrap(this.props.text).split(" ");

        let lines: Array<{ text: string; x: number; y: number; startOffset: number }> = [];

        for (let fontSize = 1; fontSize <= this.props.font.size; fontSize++) {
          const lineHeight = fontSize * (this.props.multiline.spacing || 1.1);

          ctx.font = cssFont(this.props.font, fontSize);

          const xm = x;
          let ym = y;
          lines = [];
          let line = "";
          let charOffset = 0; // Track position in original text

          for (const word of words) {
            const linePlus = `${line + word} `;
            if (ctx.measureText(linePlus).width > w) {
              lines.push({ text: line, x: xm, y: ym, startOffset: charOffset });
              charOffset += line.length;
              line = `${word} `;
              ym += lineHeight;
            } else {
              line = linePlus;
            }
          }
          lines.push({ text: line, x: xm, y: ym, startOffset: charOffset });
          if (ym > ym + h) break;
        }
        for (const line of lines) {
          runs.push({
            text: line.text,
            x: line.x,
            y: line.y,
            maxWidth: w,
            offset: line.startOffset,
          });
        }
      } else {
        ctx.font = cssFont(this.props.font);
        if (box) this.applyTransform(ctx, this.lineBox(ctx, x, y, w, h), extra, box);
        else this.applyTransformAt(ctx, x, y, w, h);
        runs.push({ text: unwrap(this.props.text), x, y, maxWidth: w, offset: 0 });
      }

      // An outline with a place or colour of its own is composed around the filled text.
      const outlined = isExtendedStroke(this.props.stroke)
        ? undefined
        : (this.props.stroke as ShapeStrokeOptions | undefined);
      const draw = (target: ICanvasRenderingContext2D) => {
        for (const run of runs) {
          this.drawText(
            this.props,
            target,
            fillStyle,
            run.text,
            run.x,
            run.y,
            run.maxWidth,
            run.offset,
            run.align,
            outlined,
          );
        }
      };

      if (decor) {
        const font = ctx.font;
        composeLayer({
          ctx,
          canvas,
          adapter,
          props: this.props,
          decor,
          color: fillStyle,
          shape: {
            box: this.runsBox(ctx, runs),
            prepare: (target) => {
              target.font = font;
              setup(target);
            },
            fill: (target) => {
              for (const run of runs) target.fillText(run.text, run.x, run.y, run.maxWidth);
            },
            stroke: (target) => {
              for (const run of runs) target.strokeText(run.text, run.x, run.y, run.maxWidth);
            },
            content: draw,
          },
        });
      } else {
        draw(ctx);
      }
      ctx.closePath();
    } finally {
      ctx.restore();
    }
  }

  /** A box that surely holds the runs, whatever their alignment and baseline. */
  private runsBox(
    ctx: ICanvasRenderingContext2D,
    runs: TextRun[],
  ): { x: number; y: number; width: number; height: number } | undefined {
    const size = this.props.font.size;
    let left = Number.POSITIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const run of runs) {
      const width = ctx.measureText(run.text).width + size / 2;
      left = Math.min(left, run.x - width);
      right = Math.max(right, run.x + width);
      top = Math.min(top, run.y - size * 1.5);
      bottom = Math.max(bottom, run.y + size * 1.5);
    }
    if (!(right > left)) return undefined;
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  /**
   * The box a single line of text takes up, for the pivot of `transform.origin`.
   *
   * The line is as wide as the text measures and as tall as the font; where the box sits follows
   * `align` and `baseline`, which decide how the text hangs from `(x, y)`. A transform without an
   * `origin` does not use this box.
   */
  private lineBox(
    ctx: ICanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): { x: number; y: number; width: number; height: number } {
    const transform = this.props.transform as { origin?: unknown; skew?: unknown } | undefined;
    // Measuring costs a little; only a transform with a pivot needs it.
    if (!transform || (transform.origin === undefined && transform.skew === undefined)) {
      return { x, y, width: w, height: h };
    }

    const metrics = ctx.measureText(unwrap(this.props.text)) as TextMetrics;
    const size = this.props.font.size;
    const ascent = metrics.fontBoundingBoxAscent ?? size * 0.8;
    const descent = metrics.fontBoundingBoxDescent ?? size * 0.2;
    const width = metrics.width;
    const height = ascent + descent;

    const align = String(ctx.textAlign);
    const left =
      align === "center" ? x - width / 2 : align === "right" || align === "end" ? x - width : x;

    const baseline = String(ctx.textBaseline);
    let top = y - ascent;
    if (baseline === "top") top = y;
    else if (baseline === "hanging") top = y - ascent * 0.2;
    else if (baseline === "middle") top = y - height / 2;
    else if (baseline === "bottom" || baseline === "ideographic") top = y - height;

    return { x: left, y: top, width, height };
  }

  /**
   * Draws the text on the canvas.
   * @param {ITextProps} [props] - The properties of the text layer.
   * @param {SKRSContext2D} [ctx] - The canvas rendering context.
   * @param {string | CanvasGradient | CanvasPattern}  [fillStyle] - The fill style for the text.
   * @param {string} [text] - The text content.
   * @param {number} [x] - The x-coordinate of the text.
   * @param {number} [y] - The y-coordinate of the text.
   * @param {number} [w] - The width of the text area.
   * @param {number} [textOffset] - The offset of this text segment in the original full text (for multiline support).
   * @param {string} [align] - Alignment this segment is drawn with. Vertical text
   * passes `left` because the layout has already resolved the final position.
   */
  private drawText(
    props: ITextProps,
    ctx: ICanvasRenderingContext2D,
    fillStyle: string | CanvasGradient | CanvasPattern,
    text: string,
    x: number,
    y: number,
    w: number,
    textOffset = 0,
    align: string = props.align as string,
    stroke?: StrokeOptions,
  ) {
    // If no substring colors are defined, draw normally
    if (!props.subStringColors || props.subStringColors.length === 0) {
      DrawUtils.fillStyle(ctx, fillStyle, stroke);
      if (stroke) {
        ctx.strokeText(text, x, y, w);
      } else {
        ctx.fillText(text, x, y, w);
      }
      return;
    }

    // Draw text with substring colors
    const textLength = text.length;
    let currentX = x;

    // Save original text alignment and set to left for manual positioning
    const originalAlign = ctx.textAlign;
    ctx.textAlign = "left";

    // Adjust starting X based on text alignment
    const alignValue = align;
    if (alignValue === TextAlign.Center || alignValue === "center") {
      const totalWidth = ctx.measureText(text).width;
      currentX = x - totalWidth / 2;
    } else if (
      alignValue === TextAlign.Right ||
      alignValue === "right" ||
      alignValue === TextAlign.End ||
      alignValue === "end"
    ) {
      const totalWidth = ctx.measureText(text).width;
      currentX = x - totalWidth;
    }

    // Create segments based on substring colors
    const segments: Array<{ text: string; color: string; start: number; end: number }> = [];

    // Sort substring colors by start position
    const sortedColors = [...props.subStringColors].sort((a, b) => a.start - b.start);

    let currentIndex = 0;

    for (const subColor of sortedColors) {
      // Adjust positions based on textOffset (for multiline support)
      const globalStart = subColor.start;
      const globalEnd = subColor.end;
      const lineStart = textOffset;
      const lineEnd = textOffset + textLength;

      // Skip if this color segment doesn't overlap with current line
      if (globalEnd <= lineStart || globalStart >= lineEnd) {
        continue;
      }

      // Calculate local positions within this line
      const localStart = Math.max(0, globalStart - lineStart);
      const localEnd = Math.min(textLength, globalEnd - lineStart);

      // Add base color segment before this substring color
      if (currentIndex < localStart) {
        segments.push({
          text: text.substring(currentIndex, localStart),
          color: fillStyle as string,
          start: currentIndex,
          end: localStart,
        });
      }

      // Add colored substring
      if (localStart < localEnd) {
        segments.push({
          text: text.substring(localStart, localEnd),
          color: parseFillStyle(ctx, subColor.color, {
            debug: false,
            layer: { width: w, height: 0, x: 0, y: 0, align: "center" },
          }) as string,
          start: localStart,
          end: localEnd,
        });
        currentIndex = localEnd;
      }
    }

    // Add remaining text with base color
    if (currentIndex < textLength) {
      segments.push({
        text: text.substring(currentIndex),
        color: fillStyle as string,
        start: currentIndex,
        end: textLength,
      });
    }

    // Draw each segment
    for (const segment of segments) {
      if (segment.text.length === 0) continue;

      const segmentWidth = ctx.measureText(segment.text).width;
      DrawUtils.fillStyle(ctx, segment.color, stroke);

      if (stroke) {
        ctx.strokeText(segment.text, currentX, y);
      } else {
        ctx.fillText(segment.text, currentX, y);
      }

      currentX += segmentWidth;
    }

    // Restore original text alignment
    ctx.textAlign = originalAlign;
  }

  /**
   * Converts the Text layer to a JSON representation.
   * @returns {IText} The JSON representation of the Text layer.
   */
  public toJSON(): IText {
    const data = super.toJSON();
    const copy: any = { ...data.props };

    for (const key of ["x", "y", "size.width", "size.height", "fillStyle"]) {
      if (copy[key] && typeof copy[key] === "object" && "toJSON" in copy[key]) {
        copy[key] = copy[key].toJSON();
      }
    }

    return { ...data, props: copy } as IText;
  }

  /**
   * Validates the properties of the Text layer.
   * @param {ITextProps} [data] - The properties to validate.
   * @returns {ITextProps} The validated properties.
   */
  protected validateProps(data: ITextProps): ITextProps {
    return {
      ...super.validateProps(data),
      color: data.color || "#000000",
      text: data.text || "",
      font: {
        family: data.font?.family || "Arial",
        size: data.font?.size || 16,
        weight: data.font?.weight || FontWeight.Regular,
      },
      multiline: {
        enabled: data.multiline?.enabled || false,
        spacing: data.multiline?.spacing || 1.1,
      },
      size: {
        width: data.size?.width || 0,
        height: data.size?.height || 0,
      },
      align: data.align || TextAlign.Left,
      vertical: {
        mode: data.vertical?.mode || VerticalTextMode.Words,
        columns: data.vertical?.columns || ColumnDirection.RightToLeft,
        gap: data.vertical?.gap ?? 0,
      },
    };
  }
}
