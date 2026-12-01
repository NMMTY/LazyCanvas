import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { Group, Morph, Scene, createSignal } from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";

const adapter = new NodeCanvasAdapter();

function alphaAt(scene: Scene, x: number, y: number, width = 40) {
  return scene.getImageData()[(y * width + x) * 4 + 3];
}

describe("opacity 0", () => {
  it("hides a layer", async () => {
    const scene = new Scene(40, 40, { adapter });
    scene.load(
      new Group({}).add(
        new Morph({
          color: "#ff0000",
          size: { width: 40, height: 40 },
          position: { x: 0, y: 0 },
          centring: "none",
          opacity: 0,
        }),
      ),
    );
    await scene.renderFrame(0);
    expect(alphaAt(scene, 20, 20)).toBe(0);
  });

  it("is where a fade-in starts", async () => {
    const opacity = createSignal(0);
    const scene = new Scene(40, 40, { adapter });
    scene.load(
      new Group({}).add(
        new Morph({
          color: "#ff0000",
          size: { width: 40, height: 40 },
          position: { x: 0, y: 0 },
          centring: "none",
          opacity,
        }),
      ),
    );
    scene.addAnimation(() => opacity.to(1, 1));
    await scene.renderFrame(0);
    expect(alphaAt(scene, 20, 20)).toBe(0);
    await scene.renderFrame(1);
    expect(alphaAt(scene, 20, 20)).toBe(255);
  });
});
