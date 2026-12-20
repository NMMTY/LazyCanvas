"use client";

import dynamic from "next/dynamic";
import type { Template } from "./templates";

// The editor runs code, measures the window and draws on a canvas: it only makes sense in the browser.
const Playground = dynamic(() => import("./Playground").then((m) => m.Playground), {
  ssr: false,
  loading: () => <div style={{ padding: "2rem", opacity: 0.6 }}>Loading the playground…</div>,
});

export function PlaygroundLoader({ templates }: { templates: Template[] }) {
  return <Playground templates={templates} />;
}
