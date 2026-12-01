"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Controls, Range } from "./ui";

export default function Shadow() {
  const [blur, setBlur] = useState(24);
  const [offsetY, setOffsetY] = useState(10);
  const [offsetX, setOffsetX] = useState(0);
  const [opacity, setOpacity] = useState(100);

  return (
    <>
      <Scene width={440} height={190}>
        <Group>
          <Morph color="#f4f4f5" size={{ width: 440, height: 190, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          <Morph
            color="#ffffff"
            size={{ width: 160, height: 100, radius: { all: 16 } }}
            position={{ x: 220, y: 95 }}
            opacity={opacity / 100}
            shadow={{ color: "#00000066", blur, offsetX, offsetY }}
          />
        </Group>
      </Scene>
      <Controls>
        <Range label="blur" value={blur} onChange={setBlur} min={0} max={60} />
        <Range label="offsetX" value={offsetX} onChange={setOffsetX} min={-40} max={40} />
        <Range label="offsetY" value={offsetY} onChange={setOffsetY} min={-40} max={40} />
        <Range label="opacity" value={opacity} onChange={setOpacity} min={0} max={100} unit="%" />
      </Controls>
    </>
  );
}
