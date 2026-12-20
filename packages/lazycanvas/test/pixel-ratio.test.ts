import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { describe, expect, it } from "vitest";
import { Group, Morph, Scene, Text } from "../src";

const adapter = new NodeCanvasAdapter();

function tree() {
  return new Group({}).add(
    new Morph({
      color: "#ff0000",
      size: { width: 20, height: 20 },
      position: { x: 10, y: 10 },
      centring: "none",
    }),
    new Morph({
      color: "#0000ff",
      size: { width: "50%", height: 10 },
      position: { x: 0, y: 40 },
      centring: "none",
    }),
    new Text({
      text: "Hi",
      color: "#ffffff",
      font: { family: "sans-serif", size: 12, weight: 400 },
      align: "left",
      position: { x: 60, y: 10 },
    }),
  );
}

async function draw(pixelRatio?: number) {
  const scene = new Scene(100, 60, { adapter, pixelRatio });
  scene.load(tree());
  await scene.renderFrame(0);
  const data = scene.getImageData();
  const at = (x: number, y: number) => {
    const i = (y * scene.width + x) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };
  return { scene, at };
}

describe("pixelRatio", () => {
  it("draws the same scene on a canvas that many times larger", async () => {
    const one = await draw();
    const two = await draw(2);
    expect([one.scene.width, one.scene.height]).toEqual([100, 60]);
    expect([two.scene.width, two.scene.height]).toEqual([200, 120]);
    expect(two.at(2 * 15, 2 * 15)).toEqual([255, 0, 0, 255]);
    expect(two.at(2 * 35, 2 * 15)[3]).toBe(0);
    // `50%` is half of the scene, not of the larger canvas.
    expect(two.at(2 * 45, 2 * 45)).toEqual([0, 0, 255, 255]);
    expect(two.at(2 * 55, 2 * 45)[3]).toBe(0);
    // Layers keep their sizes and places in scene pixels.
    const morph = two.scene.layerAt({ x: 15, y: 15 });
    expect(morph?.worldBounds()).toMatchObject({ x: 10, y: 10, width: 20, height: 20 });
    // Every pixel of the 1× picture is a 2×2 block of the 2× one (inside the shapes).
    expect(two.at(2 * 12 + 1, 2 * 12 + 1)).toEqual(one.at(12, 12));
  });

  it("draws every frame the same with the cache on, transforms and effects", async () => {
    const scene = new Scene(100, 60, { adapter, pixelRatio: 2, cache: true });
    const t = tree();
    t.add(
      new Morph({
        color: "#00ff00",
        size: { width: 20, height: 20 },
        position: { x: 70, y: 35 },
        centring: "none",
        transform: { rotate: 45 },
        effects: [{ type: "glow", color: "#ffffff", blur: 4 }],
      }),
    );
    scene.load(t);
    await scene.renderFrame(0);
    const first = scene.getImageData();
    for (const t of [0.1, 0.2, 0.3]) await scene.renderFrame(t);
    const later = scene.getImageData();
    expect(later).toEqual(first);
    const i = (2 * 45 * scene.width + 2 * 80) * 4;
    expect([first[i], first[i + 1], first[i + 2]]).toEqual([0, 255, 0]);
  });

  it("blurs, shadows and filters as much as at 1x", async () => {
    const soft = () =>
      new Group({}).add(
        new Morph({
          color: "#ffffff",
          size: { width: 30, height: 30 },
          position: { x: 20, y: 15 },
          centring: "none",
          shadow: { color: "#ff0000", blur: 8, offsetX: 6, offsetY: 0 },
        }),
        new Morph({
          color: "#ffffff",
          size: { width: 20, height: 20 },
          position: { x: 70, y: 20 },
          centring: "none",
          effects: [{ type: "glow", color: "#00ff00", blur: 6 }],
        }),
        new Morph({
          color: "#0000ff",
          size: { width: 10, height: 10 },
          position: { x: 120, y: 25 },
          centring: "none",
          filter: "blur(3px)",
        }),
      );
    const render = async (pixelRatio: number) => {
      const scene = new Scene(160, 60, { adapter, pixelRatio });
      scene.load(soft());
      await scene.renderFrame(0);
      const data = scene.getImageData();
      return (x: number, y: number) => {
        // The mean of the ratio × ratio block that one pixel of the scene became.
        const sum = [0, 0, 0, 0];
        for (let dy = 0; dy < pixelRatio; dy++)
          for (let dx = 0; dx < pixelRatio; dx++) {
            const i = ((y * pixelRatio + dy) * scene.width + x * pixelRatio + dx) * 4;
            for (let k = 0; k < 4; k++) sum[k] += data[i + k];
          }
        return sum.map((v) => v / (pixelRatio * pixelRatio));
      };
    };
    const one = await render(1);
    const two = await render(2);
    // Outside each shape, where only the shadow, the glow or the blur reaches.
    for (const [x, y] of [
      [56, 30],
      [60, 30],
      [65, 30],
      [93, 30],
      [117, 30],
      [133, 30],
    ]) {
      const a = one(x, y);
      const b = two(x, y);
      for (let k = 0; k < 4; k++) expect(Math.abs(a[k] - b[k])).toBeLessThan(40);
    }
    // The shadow and the glow do reach there.
    expect(one(60, 30)[3]).toBeGreaterThan(20);
    expect(one(93, 30)[3]).toBeGreaterThan(20);
  });

  it("refuses a ratio that is not a positive number", () => {
    expect(() => new Scene(10, 10, { adapter, pixelRatio: 0 })).toThrow(/pixelRatio/);
  });
});
