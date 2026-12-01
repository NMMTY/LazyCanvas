"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

const modes = ["source-over", "multiply", "screen", "overlay", "difference", "source-atop"] as const;

export default function Blend() {
  const [mode, setMode] = useState<(typeof modes)[number]>("multiply");

  return (
    <>
      <Scene width={440} height={170}>
        <Group>
          <Morph color="#e4e4e7" size={{ width: 440, height: 170, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          <Morph color="#3b82f6" size={{ width: 130, height: 110, radius: { all: 55 } }} position={{ x: 180, y: 85 }} />
          {/* This one is drawn over the blue one, in the blend mode you choose */}
          <Morph color="#f59e0b" size={{ width: 130, height: 110, radius: { all: 55 } }} position={{ x: 260, y: 85 }} globalComposite={mode} />
        </Group>
      </Scene>
      <Controls>
        <Choice label="globalComposite" value={mode} options={modes} onChange={setMode} />
      </Controls>
    </>
  );
}
