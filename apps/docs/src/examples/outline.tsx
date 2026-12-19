"use client";

import { Group, Morph, Polygon, Scene, Text } from "@nmmty/adapter-react";

export default function Outline() {
  const box = { width: 90, height: 90, radius: { all: 16 } };

  return (
    <Scene width={520} height={160}>
      <Group>
        <Morph color="#1e1b4b" size={{ width: 520, height: 160 }} centring="none" />
        <Morph
          color="#7c3aed"
          size={box}
          position={{ x: 25, y: 35 }}
          centring="none"
          stroke={[
            { width: 4, color: "#f472b6", align: "outside" },
            { width: 2, color: "#ffffff", align: "outside", offset: 9 },
          ]}
        />
        <Morph
          color="#7c3aed"
          size={box}
          position={{ x: 155, y: 35 }}
          centring="none"
          stroke={{ width: 3, color: "#22d3ee", align: "outside", offset: 6, dash: [12, 7] }}
        />
        <Polygon
          color="#10b981"
          size={{ width: 100, height: 100, count: 6, radius: 10 }}
          position={{ x: 280, y: 30 }}
          centring="none"
          stroke={{ width: 4, color: "#ecfdf5", align: "inside", offset: -6 }}
        />
        <Text
          text="Aa"
          color="#1e1b4b"
          position={{ x: 410, y: 45 }}
          align="left"
          baseline="top"
          font={{ family: "sans-serif", size: 64, weight: 800 }}
          stroke={{ width: 5, color: "#fde047", align: "outside", join: "round" }}
        />
      </Group>
    </Scene>
  );
}
