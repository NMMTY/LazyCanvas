"use client";

import { Group, Line, Morph, Polygon } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range } from "./ui";

const dashes = { solid: [], dashed: [14, 8], dotted: [1, 10] } as const;

export default function Strokes() {
  const [width, setWidth] = useState(8);
  const [cap, setCap] = useState<"butt" | "round" | "square">("round");
  const [join, setJoin] = useState<"miter" | "round" | "bevel">("miter");
  const [dash, setDash] = useState<keyof typeof dashes>("solid");

  // The same stroke for all three layers. A layer with a stroke is outlined, not filled.
  const stroke = { width, cap, join, dash: [...dashes[dash]] };

  return (
    <>
      <Scene width={440} height={150}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 150, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          <Morph color="#3b82f6" size={{ width: 90, height: 70, radius: { all: 14 } }} stroke={stroke} position={{ x: 70, y: 75 }} />
          <Polygon color="#e4e4e7" size={{ width: 90, height: 90, count: 3, radius: 0 }} stroke={stroke} position={{ x: 220, y: 80 }} />
          <Line filled={false} color="#22c55e" position={{ x: 310, y: 110, endX: 400, endY: 40 }} stroke={stroke} />
        </Group>
      </Scene>
      <Controls>
        <Range label="width" value={width} onChange={setWidth} min={1} max={16} />
        <Choice label="cap" value={cap} options={["butt", "round", "square"]} onChange={setCap} />
        <Choice label="join" value={join} options={["miter", "round", "bevel"]} onChange={setJoin} />
        <Choice label="dash" value={dash} options={Object.keys(dashes) as (keyof typeof dashes)[]} onChange={setDash} />
      </Controls>
    </>
  );
}
