import {
  type AnyPatternType,
  FillType,
  type ICanvas,
  type ICanvasAdapter,
  type ICanvasRenderingContext2D,
  PatternType,
} from "../../types";
import { LazyError, contextRatio, loadImageFallback } from "../../utils";
import { LazyCanvas } from "../LazyCanvas";
import type { Group } from "../components/Group";
import { ModernRenderPipeline } from "../managers/pipelines/ModernRenderPipeline";
import { serializeCanvas } from "./serialize";

/**
 * A small scene to tile: `layers` drawn on a canvas of `width` × `height`, with the adapter of the
 * canvas the pattern is drawn on (so the same code works in Node.js and in the browser).
 *
 * @example
 * ```tsx
 * const checker = new Pattern({
 *   props: {
 *     type: "repeat",
 *     src: {
 *       width: 20,
 *       height: 20,
 *       layers: (
 *         <Group>
 *           <Morph color="#334155" size={{ width: 10, height: 10 }} position={{ x: 0, y: 0 }} centring="none" />
 *         </Group>
 *       ),
 *     },
 *   },
 * });
 * ```
 */
export interface PatternScene {
  width: number;
  height: number;
  /** A layer tree, or several. With `@nmmty/adapter-react`, JSX elements work too. */
  layers: unknown;
}

/** Whether a pattern source is a {@link PatternScene}. */
export function isPatternScene(src: unknown): src is PatternScene {
  return (
    typeof src === "object" &&
    src !== null &&
    !(src instanceof LazyCanvas) &&
    "layers" in src &&
    typeof (src as PatternScene).width === "number" &&
    typeof (src as PatternScene).height === "number"
  );
}

/** Interface representing a pattern. */
export interface IPattern {
  fillType: FillType;
  type: AnyPatternType;
  src: string | LazyCanvas | PatternScene;
}

type TileLayer = { toJSON(): unknown };

function layersOf(scene: PatternScene): TileLayer[] {
  const list = (Array.isArray(scene.layers) ? scene.layers : [scene.layers]).flat(
    Number.POSITIVE_INFINITY,
  );
  for (const layer of list) {
    if (!layer || typeof (layer as TileLayer).toJSON !== "function") {
      throw new LazyError(
        "The layers of a pattern scene must be layers (with @nmmty/adapter-react, JSX elements of layers).",
      );
    }
  }
  return list as TileLayer[];
}

/** The canvas each pattern scene is drawn on, kept for as long as the scene is used. */
const tiles = new WeakMap<
  PatternScene,
  { canvas: LazyCanvas; adapter: ICanvasAdapter; ratio: number; layers: TileLayer[] }
>();

/** Draws a pattern scene with `adapter` at `ratio` device pixels per pixel, and returns its canvas. */
async function drawTile(
  scene: PatternScene,
  adapter: ICanvasAdapter,
  ratio: number,
): Promise<ICanvas> {
  if (!(scene.width > 0) || !(scene.height > 0)) {
    throw new LazyError("A pattern scene needs a positive width and height");
  }
  const layers = layersOf(scene);
  let entry = tiles.get(scene);
  if (
    !entry ||
    entry.adapter !== adapter ||
    entry.ratio !== ratio ||
    entry.canvas.options.width !== scene.width ||
    entry.canvas.options.height !== scene.height ||
    entry.layers.length !== layers.length ||
    entry.layers.some((l, i) => l !== layers[i])
  ) {
    const canvas = new LazyCanvas(ModernRenderPipeline, { adapter, pixelRatio: ratio }).create(
      scene.width,
      scene.height,
    );
    for (const layer of layers) canvas.manager.layers.add(layer as unknown as Group);
    entry = { canvas, adapter, ratio, layers };
    tiles.set(scene, entry);
  }
  const { canvas } = entry;
  if (canvas.manager.layout.ready) await canvas.manager.layout.ready;
  const ctx = canvas.ctx as ICanvasRenderingContext2D & { resetTransform?: () => void };
  ctx.resetTransform?.();
  ctx.clearRect(0, 0, canvas.canvas.width, canvas.canvas.height);
  await canvas.manager.render.render("ctx");
  return canvas.canvas;
}

