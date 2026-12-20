import { Link } from "@nmmty/lazycanvas";
import { type CodeValue, cleanNumber, toCodeValue } from "./values";

/**
 * The units a length can be written in. `vw`, `vh`, `vmin` and `vmax` are the whole width,
 * height, shorter or longer side of the canvas (of the layer, for a value inside it); `link` is
 * the size or position of another layer, by its id.
 */
export type Unit = "px" | "%" | "vw" | "vh" | "vmin" | "vmax" | "auto" | "link";

export type LinkKind = "width" | "height" | "x" | "y";

/** A length as the code writes it. */
export interface UnitValue {
  unit: Unit;
  /** Pixels for `px`, the share for `%`, the spacing added to the other layer for `link`. */
  amount: number;
  /** `px` written as a string (`"12px"`) rather than a number. */
  pxString?: boolean;
  link?: { source: string; type: LinkKind; form: "class" | "string" };
}

const PERCENT = /^(-?\d+(?:\.\d+)?)%$/;
const PIXELS = /^(-?\d+(?:\.\d+)?)px$/;
const KEYWORD = /^(vw|vh|vmin|vmax|auto)$/;
const LINK = /^link-(w|h|x|y)-([A-Za-z0-9_]+)-(\d+(?:\.\d+)?)$/;
const LINK_KIND: Record<string, LinkKind> = { w: "width", h: "height", x: "x", y: "y" };

/** How a length is written, or `null` when it is not one the editor knows. */
export function readUnit(value: unknown): UnitValue | null {
  if (typeof value === "number") return { unit: "px", amount: value };
  if (value instanceof Link) {
    const spacing = value.additionalSpacing;
    return {
      unit: "link",
      amount: typeof spacing === "number" ? spacing : 0,
      link: { source: value.source, type: value.type as LinkKind, form: "class" },
    };
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  let m = PERCENT.exec(text);
  if (m) return { unit: "%", amount: Number(m[1]) };
  m = PIXELS.exec(text);
  if (m) return { unit: "px", amount: Number(m[1]), pxString: true };
  m = KEYWORD.exec(text);
  if (m) return { unit: m[1] as Unit, amount: 0 };
  m = LINK.exec(text);
  if (m) {
    return {
      unit: "link",
      amount: Number(m[3]),
      link: { source: m[2], type: LINK_KIND[m[1]], form: "string" },
    };
  }
  return null;
}

/** The code for a length. */
export function writeUnit(value: UnitValue): CodeValue {
  const amount = cleanNumber(value.amount);
  switch (value.unit) {
    case "px":
      return value.pxString ? `${amount}px` : amount;
    case "%":
      return `${amount}%`;
    case "link": {
      const link = value.link ?? { source: "", type: "width" as LinkKind, form: "class" as const };
      // The short form only takes ids of letters, digits and `_`, and no negative spacing.
      if (link.form === "string" && /^[A-Za-z0-9_]+$/.test(link.source) && amount >= 0) {
        return `link-${link.type[0]}-${link.source}-${amount}`;
      }
      return toCodeValue(
        new Link({ props: { source: link.source, type: link.type, additionalSpacing: amount } }),
      );
    }
    default:
      return value.unit;
  }
}

/** Whether a unit takes a number. */
export function unitHasAmount(unit: Unit): boolean {
  return unit === "px" || unit === "%" || unit === "link";
}

/**
 * The same length in another unit, as near as can be: `pixels` is what it measures now, `base`
 * what 100% is.
 */
export function convertUnit(
  value: UnitValue,
  unit: Unit,
  pixels: number,
  base: number,
  link?: UnitValue["link"],
): UnitValue {
  switch (unit) {
    case "px":
      return { unit, amount: Math.round(pixels), pxString: value.pxString };
    case "%":
      return { unit, amount: base ? cleanNumber(Math.round((pixels / base) * 1000) / 10) : 100 };
    case "link":
      return {
        unit,
        amount: 0,
        link: value.link ?? link ?? { source: "", type: "width", form: "class" },
      };
    default:
      return { unit, amount: 0 };
  }
}
