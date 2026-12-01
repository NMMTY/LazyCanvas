"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { Easing, createSignal, loop, stagger, waitFor } from "@nmmty/lazycanvas";
import { useMemo, useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

const froms = ["start", "center", "edges", "random"] as const;
const COUNT = 12;

function Inner({ from }: { from: (typeof froms)[number] }) {
  const heights = useMemo(() => Array.from({ length: COUNT }, () => createSignal(14)), []);

  return (
    <Scene
      width={440}
      height={150}
      animated
      onReady={(scene) =>
        scene.addAnimation(() =>
          loop(function* () {
            // Each animation starts a little after the one before. `from` says where the first one is.
            yield* stagger({ each: 0.06, from, seed: 3 }, heights, (h) => h.to(90, 0.4, { easing: Easing.easeOutCubic }));
            yield* waitFor(0.4);
            yield* stagger({ each: 0.06, from, seed: 3 }, heights, (h) => h.to(14, 0.4));
            yield* waitFor(0.3);
          }),
        )
      }
    >
      <Group>
        <Morph color="#18181b" size={{ width: 440, height: 150, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        {heights.map((height, i) => (
          <Morph
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
            key={i}
            color="#3b82f6"
            size={{ width: 20, height, radius: { all: 6 } }}
            position={{ x: 38 + i * 31, y: 75 }}
          />
        ))}
      </Group>
    </Scene>
  );
}

export default function Stagger() {
  const [from, setFrom] = useState<(typeof froms)[number]>("center");
  return (
    <>
      <Inner key={from} from={from} />
      <Controls>
        <Choice label="from" value={from} options={froms} onChange={setFrom} />
      </Controls>
    </>
  );
}
