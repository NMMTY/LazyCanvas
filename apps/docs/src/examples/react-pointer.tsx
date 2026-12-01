"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { createSignal } from "@nmmty/lazycanvas";
import { useMemo } from "react";
import { Scene } from "./kit";

// A signal can change without React drawing anything: the scene reads it on every frame.
export default function ReactPointer() {
  const x = useMemo(() => createSignal(220), []);
  const y = useMemo(() => createSignal(80), []);

  return (
    <Scene
      width={440}
      height={160}
      animated
      onReady={(_scene, element) => {
        const canvas = element as unknown as HTMLCanvasElement;
        canvas.addEventListener("pointermove", (event) => {
          const box = canvas.getBoundingClientRect();
          x.set(((event.clientX - box.left) / box.width) * 440);
          y.set(((event.clientY - box.top) / box.height) * 160);
        });
      }}
    >
      <Group>
        <Morph color="#18181b" size={{ width: 440, height: 160, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        <Text text="Move the pointer here" color="#52525b" font={{ family: "sans-serif", size: 14, weight: 400 }} position={{ x: 220, y: 80 }} align="center" baseline="middle" />
        <Morph color="#3b82f6" size={{ width: 28, height: 28, radius: { all: 14 } }} position={{ x, y }} />
      </Group>
    </Scene>
  );
}
