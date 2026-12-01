"use client";

import { Group, Image, Morph, Text } from "@nmmty/adapter-react";
import { Scene } from "./kit";

// A picture made on the spot, so that the example needs no file or network.
const picture = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#e4e4e7"/><circle cx="40" cy="42" r="14" fill="#f59e0b"/><path d="M0 120 L46 64 L74 96 L94 72 L120 120 Z" fill="#3b82f6"/></svg>',
)}`;

const caption = (text: string, x: number) => (
  <Text text={text} color="#a1a1aa" font={{ family: "sans-serif", size: 13, weight: 400 }} position={{ x, y: 150 }} align="center" baseline="middle" />
);

export default function Images() {
  return (
    <Scene width={440} height={170}>
      <Group>
        <Morph color="#18181b" size={{ width: 440, height: 170, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        <Image src={picture} size={{ width: 90, height: 90, radius: { all: 12 } }} position={{ x: 80, y: 72 }} />
        {caption("radius: 12", 80)}
        <Image src={picture} size={{ width: 90, height: 90, radius: { all: 45 } }} position={{ x: 220, y: 72 }} />
        {caption("radius: half the side", 220)}
        {/* This source cannot be loaded: the layer draws a placeholder and the rest of the scene is drawn as usual */}
        <Image
          src="data:image/png;base64,not-a-picture"
          size={{ width: 90, height: 90, radius: { all: 12 } }}
          position={{ x: 360, y: 72 }}
          placeholder={{ color: "#27272a", stroke: "#71717a" }}
        />
        {caption("a placeholder", 360)}
      </Group>
    </Scene>
  );
}
