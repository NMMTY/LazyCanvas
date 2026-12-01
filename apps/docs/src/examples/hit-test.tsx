"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useCallback, useState } from "react";
import { Scene } from "./kit";

const cards = [
  { id: "back", color: "#52525b", x: 120, y: 100, rotate: -12 },
  { id: "middle", color: "#3b82f6", x: 200, y: 110, rotate: 6 },
  { id: "front", color: "#e4e4e7", x: 280, y: 100, rotate: -4 },
];

export default function HitTest() {
  const [hover, setHover] = useState<string | null>(null);

  // Ask the scene which layer is under the pointer. It knows where every layer was drawn, transforms included.
  const onReady = useCallback((scene: any, canvas: HTMLCanvasElement) => {
    canvas.addEventListener("pointermove", (event) => {
      const box = canvas.getBoundingClientRect();
      const point = {
        x: ((event.clientX - box.left) / box.width) * 440,
        y: ((event.clientY - box.top) / box.height) * 200,
      };
      setHover(scene.layerAt(point)?.id ?? null);
    });
    canvas.addEventListener("pointerleave", () => setHover(null));
  }, []);

  return (
    <Scene width={440} height={200} onReady={onReady}>
      <Group>
        <Morph color="#18181b" size={{ width: 440, height: 200, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" id="background" />
        {cards.map((card) => (
          <Morph
            key={card.id}
            id={card.id}
            color={card.color}
            size={{ width: 130, height: 90, radius: { all: 12 } }}
            position={{ x: card.x, y: card.y }}
            opacity={hover === null || hover === card.id ? 1 : 0.45}
            transform={{ rotate: card.rotate }}
          />
        ))}
        <Text
          text={hover ? `scene.layerAt(point) → "${hover}"` : "Move the pointer over the cards"}
          color="#a1a1aa"
          font={{ family: "monospace", size: 13, weight: 400 }}
          position={{ x: 16, y: 18 }}
          align="left"
          baseline="middle"
        />
      </Group>
    </Scene>
  );
}
