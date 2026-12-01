"use client";

import { BrowserCanvasAdapter } from "@nmmty/adapter-browser";
import { Easing, Group, Morph, Scene, createSignal } from "@nmmty/lazycanvas";
import { useEffect, useRef } from "react";

const FRAMES = 6;
const DURATION = 1;

// An animation is a function of time, so a frame is a question: "what does it look like at t?".
export default function Filmstrip() {
  const cells = useRef<(HTMLCanvasElement | null)[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const x = createSignal(30);
      const scene = new Scene(240, 100, { adapter: new BrowserCanvasAdapter() });
      scene.load(
        new Group({}).add(
          new Morph({ color: "#18181b", size: { width: 240, height: 100, radius: { all: 12 } }, position: { x: 0, y: 0 }, centring: "none" }),
          new Morph({ color: "#3b82f6", size: { width: 36, height: 36, radius: { all: 10 } }, position: { x, y: 50 } }),
        ),
      );
      scene.addAnimation(() => x.to(210, DURATION, { easing: Easing.easeInOutCubic }));

      for (let i = 0; i < FRAMES; i++) {
        const time = (i / (FRAMES - 1)) * DURATION;
        await scene.renderFrame(time);
        if (cancelled) return;
        // Copy the frame into its own cell.
        cells.current[i]?.getContext("2d")?.drawImage(scene.lazyCanvas.canvas as unknown as CanvasImageSource, 0, 0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, width: "100%", maxWidth: 520 }}>
      {Array.from({ length: FRAMES }, (_, i) => (
        <div key={`frame-${i}`} style={{ textAlign: "center" }}>
          <canvas
            ref={(element) => {
              cells.current[i] = element;
            }}
            width={240}
            height={100}
            style={{ width: "100%", height: "auto", borderRadius: 8 }}
          />
          <span className="lc-readout">t = {((i / (FRAMES - 1)) * DURATION).toFixed(1)} s</span>
        </div>
      ))}
    </div>
  );
}