/**
 * A repeating image fill, usable wherever a color is accepted.
 *
 * @example
 * ```ts
 * new Morph({
 *   color: new Pattern().setSrc("https://example.com/tile.png").setType("repeat"),
 *   size: { width: 200, height: 200 },
 * });
 * ```
 */
export class Pattern implements IPattern {
  fillType: FillType = FillType.Pattern;
  type: AnyPatternType;
  src: string | LazyCanvas | PatternScene;

  constructor(opts?: { props?: Partial<IPattern> }) {
    this.type = opts?.props?.type || PatternType.Repeat;
    this.src = opts?.props?.src || "";
  }

  /**
   * Sets the repetition mode.
   *
   * @param {AnyPatternType} type - `repeat`, `repeat-x`, `repeat-y` or `no-repeat`.
   * @returns {this} The current instance for chaining.
   */
  setType(type: AnyPatternType): this {
    this.type = type;
    return this;
  }

  /**
   * Sets the pattern source.
   *
   * @param {string | LazyCanvas | PatternScene} src - An image URL, another canvas, or a scene of layers to tile.
   * @returns {this} The current instance for chaining.
   */
  setSrc(src: string | LazyCanvas | PatternScene): this {
    this.src = src;
    return this;
  }

  /**
   * Resolves the pattern into a fill style for `ctx`.
   *
   * @param {ICanvasRenderingContext2D} ctx - The target context.
   * @param {object} [opts] - Where to find the adapter used to load the image: `adapter`, or the layers `manager` that carries it. An adapter itself is accepted too.
   */
  async draw(
    ctx: ICanvasRenderingContext2D,
    opts?: ICanvasAdapter | { adapter?: ICanvasAdapter; manager?: { adapter?: ICanvasAdapter } },
  ): Promise<any> {
    if (!this.src) throw new LazyError("Pattern source is not set");

    if (this.src instanceof LazyCanvas) {
      const canvas = await this.src.manager.render.render("canvas");
      return ctx.createPattern(canvas as any, this.type);
    }

    const adapter = opts && "loadImage" in opts ? opts : (opts?.adapter ?? opts?.manager?.adapter);

    if (isPatternScene(this.src)) {
      if (!adapter)
        throw new LazyError(
          "A pattern scene is drawn with the adapter of its canvas: none was given",
        );
      // As sharp as the canvas it fills: drawn at its pixel ratio and scaled back, where a pattern
      // can be scaled.
      const ratio = contextRatio(ctx);
      let pattern = ctx.createPattern(
        (await drawTile(this.src, adapter, ratio)) as any,
        this.type,
      ) as {
        setTransform?: (m: object) => void;
      } | null;
      if (ratio !== 1) {
        if (typeof pattern?.setTransform === "function") {
          pattern.setTransform({ a: 1 / ratio, b: 0, c: 0, d: 1 / ratio, e: 0, f: 0 });
        } else {
          pattern = ctx.createPattern((await drawTile(this.src, adapter, 1)) as any, this.type);
        }
      }
      return pattern;
    }

    const image = adapter ? await adapter.loadImage(this.src) : await loadImageFallback(this.src);
    return ctx.createPattern(image, this.type);
  }

  /** Serialises the pattern. */
  toJSON(): IPattern {
    let src = this.src;
    if (this.src instanceof LazyCanvas) {
      // @ts-ignore
      src = serializeCanvas(this.src);
    } else if (isPatternScene(this.src)) {
      src = {
        width: this.src.width,
        height: this.src.height,
        layers: layersOf(this.src).map((layer) => layer.toJSON()),
      };
    }
    return {
      fillType: this.fillType,
      type: this.type,
      src: src,
    };
  }
}
