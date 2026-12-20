"use client";

import { BrowserCanvasAdapter } from "@nmmty/adapter-browser";
import { fontsOf, runSource } from "@nmmty/editor-core";
import { Scene, collectFontSpecs } from "@nmmty/lazycanvas";
import { loadGoogleFonts } from "./googleFonts";

/** The address of an image fetched by this site's image proxy. */
export function proxied(src: string): string {
  return `/api/og/proxy?url=${encodeURIComponent(src)}`;
}

function crossOrigin(src: unknown): src is string {
  if (typeof src !== "string" || !/^https?:\/\//i.test(src)) return false;
  try {
    return new URL(src).origin !== window.location.origin;
  } catch {
    return false;
  }
}

/**
 * The browser adapter of the playground. An image from a server that sends no CORS headers
 * cannot be drawn on a canvas that is exported; such an image is loaded again through the site's
 * proxy. The code keeps the original URL, and the URL is remembered so the editor can say so.
 */
export class PlaygroundAdapter extends BrowserCanvasAdapter {
  /** The URLs that only loaded through the proxy. */
  readonly proxiedUrls = new Set<string>();
  /** Called when a URL is added to {@link proxiedUrls}. */
  onProxied: (() => void) | null = null;

  constructor() {
    super();
    const load = this.loadImage;
    this.loadImage = async (src) => {
      try {
        return await load(src);
      } catch (error) {
        if (!crossOrigin(src)) throw error;
        const image = await load(proxied(src));
        if (!this.proxiedUrls.has(src)) {
          this.proxiedUrls.add(src);
          this.onProxied?.();
        }
        return image;
      }
    };
  }
}

export type ImageFormat = "png" | "jpeg" | "webp";

/**
 * Draws the code at `scale` times its size the way the preview does, on a scene of its own, and
 * encodes it. A JPEG has no transparency: it is laid on white.
 */
export async function exportImage(
  source: string,
  format: ImageFormat,
  scale: number,
  adapter: PlaygroundAdapter,
): Promise<Blob> {
  const outcome = runSource(source);
  if (outcome.ok === false) throw new Error(outcome.diagnostics[0]?.message ?? "The code does not run.");
  const { width, height, roots } = outcome.result;
  const scene = new Scene(width, height, { adapter, pixelRatio: scale });
  const layout = scene.lazyCanvas.manager.layout;
  if (layout?.ready) await layout.ready;
  await loadGoogleFonts(fontsOf(outcome.result.layers));
  await adapter.loadFonts(collectFontSpecs(roots));
  await adapter.fontsReady();
  for (const root of roots) scene.load(root);
  await scene.renderFrame(0);

  const drawn = scene.lazyCanvas.canvas as unknown as HTMLCanvasElement;
  let canvas = drawn;
  if (format === "jpeg") {
    canvas = document.createElement("canvas");
    canvas.width = drawn.width;
    canvas.height = drawn.height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(drawn, 0, 0);
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The browser could not encode the image."))),
      `image/${format}`,
      format === "png" ? undefined : 0.92,
    ),
  );
}

/** Saves a blob as a file, through a link the browser clicks. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
