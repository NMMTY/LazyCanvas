"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { Easing, createSignal, loop, stagger, timeline, waitFor } from "@nmmty/lazycanvas";
import { useMemo } from "react";
import { Scene } from "./kit";

const COUNT = 7;

export default function TimelineExample() {
  const bars = useMemo(() => Array.from({ length: COUNT }, () => createSignal(8)), []);
  const dot = useMemo(() => createSignal(30), []);

  return (
    <Scene
      width={480}
      height={170}
      animated
      onReady={(scene) =>
        scene.addAnimation(() =>
          loop(function* () {
            // The bars come up one after another, from the middle outwards: about 1.6 s.
            const rise = stagger({ each: 0.12, from: "center" }, bars, (h) => h.to(100, 0.8, { easing: Easing.easeOutCubic }));
            const fall = stagger({ each: 0.08, from: "center" }, bars, (h) => h.to(8, 0.6, { easing: Easing.easeInCubic }));

            // Everything is placed on the timeline: the dot starts with the bars ("<") and takes 3 s,
            // and nothing goes back down until it has arrived and a second has passed.
            const tl = timeline()
              .add(rise)
              .add(dot.to(450, 3, { easing: Easing.easeInOutCubic }), "<")
              .label("arrived")
              .add(fall, "arrived+=1")
              .add(dot.to(30, 1.2, { easing: Easing.easeInOutCubic }), "arrived+=1");

            yield* tl.play();
            yield* waitFor(0.8);
          }),
        )
      }
    >
      <Group>
        <Morph color="#18181b" size={{ width: 480, height: 170, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        {/* The dot's lane */}
        <Morph color="#27272a" size={{ width: 420, height: 4, radius: { all: 2 } }} position={{ x: 30, y: 28 }} centring="none" />
        <Morph color="#f59e0b" size={{ width: 16, height: 16, radius: { all: 8 } }} position={{ x: dot, y: 30 }} />
        {bars.map((height, i) => (
          <Morph
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
            key={i}
            color="#3b82f6"
            size={{ width: 40, height, radius: { all: 8 } }}
            position={{ x: 22 + i * 66, y: 150 }}
            centring="start-bottom"
          />
        ))}
      </Group>
    </Scene>
  );
}
