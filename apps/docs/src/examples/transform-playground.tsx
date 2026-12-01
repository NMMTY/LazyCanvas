"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { Transform } from "@nmmty/lazycanvas";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range } from "./ui";

const origins = ["center", "top-left", "bottom-right"] as const;

export default function TransformPlayground() {
  const [rotate, setRotate] = useState(20);
  const [scale, setScale] = useState(100);
  const [skew, setSkew] = useState(0);
  const [origin, setOrigin] = useState<(typeof origins)[number]>("center");

  return (
    <>
      <Scene width={440} height={200}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 200, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          {/* The box before the transform, for comparison */}
          <Morph color="#52525b" size={{ width: 120, height: 80, radius: { all: 12 } }} stroke={{ width: 1, dash: [4, 4] }} position={{ x: 160, y: 60 }} centring="none" />
          <Morph
            color="#3b82f6"
            size={{ width: 120, height: 80, radius: { all: 12 } }}
            position={{ x: 160, y: 60 }}
            centring="none"
            opacity={0.85}
            transform={new Transform({ rotate, scale: scale / 100, skew: { x: skew, y: 0 }, origin })}
          />
        </Group>
      </Scene>
      <Controls>
        <Range label="rotate" value={rotate} onChange={setRotate} min={-180} max={180} unit="°" />
        <Range label="scale" value={scale} onChange={setScale} min={20} max={200} unit="%" />
        <Range label="skew x" value={skew} onChange={setSkew} min={-45} max={45} unit="°" />
        <Choice label="origin" value={origin} options={origins} onChange={setOrigin} />
      </Controls>
    </>
  );
}
