"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { Scene } from "./kit";
import { Gradient, Pattern } from "@nmmty/lazycanvas";

// Gradient points are in canvas coordinates.
const linear = new Gradient()
  .setType("linear")
  .setPoints({ x: 20, y: 20 }, { x: 140, y: 140 })
  .setStops({ color: "#60a5fa", offset: 0 }, { color: "#1d4ed8", offset: 1 });

const radial = new Gradient()
  .setType("radial")
  .setPoints({ x: 230, y: 80, r: 0 }, { x: 230, y: 80, r: 60 })
  .setStops({ color: "#fde68a", offset: 0 }, { color: "#f59e0b", offset: 1 });

const conic = new Gradient()
  .setType("conic")
  .setPoints({ x: 360, y: 80 })
  .setAngle(0)
  .setStops(
    { color: "#60a5fa", offset: 0 },
    { color: "#1e3a8a", offset: 0.5 },
    { color: "#60a5fa", offset: 1 },
  );

const tile =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="10" height="10" fill="#3f3f46"/><rect x="10" y="10" width="10" height="10" fill="#3f3f46"/></svg>',
  );
const checker = new Pattern().setSrc(tile).setType("repeat");

export default function Fills() {
  return (
    <Scene width={520} height={160}>
      <Group>
        <Morph color={checker} size={{ width: 520, height: 160 }} position={{ x: 0, y: 0 }} centring="none" />
        <Morph color={linear} size={{ width: 120, height: 120, radius: { all: 20 } }} position={{ x: 20, y: 20 }} centring="none" />
        <Morph color={radial} size={{ width: 120, height: 120, radius: { all: 60 } }} position={{ x: 170, y: 20 }} centring="none" />
        <Morph color={conic} size={{ width: 120, height: 120, radius: { all: 60 } }} position={{ x: 300, y: 20 }} centring="none" />
      </Group>
    </Scene>
  );
}
