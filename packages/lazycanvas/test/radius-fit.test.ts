import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { Group, Morph, Scene } from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";

const adapter = new NodeCanvasAdapter();

async function draw(width: number, height: number, radius: number | string) {
  const scene = new Scene(width + 20, height + 20, { adapter });
  scene.load(
    new Group({}).add(
      new Morph({
        color: "#ff0000",
        size: { width, height, radius: { all: radius as number } },
        position: { x: 10, y: 10 },
        centring: "none",
      }),
    ),
  );
  await scene.renderFrame(0);
  const data = scene.getImageData();
  const W = width + 20;
  return (x: number, y: number) => data[(y * W + x) * 4 + 3];
}

describe("a radius that is larger than the sides allow", () => {
  it("gives a pill, not spikes, when it is 50% of the width of a layer that is wider than it is tall", async () => {
    // 440 x 70 with a radius of 220 (50% of the width): every corner is shrunk to 35, a pill.
    const alpha = await draw(440, 70, "50%");
    expect(alpha(10, 10)).toBe(0); // the top-left corner is cut off
    expect(alpha(230, 45)).toBe(255); // the middle
    expect(alpha(10 + 4, 45)).toBe(255); // the left end is round, not pinched
    expect(alpha(10 + 436, 45)).toBe(255); // and so is the right one
    expect(alpha(10 + 60, 10 + 2)).toBe(255); // the flat top starts where the round end stops
    expect(alpha(10 + 60, 10 + 68)).toBe(255); // and the flat bottom
  });

  it("leaves a radius that fits alone", async () => {
    const alpha = await draw(100, 40, 8);
    expect(alpha(10, 10)).toBe(0);
    expect(alpha(10 + 12, 10 + 1)).toBe(255);
  });
});
