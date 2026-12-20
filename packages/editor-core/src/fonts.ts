/** A font family the scene uses, with the weights it uses it in. */
export interface FontUse {
  family: string;
  weights: number[];
}

/** Where a family comes from: the system, the fonts bundled with LazyCanvas, or Google Fonts. */
export type FontSource = "system" | "bundled" | "google";

const SYSTEM = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "arial",
  "helvetica",
  "verdana",
  "tahoma",
  "trebuchet ms",
  "georgia",
  "times new roman",
  "courier new",
]);

/** The families of `@nmmty/lazycanvas/fonts`. */
const BUNDLED = new Set(["geist", "geistmono"]);

/** The first family of a CSS family list, unquoted: `"Inter", sans-serif` → `Inter`. */
export function primaryFamily(family: string): string {
  return (family.split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "");
}

export function fontSource(family: string): FontSource {
  const name = primaryFamily(family).toLowerCase();
  if (SYSTEM.has(name)) return "system";
  if (BUNDLED.has(name)) return "bundled";
  return "google";
}

function weightOf(weight: unknown): number {
  const n = typeof weight === "number" ? weight : Number(weight);
  if (Number.isFinite(n) && n > 0) return n;
  if (weight === "bold") return 700;
  return 400;
}

/** The families the layers are drawn in, from their `font` props. */
export function fontsOf(layers: readonly unknown[]): FontUse[] {
  const byFamily = new Map<string, Set<number>>();
  for (const layer of layers) {
    const font = (layer as { props?: { font?: { family?: unknown; weight?: unknown } } }).props
      ?.font;
    if (!font || typeof font.family !== "string") continue;
    const family = primaryFamily(font.family);
    if (!family) continue;
    if (!byFamily.has(family)) byFamily.set(family, new Set());
    byFamily.get(family)!.add(weightOf(font.weight));
  }
  return [...byFamily].map(([family, weights]) => ({
    family,
    weights: [...weights].sort((a, b) => a - b),
  }));
}

/** The Google Fonts stylesheet of a family in some weights. */
export function googleFontsUrl(family: string, weights: readonly number[]): string {
  const name = encodeURIComponent(primaryFamily(family)).replace(/%20/g, "+");
  const list = [...new Set(weights)].sort((a, b) => a - b).join(";");
  return `https://fonts.googleapis.com/css2?family=${name}:wght@${list}&display=swap`;
}

const WEIGHT_NAMES: Record<number, string> = {
  100: "Thin",
  200: "ExtraLight",
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "SemiBold",
  700: "Bold",
  800: "ExtraBold",
  900: "Black",
};

/** Where a downloaded Google font file is expected: `./fonts/Inter-SemiBold.ttf`. */
export function fontFilePath(family: string, weight: number): string {
  return `./fonts/${primaryFamily(family).replace(/\s+/g, "")}-${WEIGHT_NAMES[weight] ?? weight}.ttf`;
}
