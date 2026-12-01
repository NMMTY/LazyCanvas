import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { Group, Morph, Scene } from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";

describe("a stroked Morph", () => {
  it("has no dot at the start of its outline when the cap is round", async () => {
    const scene = new Scene(80, 60, { adapter: new NodeCanvasAdapter() });
    scene.load(
      new Group({}).add(
        new Morph({
          color: "#ff0000",
          size: { width: 40, height: 30, radius: { all: 8 } },
          position: { x: 10, y: 10 },
          centring: "none",
          stroke: { width: 6, cap: "round" },
        }),
      ),
    );
    await scene.renderFrame(0);
    const data = scene.getImageData();
    // Outside the outline, near the corner where the path starts: nothing is drawn.
    const alpha = (x: number, y: number) => data[(y * 80 + x) * 4 + 3];
    expect(alpha(8, 8)).toBe(0);
    // The outline itself is there.
    expect(alpha(30, 10)).toBeGreaterThan(200);
  });
});
