"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { Scene } from "./kit";

export default function TextExample() {
  return (
    <Scene width={520} height={260}>
      <Group>
        <Morph
          color="#18181b"
          size={{ width: 520, height: 260, radius: { all: 16 } }}
          position={{ x: 0, y: 0 }}
          centring="none"
        />
        <Text
          text="Weights and sizes"
          color="#fafafa"
          font={{ family: "sans-serif", size: 30, weight: 700 }}
          position={{ x: 20, y: 20 }}
          align="left"
          baseline="top"
        />
        <Text
          text="Highlight parts of a string"
          color="#a1a1aa"
          subStringColors={[{ color: "#ef4444", start: 0, end: 9 }]}
          font={{ family: "sans-serif", size: 22, weight: 400 }}
          position={{ x: 20, y: 66 }}
          align="left"
          baseline="top"
        />
        <Text
          text="Spaced out"
          color="#3b82f6"
          letterSpacing={6}
          font={{ family: "sans-serif", size: 22, weight: 600 }}
          position={{ x: 20, y: 104 }}
          align="left"
          baseline="top"
        />
        <Text
          text="Long text wraps inside the box you give it, line after line."
          color="#e4e4e7"
          multiline={{ enabled: true, spacing: 1.3 }}
          size={{ width: 260, height: 100 }}
          font={{ family: "sans-serif", size: 18, weight: 400 }}
          position={{ x: 20, y: 150 }}
          align="left"
          baseline="top"
        />
        <Text
          text="Top to bottom"
          color="#f59e0b"
          direction="ttb"
          vertical={{ mode: "words", gap: 8 }}
          font={{ family: "sans-serif", size: 22, weight: 700 }}
          position={{ x: 420, y: 30 }}
          align="left"
          baseline="top"
        />
      </Group>
    </Scene>
  );
}
