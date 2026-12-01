"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { Scene } from "./kit";
import { Transform, createSignal, loop } from "@nmmty/lazycanvas";
import { useMemo } from "react";

export default function TransformExample() {
  const turn = useMemo(() => createSignal(0), []);
  const pose = useMemo(
    () => createSignal(new Transform({ rotate: 0, scale: 1, skew: { x: 0, y: 0 }, origin: "center" })),
    [],
  );
  const box = { width: 90, height: 90, radius: { all: 14 } };

  return (
    <Scene
      width={560}
      height={180}
      animated
      onReady={(scene) =>
        scene.addAnimation(() =>
          loop(function* () {
            yield* turn.to(360, 2);
            yield* pose.to(new Transform({ rotate: 45, scale: 1.25, skew: { x: 12, y: 0 }, origin: "center" }), 0.8);
            yield* pose.spring(new Transform({ rotate: 0, scale: 1, skew: { x: 0, y: 0 }, origin: "center" }), "wobbly");
            turn.set(0);
          }),
        )
      }
    >
      <Group>
        <Morph color="#18181b" size={{ width: 560, height: 180, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        {/* the same rotation around three different pivots */}
        <Morph
          color="#3b82f6"
          size={box}
          position={{ x: 40, y: 45 }}
          centring="none"
          transform={new Transform({ rotate: turn, origin: "top-left" })}
        />
        <Morph
          color="#e4e4e7"
          size={box}
          position={{ x: 170, y: 45 }}
          centring="none"
          transform={new Transform({ rotate: turn, origin: "center" })}
        />
        <Morph
          color="#71717a"
          size={box}
          position={{ x: 300, y: 45 }}
          centring="none"
          transform={new Transform({ rotate: turn, origin: { x: "100%", y: "100%" } })}
        />
        {/* a whole transform as one animated value */}
        <Morph color="#f59e0b" size={box} position={{ x: 430, y: 45 }} centring="none" transform={pose} />
      </Group>
    </Scene>
  );
}
