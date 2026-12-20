"use client";

import { useEffect, useRef } from "react";
import styles from "./playground.module.scss";

const SIZE = 20;
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

interface RulersProps {
  zoom: number;
  pan: { x: number; y: number };
  viewport: { width: number; height: number };
  canvas: { width: number; height: number };
  /** The selected layer's box, shown as a band on each ruler. */
  selection: { x: number; y: number; width: number; height: number } | null;
}

/** Rulers along the top and the left of the canvas, in pixels of the image. */
export function Rulers({ zoom, pan, viewport, canvas, selection }: RulersProps) {
  const top = useRef<HTMLCanvasElement>(null);
  const left = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ratio = window.devicePixelRatio || 1;
    const css = getComputedStyle(document.documentElement);
    const text = css.getPropertyValue("--neutral-on-background-weak").trim() || "#888";
    const band = css.getPropertyValue("--brand-alpha-medium").trim() || "rgba(99, 102, 241, 0.25)";
    // A labelled tick at least every 60 screen pixels.
    const step = STEPS.find((s) => s * zoom >= 60) ?? STEPS[STEPS.length - 1];
    const minor = step / (String(step).startsWith("2") ? 4 : 5);

    const draw = (el: HTMLCanvasElement | null, length: number, vertical: boolean) => {
      if (!el || length <= 0) return;
      el.width = Math.round((vertical ? SIZE : length) * ratio);
      el.height = Math.round((vertical ? length : SIZE) * ratio);
      const ctx = el.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.width, el.height);
      // Drawn as a horizontal ruler: along `u`, `v` across it, its ticks at v = SIZE (towards the
      // image). The vertical one swaps the axes.
      const along = () =>
        vertical ? ctx.setTransform(0, ratio, ratio, 0, 0, 0) : ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      along();
      const offset = vertical ? pan.y : pan.x;
      const toScreen = (v: number) => offset + v * zoom;
      ctx.fillStyle = "rgba(127, 127, 127, 0.12)";
      const extent = vertical ? canvas.height : canvas.width;
      ctx.fillRect(toScreen(0), 0, extent * zoom, SIZE);
      if (selection) {
        const from = vertical ? selection.y : selection.x;
        const size = vertical ? selection.height : selection.width;
        ctx.fillStyle = band;
        ctx.fillRect(toScreen(from), 0, size * zoom, SIZE);
      }
      ctx.strokeStyle = text;
      ctx.lineWidth = 1;
      const first = Math.floor(-offset / zoom / minor) * minor;
      const last = (length - offset) / zoom;
      const labels: Array<[number, number]> = [];
      ctx.beginPath();
      for (let v = first; v <= last; v += minor) {
        const u = Math.round(toScreen(v)) + 0.5;
        const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
        ctx.moveTo(u, SIZE);
        ctx.lineTo(u, major ? SIZE - 10 : SIZE - 4);
        if (major) labels.push([u, Math.round(v)]);
      }
      ctx.stroke();
      // Text is drawn upright: across the vertical ruler it reads from the bottom up.
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = text;
      ctx.font = "10px system-ui, sans-serif";
      for (const [u, v] of labels) {
        if (vertical) {
          ctx.save();
          ctx.translate(9, u - 3);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText(String(v), 0, 0);
          ctx.restore();
        } else {
          ctx.fillText(String(v), u + 3, 10);
        }
      }
    };
    draw(top.current, viewport.width, false);
    draw(left.current, viewport.height, true);
  }, [zoom, pan, viewport, canvas, selection]);

  return (
    <>
      <canvas ref={top} className={styles.rulerTop} style={{ width: viewport.width, height: SIZE }} />
      <canvas ref={left} className={styles.rulerLeft} style={{ width: SIZE, height: viewport.height }} />
      <div className={styles.rulerCorner} />
    </>
  );
}
