"use client";

import type { SceneRef } from "@nmmty/adapter-react";
import { Group, Line, Morph } from "@nmmty/adapter-react";
import { Easing, Playhead, all, createSignal } from "@nmmty/lazycanvas";
import { useEffect, useMemo, useRef, useState } from "react";
import { Scene } from "./kit";
import { Action, Choice, Controls, Range } from "./ui";

const DURATION = 3;

export default function Scrub() {
  const x = useMemo(() => createSignal(40), []);
  const size = useMemo(() => createSignal(36), []);
  const color = useMemo(() => createSignal("#3b82f6"), []);
  const scene = useRef<SceneRef>(null);

  // The playhead is only arithmetic: a time that moves, pauses, reverses, loops. The scene draws any time it is given.
  const head = useRef(new Playhead({ duration: DURATION, loop: true, yoyo: true }));
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<"0.5x" | "1x" | "2x">("1x");

  useEffect(() => {
    head.current.speed = Number.parseFloat(speed);
  }, [speed]);

  useEffect(() => {
    if (playing) head.current.play();
    else head.current.pause();
  }, [playing]);

  useEffect(() => {
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = head.current.tick((now - last) / 1000);
      last = now;
      setTime(t);
      scene.current?.renderFrame(t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // The layers are made once. If they were made again on every tick the scene would be drawn from frame 0 again.
  const layers = useMemo(
    () => (
      <Group>
        <Morph color="#18181b" size={{ width: 440, height: 120, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
        <Line filled={false} color="#3f3f46" position={{ x: 40, y: 104, endX: 400, endY: 104 }} stroke={{ width: 2 }} />
        <Morph color={color} size={{ width: size, height: size, radius: { all: 12 } }} position={{ x, y: 56 }} />
      </Group>
    ),
    [x, size, color],
  );

  return (
    <>
      <Scene
        ref={scene}
        width={440}
        height={120}
        onReady={(s) =>
          s.addAnimation(function* () {
            yield* all(x.to(400, DURATION, { easing: Easing.easeInOutCubic }), size.to(64, DURATION), color.to("#f59e0b", DURATION));
          })
        }
      >
        {layers}
      </Scene>
      <Controls>
        <Action onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</Action>
        <Action onClick={() => head.current.reverse()}>Reverse</Action>
        <Choice label="speed" value={speed} options={["0.5x", "1x", "2x"]} onChange={setSpeed} />
        <Range
          label="time"
          value={Number(time.toFixed(2))}
          min={0}
          max={DURATION}
          step={0.01}
          unit=" s"
          onChange={(t) => {
            setPlaying(false);
            head.current.seek(t);
            setTime(t);
            scene.current?.renderFrame(t);
          }}
        />
      </Controls>
    </>
  );
}
