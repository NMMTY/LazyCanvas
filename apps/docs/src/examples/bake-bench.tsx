"use client";

import { BrowserCanvasAdapter } from "@nmmty/adapter-browser";
import { Filters, Group, Morph, Polygon, Scene, Text, type ThreadGenerator, chain, createSignal, loop } from "@nmmty/lazycanvas";
import { useEffect, useRef, useState } from "react";
import { Action, Controls } from "./ui";

const W = 960;
const H = 540;

// A template: a lot that never changes (cards with shadows and text, blurred shapes) and a few things that move.
function template(bake: boolean) {
  const scene = new Scene(W, H, { adapter: new BrowserCanvasAdapter(), bake });
  const font = (size: number, weight = 400) => ({ family: "sans-serif", size, weight });
  const layers: (Morph | Text | Polygon)[] = [new Morph({ color: "#18181b", size: { width: W, height: H }, position: { x: 0, y: 0 }, centring: "none" })];

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 24 + col * 186;
      const y = 24 + row * 130;
      layers.push(
        new Morph({
          color: "#27272a",
          size: { width: 170, height: 112, radius: { all: 14 } },
          position: { x, y },
          centring: "none",
          shadow: { color: "#000000aa", blur: 18, offsetX: 0, offsetY: 8 },
        }),
        new Text({ text: `Card ${row * 5 + col + 1}`, color: "#fafafa", font: font(18, 700), position: { x: x + 14, y: y + 14 }, align: "left", baseline: "top" }),
        new Text({ text: "a few words of text", color: "#a1a1aa", font: font(13), position: { x: x + 14, y: y + 44 }, align: "left", baseline: "top" }),
        new Morph({ color: "#3b82f6", size: { width: 54, height: 20, radius: { all: 10 } }, position: { x: x + 14, y: y + 78 }, centring: "none" }),
      );
    }
  }
  for (let i = 0; i < 12; i++) {
    layers.push(
      new Polygon({
        color: "#3b82f6",
        size: { width: 40, height: 40, count: 5, radius: 4 },
        position: { x: 60 + i * 74, y: 440 },
        centring: "none",
        filter: Filters.blur(3),
      }),
    );
  }

  // Eight things that move, on top.
  const animations: Array<() => ThreadGenerator> = [];
  for (let i = 0; i < 8; i++) {
    const x = createSignal(40 + i * 110);
    const base = 40 + i * 110;
    layers.push(new Morph({ color: "#f59e0b", size: { width: 22, height: 22, radius: { all: 11 } }, position: { x, y: 500 }, centring: "none" }));
    animations.push(() => loop(() => chain(x.to(base + 60, 1.2 + i * 0.1), x.to(base, 1.2 + i * 0.1))));
  }
  scene.load(new Group({}).add(...layers));
  for (const animation of animations) scene.addAnimation(animation);
  return scene;
}

const tick = () => new Promise<void>((done) => setTimeout(done, 0));

async function measure(bake: boolean, frames = 30) {
  const scene = template(bake);
  // A canvas draws lazily: the drawing is done when the pixels are read, so every frame is read, as an export does.
  for (let i = 0; i < 6; i++) {
    await scene.renderFrame(i / 60);
    scene.getImageData();
  }
  const times: number[] = [];
  for (let i = 0; i < frames; i++) {
    const start = performance.now();
    await scene.renderFrame((6 + i) / 60);
    scene.getImageData();
    times.push(performance.now() - start);
    await tick();
  }
  times.sort((a, b) => a - b);
  return { ms: times[times.length >> 1], scene };
}

export default function BakeBench() {
  const [state, setState] = useState<"idle" | "plain" | "baked" | "done">("idle");
  const [result, setResult] = useState<{ plain: number; baked: number } | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const shown = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (state === "done" && shown.current && preview.current) {
      preview.current.getContext("2d")?.drawImage(shown.current, 0, 0);
    }
  }, [state]);

  const run = async () => {
    setResult(null);
    setState("plain");
    await tick();
    const plain = await measure(false);
    setState("baked");
    await tick();
    const baked = await measure(true);
    shown.current = baked.scene.lazyCanvas.canvas as unknown as HTMLCanvasElement;
    setResult({ plain: plain.ms, baked: baked.ms });
    setState("done");
  };

  const busy = state === "plain" || state === "baked";

  return (
    <>
      <canvas ref={preview} width={W} height={H} style={{ width: "100%", maxWidth: 440, borderRadius: 12, background: "#18181b" }} />
      <Controls>
        <Action onClick={busy ? () => {} : run}>{busy ? `Measuring (${state === "plain" ? "without bake" : "with bake"})…` : "Run the benchmark"}</Action>
      </Controls>
      {result && (
        <table className="lc-readout" style={{ borderCollapse: "collapse" }}>
          <tbody>
            <tr>
              <td style={{ padding: "2px 16px 2px 0" }}>without bake</td>
              <td>{result.plain.toFixed(1)} ms per frame</td>
            </tr>
            <tr>
              <td style={{ padding: "2px 16px 2px 0" }}>bake: true</td>
              <td>
                {result.baked.toFixed(1)} ms per frame ({(result.plain / result.baked).toFixed(1)}× faster)
              </td>
            </tr>
          </tbody>
        </table>
      )}
    </>
  );
}
