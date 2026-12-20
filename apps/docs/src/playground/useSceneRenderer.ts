"use client";

import { type RunResult, fontsOf } from "@nmmty/editor-core";
import { type ICanvas, Scene, collectFontSpecs } from "@nmmty/lazycanvas";
import { useEffect, useRef, useState } from "react";
import type { PlaygroundAdapter } from "./adapter";
import { loadGoogleFonts } from "./googleFonts";

/** Copies a finished frame from the back buffer onto the visible canvas in one step. */
function present(target: HTMLCanvasElement, source: ICanvas): void {
  if (target.width !== source.width) target.width = source.width;
  if (target.height !== source.height) target.height = source.height;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source as unknown as CanvasImageSource, 0, 0);
}

/**
 * Draws the layers of a run the way `<Scene>` from `@nmmty/adapter-react` does: one scene per size
 * with the layer cache on, fonts loaded before the frame, the newest tree drawn on a detached back
 * buffer and copied to the visible canvas when it is complete.
 *
 * Returns the scene and the run whose layers are on screen: only those know where they were drawn.
 */
export function useSceneRenderer(
  canvas: HTMLCanvasElement | null,
  run: RunResult | null,
  adapter: PlaygroundAdapter,
) {
  const sceneRef = useRef<{ scene: Scene; width: number; height: number; ratio: number } | null>(null);
  const [drawn, setDrawn] = useState<{ run: RunResult; scene: Scene } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canvas || !run) return;
    let cancelled = false;
    // As many device pixels as the display has, so the preview is sharp (at most 2: it is drawn often).
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    let entry = sceneRef.current;
    if (!entry || entry.width !== run.width || entry.height !== run.height || entry.ratio !== ratio) {
      const scene: Scene = new Scene(run.width, run.height, {
        adapter,
        cache: true,
        pixelRatio: ratio,
        onFrameDrawn: () => {
          if (sceneRef.current?.scene === scene) present(canvas, scene.lazyCanvas.canvas);
        },
      });
      entry = { scene, width: run.width, height: run.height, ratio };
      sceneRef.current = entry;
    }
    const { scene } = entry;

    (async () => {
      try {
        const layout = scene.lazyCanvas.manager.layout;
        if (layout?.ready) await layout.ready;
        await loadGoogleFonts(fontsOf(run.layers));
        await adapter.loadFonts(collectFontSpecs(run.roots));
        await adapter.fontsReady();
        if (cancelled) return;
        // A frame that has started is finished even when a newer run arrives (see adapter-react).
        const done = await scene.renderLatest(0, run.roots);
        if (done && run.roots.every((r) => r.isDrawn())) {
          setDrawn({ run, scene });
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canvas, run, adapter]);

  return { drawn, error };
}
