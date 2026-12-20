"use client";

import { type FontUse, fontSource, googleFontsUrl, primaryFamily } from "@nmmty/editor-core";

const requested = new Map<string, Promise<void>>();

/**
 * Asks Google Fonts for the families the scene uses that are neither the system's nor already on
 * the page, and waits for their stylesheets (a few seconds at most: an unknown family is drawn in
 * the fallback font). Geist, bundled with LazyCanvas for Node.js, comes from there in the browser.
 */
export function loadGoogleFonts(fonts: readonly FontUse[]): Promise<void> {
  const waits = fonts
    .filter((f) => fontSource(f.family) === "google" || primaryFamily(f.family) === "Geist")
    .map((f) => {
      const url = googleFontsUrl(f.family, f.weights);
      let wait = requested.get(url);
      if (!wait) {
        wait = new Promise<void>((resolve) => {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = url;
          link.onload = () => resolve();
          link.onerror = () => resolve();
          document.head.appendChild(link);
          setTimeout(resolve, 4000);
        });
        requested.set(url, wait);
      }
      return wait;
    });
  return Promise.all(waits).then(() => undefined);
}
