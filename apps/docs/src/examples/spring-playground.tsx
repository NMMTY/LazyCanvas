"use client";

import { Group, Line, Morph } from "@nmmty/adapter-react";
import { createSignal, loop, waitFor } from "@nmmty/lazycanvas";
import { useMemo, useState } from "react";
import { Scene } from "./kit";
import { Controls, Range } from "./ui";

function Inner({ stiffness, damping, mass }: { stiffness: number; damping: number; mass: number }) {
  const x = useMemo(() => createSignal(70), []);

  return (
    <Scene
      width={440}
      height={120}
      animated
      onReady={(scene) =>
        scene.addAnimation(() =>
          loop(function* () {
            // There is no duration: the spring runs until it has settled.
            yield* x.spring(330, { stiffness, damping, mass });
            yield* waitFor(0.6);
            yield* x.spring(70, { stiffness, damping, mass });
            yield* waitFor(0.6);
          }),
        )
      }
    >
      <Group>
        <Morph color="#18181b" size={{ width: 440, height: 120, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        <Line filled={false} color="#3f3f46" position={{ x: 70, y: 60, endX: 330, endY: 60 }} stroke={{ width: 2 }} />
        <Morph color="#3b82f6" size={{ width: 36, height: 36, radius: { all: 18 } }} position={{ x, y: 60 }} />
      </Group>
    </Scene>
  );
}

export default function SpringPlayground() {
  const [stiffness, setStiffness] = useState(170);
  const [damping, setDamping] = useState(12);
  const [mass, setMass] = useState(1);

  return (
    <>
      <Inner key={`${stiffness}-${damping}-${mass}`} stiffness={stiffness} damping={damping} mass={mass} />
      <Controls>
        <Range label="stiffness" value={stiffness} onChange={setStiffness} min={20} max={400} step={10} />
        <Range label="damping" value={damping} onChange={setDamping} min={1} max={40} />
        <Range label="mass" value={mass} onChange={setMass} min={0.5} max={4} step={0.5} />
      </Controls>
    </>
  );
}
