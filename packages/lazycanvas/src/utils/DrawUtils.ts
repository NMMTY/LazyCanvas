import { type Signal, unwrap } from "../core/Signal";
import type { ICanvasRenderingContext2D } from "../types";
import type { StrokeOptions } from "../types";

export class DrawUtils {
  static drawShadow(ctx: ICanvasRenderingContext2D, shadow: any) {
    if (shadow) {
      ctx.shadowColor = shadow.color;
      ctx.shadowBlur = shadow.blur || 0;
      ctx.shadowOffsetX = shadow.offsetX || 0;
      ctx.shadowOffsetY = shadow.offsetY || 0;
    }
  }

  /**
   * Adds a rectangle with rounded corners to the current path.
   *
   * One call into the canvas where the corners drawn by hand (`moveTo` and four `arcTo`) were five. Radii that
   * are too large for the sides are made smaller together until they fit, as in CSS. A context with no `roundRect`
   * has the corners drawn by hand.
   */
  static roundedRect(
    ctx: ICanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    rad: {
      leftTop?: number;
      rightTop?: number;
      rightBottom?: number;
      leftBottom?: number;
      all?: number;
    },
  ) {
    let topLeft = Math.max(0, rad.leftTop || rad.all || 0);
    let topRight = Math.max(0, rad.rightTop || rad.all || 0);
    let bottomRight = Math.max(0, rad.rightBottom || rad.all || 0);
    let bottomLeft = Math.max(0, rad.leftBottom || rad.all || 0);

    // Radii that do not fit the sides are all made smaller by the same factor, until they do (this is what CSS
    // does). Without it a `"50%"` radius on a layer wider than it is tall pinches the ends into spikes.
    let factor = 1;
    for (const [sum, side] of [
      [topLeft + topRight, w],
      [bottomLeft + bottomRight, w],
      [topLeft + bottomLeft, h],
      [topRight + bottomRight, h],
    ] as const) {
      if (sum > side) factor = Math.min(factor, side / sum);
    }
    if (factor < 1) {
      topLeft *= factor;
      topRight *= factor;
      bottomRight *= factor;
      bottomLeft *= factor;
    }

    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, [topLeft, topRight, bottomRight, bottomLeft]);
      return;
    }

    ctx.moveTo(x + w / 2, y);
    ctx.arcTo(x + w, y, x + w, y + h / 2, topRight);
    ctx.arcTo(x + w, y + h, x + w / 2, y + h, bottomRight);
    ctx.arcTo(x, y + h, x, y + h / 2, bottomLeft);
    ctx.arcTo(x, y, x + w / 2, y, topLeft);
    ctx.closePath();
  }

  static opacity(ctx: ICanvasRenderingContext2D, opacity: number | Signal<number> = 1) {
    const opacityValue = unwrap(opacity);

    if (opacityValue < 1) {
      ctx.globalAlpha = opacityValue;
    }
  }

  static filters(ctx: ICanvasRenderingContext2D, filters: string | null | undefined) {
    if (filters) {
      ctx.filter = filters;
    }
  }

  static fillStyle(
    ctx: ICanvasRenderingContext2D,
    color: string | CanvasGradient | CanvasPattern,
    fillStyle?: StrokeOptions,
  ) {
    if (fillStyle) {
      ctx.lineWidth = fillStyle.width;
      ctx.lineCap = fillStyle.cap || "butt";
      ctx.lineJoin = fillStyle.join || "miter";
      ctx.miterLimit = fillStyle.miterLimit || 10;
      if (fillStyle.dash) {
        ctx.setLineDash(fillStyle.dash);
        ctx.lineDashOffset = fillStyle.dashOffset || 0;
      }
      ctx.strokeStyle = color;
    } else {
      ctx.fillStyle = color;
    }
  }
}
