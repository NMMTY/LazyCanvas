"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { Scene } from "./kit";

// Flat colours, one accent. Text is anchored by `align` and `baseline`: `top` puts the top of the letters at y.
const bars = [38, 64, 52, 90, 70, 110];

export default function Gallery() {
  return (
    <Scene width={520} height={240}>
      <Group>
        <Morph color="#18181b" size={{ width: 520, height: 240, radius: { all: 20 } }} position={{ x: 0, y: 0 }} centring="none" />

        <Morph color="#3b82f6" size={{ width: 48, height: 48, radius: { all: 24 } }} position={{ x: 28, y: 28 }} centring="none" />
        <Text text="A" color="#ffffff" font={{ family: "sans-serif", size: 24, weight: 700 }} position={{ x: 52, y: 52 + 0.36 * 24 }} align="center" baseline="alphabetic" />
        <Text text="Ada Lovelace" color="#fafafa" font={{ family: "sans-serif", size: 20, weight: 700 }} position={{ x: 88, y: 30 }} align="left" baseline="top" />
        <Text text="@ada" color="#a1a1aa" font={{ family: "sans-serif", size: 14, weight: 400 }} position={{ x: 88, y: 56 }} align="left" baseline="top" />

        <Text text="12.4k" color="#fafafa" font={{ family: "sans-serif", size: 56, weight: 700 }} position={{ x: 26, y: 118 }} align="left" baseline="top" />
        <Text text="followers this month" color="#a1a1aa" font={{ family: "sans-serif", size: 14, weight: 400 }} position={{ x: 28, y: 188 }} align="left" baseline="top" />

        {bars.map((height, i) => (
          <Morph
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
            key={i}
            color={i === bars.length - 1 ? "#3b82f6" : "#3f3f46"}
            size={{ width: 26, height, radius: { all: 6 } }}
            position={{ x: 300 + i * 36, y: 212 - height }}
            centring="none"
          />
        ))}
      </Group>
    </Scene>
  );
}
