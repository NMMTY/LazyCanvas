"use client";

import { Group, Line, Morph, Text } from "@nmmty/adapter-react";
import { Easing, createSignal, loop, waitFor } from "@nmmty/lazycanvas";
import { useMemo, useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

const names = ["linear", "easeInOutCubic", "easeOutBack", "easeOutElastic", "easeOutBounce"] as const;

// The curve of an easing is the function itself: sample it and join the dots.
const curve = (name: (typeof names)[number]) =>
  Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    return { x: 250 + t * 160, y: 150 - Easing[name](t) * 100 };
  });

function Inner({ name }: { name: (typeof names)[number] }) {
  const x = useMemo(() => createSignal(30), []);
  const points = curve(name);

  return (
    <Scene
      width={440}
      height={190}
      animated
      onReady={(scene) =>
        scene.addAnimation(() =>
          loop(function* () {
            yield* x.to(190, 1.4, { easing: Easing[name] });
            yield* waitFor(0.5);
            yield* x.to(30, 0.5);
            yield* waitFor(0.3);
          }),
        )
      }
    >
      <Group>
        <Morph color="#18181b" size={{ width: 440, height: 190, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        {/* The track, and the thing that moves along it */}
        <Line filled={false} color="#3f3f46" position={{ x: 30, y: 95, endX: 190, endY: 95 }} stroke={{ width: 2 }} />
        <Morph color="#3b82f6" size={{ width: 28, height: 28, radius: { all: 8 } }} position={{ x, y: 95 }} />
        {/* The curve: time across, progress up */}
        <Line filled={false} color="#3f3f46" position={{ x: 250, y: 150, endX: 410, endY: 150 }} stroke={{ width: 1 }} />
        <Line filled={false} color="#3f3f46" position={{ x: 250, y: 150, endX: 250, endY: 50 }} stroke={{ width: 1 }} />
        {points.slice(1).map((p, i) => (
          <Line filled={false}
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
            key={i}
            color="#e4e4e7"
            position={{ x: points[i].x, y: points[i].y, endX: p.x, endY: p.y }}
            stroke={{ width: 2, cap: "round" }}
          />
        ))}
        <Text text={`Easing.${name}`} color="#a1a1aa" font={{ family: "monospace", size: 12, weight: 400 }} position={{ x: 330, y: 172 }} align="center" baseline="middle" />
      </Group>
    </Scene>
  );
}

export default function EasingExample() {
  const [name, setName] = useState<(typeof names)[number]>("easeOutBack");
  return (
    <>
      {/* A new scene for each easing, so that its animation starts again */}
      <Inner key={name} name={name} />
      <Controls>
        <Choice value={name} options={names} onChange={setName} />
      </Controls>
    </>
  );
}
