import fs from "node:fs";
import path from "node:path";
import { baseURL } from "@/resources";
import { PlaygroundLoader } from "@/playground/PlaygroundLoader";
import type { Template } from "@/playground/templates";
import { Meta } from "@once-ui-system/core";

export async function generateMetadata() {
  return Meta.generate({
    title: "Playground – LazyCanvas",
    description: "Design an image visually with LazyCanvas and copy the code into your app.",
    baseURL,
    path: "/playground",
  });
}

/** Documentation examples that make good starting points: still images, no animation. */
const TEMPLATES: Array<{ id: string; name: string }> = [
  { id: "hello", name: "Hello" },
  { id: "profile", name: "Profile card" },
  { id: "glass", name: "Glass" },
  { id: "shapes", name: "Shapes" },
];

function readTemplates(): Template[] {
  return TEMPLATES.map(({ id, name }) => ({
    id,
    name,
    source: fs
      .readFileSync(path.join(process.cwd(), "src", "examples", `${id}.tsx`), "utf8")
      // Offsets into the code must match what the editor holds, which uses \n.
      .replace(/\r\n?/g, "\n")
      .replace(/^"use client";\s*/, ""),
  }));
}

export default function PlaygroundPage() {
  return <PlaygroundLoader templates={readTemplates()} />;
}
