"use client";

import { Group, Morph, Path2D } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

// A path is drawn where its own coordinates are: there is no `position`.
const heart = "M110 150 C 40 100, 60 40, 110 70 C 160 40, 180 100, 110 150 Z";
const star = "M330 30 L346 72 L392 74 L356 102 L368 146 L330 120 L292 146 L304 102 L268 74 L314 72 Z";

export default function Paths() {
  const [mode, setMode] = useState<"fill" | "outline">("fill");
  const stroke = mode === "outline" ? { width: 4, join: "round" as const } : undefined;

  return (
    <>
      <Scene width={440} height={170}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 170, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          <Path2D path2D={heart} color="#ef4444" stroke={stroke} />
          <Path2D path2D={star} color="#f59e0b" stroke={stroke} />
        </Group>
      </Scene>
      <Controls>
        <Choice label="draw as" value={mode} options={["fill", "outline"]} onChange={setMode} />
      </Controls>
    </>
  );
}
