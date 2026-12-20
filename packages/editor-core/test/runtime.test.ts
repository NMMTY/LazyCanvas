import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import { Scene } from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";
import { SourceModel, runSource } from "../src";

const profile = readFileSync(resolve(__dirname, "fixtures/profile.tsx"), "utf8");

describe("runSource", () => {
  it("builds the layers of a scene and maps them to their elements", async () => {
    const out = runSource(profile);
    if (!out.ok) throw new Error(JSON.stringify(out.diagnostics));
    const { result } = out;
    expect(result.width).toBe(900);
    expect(result.height).toBe(350);
    expect(result.roots).toHaveLength(1);
    const stat = result.layers.filter((l) => result.sourceOf(l)?.count === 4);
    // The four stat boxes from `.map()`, each with an image, a group and a text.
    expect(stat.length).toBe(16);
    const model = new SourceModel(profile);
    for (const layer of result.layers) {
      const src = result.sourceOf(layer);
      expect(src).toBeDefined();
      expect(model.element(src!.element)).toBeDefined();
    }
    const scene = new Scene(result.width, result.height, { adapter: new NodeCanvasAdapter() });
    for (const root of result.roots) scene.load(root);
    await scene.renderFrame(0);
  });
});
