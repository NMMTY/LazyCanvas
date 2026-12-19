import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { Group, Morph, Scene } from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";

/**
 * Behaves like `new BrowserCanvasAdapter(element)`: `createCanvas` hands out the one canvas that is
 * on the page, resized, and only `createSurface` makes a new one.
 */
class OnScreenAdapter extends NodeCanvasAdapter {
  private readonly screen = super.createCanvas(1, 1);

  override createCanvas(width: number, height: number) {
    this.screen.width = width;
    this.screen.height = height;
    return this.screen;
  }

  createSurface(width: number, height: number) {
    return super.createCanvas(width, height);
  }
}

const box = (color: string, x: number, y: number) =>
  new Morph({
    color,
    size: { width: 30, height: 30 },
    position: { x, y },
    centring: "none",
    cache: true,
  });

/** Flat fills, which the cache paints from a mask, and a translucent one among them, which takes one more surface. */
const layers = () => [
  new Group().add(box("#ff0000", 5, 5), box("#00ff0080", 45, 5), box("#0000ff", 25, 45)),
];

async function frames(adapter: NodeCanvasAdapter, options: object) {
  const scene = new Scene(80, 80, { adapter, ...options });
  const drawn: number[][] = [];
  const content = layers();
  for (let i = 0; i < 4; i++) {
    await scene.renderLatest(0, content as never);
    drawn.push(Array.from(scene.getImageData()));
  }
  return { scene, drawn };
}

describe("an adapter that draws on a canvas of the page", () => {
  it("keeps the picture when layers are cached", async () => {
    const plain = await frames(new NodeCanvasAdapter(), {});
    const cached = await frames(new OnScreenAdapter(), { cache: true });
    expect(cached.scene.lazyCanvas.cache?.stats.misses).toBeGreaterThan(0);
    expect(cached.scene.lazyCanvas.cache?.stats.hits).toBeGreaterThan(0);
    expect(cached.drawn).toEqual(plain.drawn);
  });

  it("keeps the picture when layers are baked", async () => {
    const plain = await frames(new NodeCanvasAdapter(), {});
    const baked = await frames(new OnScreenAdapter(), { bake: { always: true } });
    expect(baked.scene.bakeStats()?.blits).toBeGreaterThan(0);
    expect(baked.drawn).toEqual(plain.drawn);
  });
});
