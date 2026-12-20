import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { describe, expect, it } from "vitest";
import { Group, JSONReader, LazyCanvas, Morph, Pattern, Scene } from "../src";
import { ModernRenderPipeline } from "../src/structures/managers";

const adapter = new NodeCanvasAdapter();

/** A 20 × 20 tile: red in its top-left quarter, clear elsewhere. */
const tile = () => ({
  width: 20,
  height: 20,
  layers: new Group({}).add(
    new Morph({
      color: "#ff0000",
      size: { width: 10, height: 10 },
      position: { x: 0, y: 0 },
      centring: "none",
    }),
  ),
});

function filled(pattern: Pattern) {
  return new Group({}).add(
    new Morph({
      color: pattern,
      size: { width: 60, height: 40 },
      position: { x: 0, y: 0 },
      centring: "none",
    }),
  );
}

async function pixels(tree: Group, pixelRatio = 1) {
  const scene = new Scene(60, 40, { adapter, pixelRatio });
  scene.load(tree);
  await scene.renderFrame(0);
  const data = scene.getImageData();
  return (x: number, y: number) => {
    const i = (y * pixelRatio * scene.width + x * pixelRatio) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };
}

describe("a pattern of layers", () => {
  it("tiles the scene across the layer", async () => {
    const at = await pixels(filled(new Pattern({ props: { type: "repeat", src: tile() } })));
    expect(at(5, 5)).toEqual([255, 0, 0, 255]);
    expect(at(15, 5)[3]).toBe(0);
    expect(at(25, 25)).toEqual([255, 0, 0, 255]);
    expect(at(45, 25)).toEqual([255, 0, 0, 255]);
    expect(at(35, 35)[3]).toBe(0);
  });

  it("draws the same at a pixel ratio", async () => {
    const at = await pixels(filled(new Pattern({ props: { src: tile() } })), 2);
    expect(at(5, 5)).toEqual([255, 0, 0, 255]);
    expect(at(25, 25)).toEqual([255, 0, 0, 255]);
    expect(at(15, 5)[3]).toBe(0);
  });

  it("goes through JSON and back", async () => {
    const canvas = new LazyCanvas(ModernRenderPipeline, { adapter }).create(60, 40);
    canvas.manager.layers.add(filled(new Pattern({ props: { src: tile() } })));
    const json = JSON.parse(
      JSON.stringify({
        options: canvas.options,
        layers: canvas.manager.layers.toArray().map((l) => l.toJSON()),
      }),
    );
    const src = json.layers[0].layers[0].props.color.src;
    expect(src).toMatchObject({ width: 20, height: 20 });
    expect(src.layers[0].layers[0].props.color).toBe("#ff0000");
    const read = JSONReader.read(json, { adapter });
    const morph = (read.manager.layers.toArray()[0] as Group).layers[0] as Morph;
    expect(morph.props.color).toBeInstanceOf(Pattern);
    const at = await pixels(read.manager.layers.toArray()[0] as Group);
    expect(at(25, 25)).toEqual([255, 0, 0, 255]);
  });

  it("says what is wrong with layers that are not layers", async () => {
    const bad = new Pattern({ props: { src: { width: 10, height: 10, layers: { type: "div" } } } });
    const scene = new Scene(60, 40, { adapter });
    scene.load(filled(bad));
    await expect(scene.renderFrame(0)).rejects.toThrow(/must be layers/);
  });
});
