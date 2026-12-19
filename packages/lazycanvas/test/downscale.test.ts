import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { Group, Image, Scene } from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";
import { downscaled } from "../src/utils/downscale";

/** Notes the size of every off-screen canvas asked for. */
class Counting extends NodeCanvasAdapter {
  readonly made: string[] = [];
  halveImages = true;

  createSurface(width: number, height: number) {
    this.made.push(`${width}x${height}`);
    return super.createCanvas(width, height);
  }
}

/** Black and white columns, one pixel each: shrunk properly they are an even grey. */
function stripes(size: number) {
  const canvas = new NodeCanvasAdapter().createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#000000";
  for (let x = 0; x < size; x += 2) ctx.fillRect(x, 0, 1, size);
  return canvas;
}

describe("shrinking a large image", () => {
  it("halves it until one step is left, and only once", () => {
    const adapter = new Counting();
    const image = stripes(800);
    const first = downscaled(image, 100, 100, adapter);
    expect(adapter.made).toEqual(["400x400", "200x200", "100x100"]);
    expect(first.width).toBe(100);
    expect(downscaled(image, 100, 100, adapter)).toBe(first);
    expect(downscaled(image, 150, 150, adapter).width).toBe(200);
    expect(adapter.made).toHaveLength(3);
  });

  it("leaves alone what is less than twice the size, and what is drawn to nothing", () => {
    const adapter = new Counting();
    const image = stripes(64);
    expect(downscaled(image, 40, 40, adapter)).toBe(image);
    expect(downscaled(image, 200, 200, adapter)).toBe(image);
    expect(downscaled(image, 0, 0, adapter)).toBe(image);
    expect(downscaled(image, 0.01, 0.01, adapter).width).toBe(1);
  });

  it("is what an Image layer does, going by its size on the canvas and by the adapter", async () => {
    const source = stripes(400) as unknown as { toBuffer(type: string): Buffer };
    const src = source.toBuffer("image/png");
    const run = async (props: object, halveImages = true) => {
      const adapter = new Counting();
      adapter.halveImages = halveImages;
      const scene = new Scene(100, 100, { adapter });
      const layer = new Image({ src, size: { width: 50, height: 50 }, ...props } as never);
      await scene.renderLatest(0, [new Group().add(layer)] as never);
      return { made: adapter.made, data: scene.getImageData() };
    };

    const small = await run({ centring: "none" });
    expect(small.made).toEqual(["200x200", "100x100", "50x50"]);
    expect(Math.abs(small.data[(25 * 100 + 25) * 4] - 128)).toBeLessThanOrEqual(2);

    // Twice as large on the canvas, one halving fewer.
    const scaled = await run({ centring: "none", transform: { scale: 2, origin: "top-left" } });
    expect(scaled.made).toEqual(["200x200", "100x100"]);

    // The layer has the last word, either way.
    expect((await run({ downscale: false })).made).toEqual([]);
    expect((await run({}, false)).made).toEqual([]);
    expect((await run({ downscale: true }, false)).made).toHaveLength(3);
  });
});
