"use client";

import { Group, Morph, Scene, Text } from "@nmmty/adapter-react";
import { acrylic, frostedGlass, glow } from "@nmmty/lazycanvas/effects";

export default function Glass() {
  const dot = (x: number, y: number, size: number, color: string) => (
    <Morph
      color={color}
      position={{ x, y }}
      centring="none"
      size={{ width: size, height: size, radius: { all: size / 2 } }}
    />
  );
  const panel = { width: 220, height: 130, radius: { all: 22 } };
  const label = { family: "sans-serif", size: 22, weight: 700 as const };

  return (
    <Scene width={520} height={200}>
      <Group>
        <Morph color="#0f172a" size={{ width: 520, height: 200 }} centring="none" />
        {dot(20, 10, 130, "#f43f5e")}
        {dot(150, 90, 100, "#f59e0b")}
        {dot(300, 0, 120, "#22d3ee")}
        {dot(410, 90, 110, "#8b5cf6")}
        <Morph
          position={{ x: 30, y: 35 }}
          centring="none"
          size={panel}
          effects={acrylic()}
          stroke={{ width: 1.5, color: "rgba(255, 255, 255, 0.45)", align: "inside" }}
        />
        <Morph
          position={{ x: 270, y: 35 }}
          centring="none"
          size={panel}
          effects={[...frostedGlass(), glow("rgba(255, 255, 255, 0.35)", 18)]}
        />
        <Text text="Acrylic" color="#fff" position={{ x: 52, y: 55 }} align="left" baseline="top" font={label} />
        <Text text="Frosted" color="#fff" position={{ x: 292, y: 55 }} align="left" baseline="top" font={label} />
      </Group>
    </Scene>
  );
}
