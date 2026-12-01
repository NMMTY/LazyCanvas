"use client";

import { Bezier, Group, Line, Morph } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Controls, Range } from "./ui";

export default function BezierExample() {
  const [a, setA] = useState({ x: 130, y: 20 });
  const [b, setB] = useState({ x: 310, y: 200 });

  const handle = (p: { x: number; y: number }, color: string) => (
    <Morph color={color} size={{ width: 12, height: 12, radius: { all: 6 } }} position={p} />
  );

  return (
    <>
      <Scene width={440} height={220}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 220, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          {/* The handles: each control point pulls the curve towards it */}
          <Line filled={false} color="#52525b" position={{ x: 40, y: 110, endX: a.x, endY: a.y }} stroke={{ width: 1, dash: [4, 4] }} />
          <Line filled={false} color="#52525b" position={{ x: 400, y: 110, endX: b.x, endY: b.y }} stroke={{ width: 1, dash: [4, 4] }} />
          <Bezier
            color="#3b82f6"
            position={{ x: 40, y: 110, endX: 400, endY: 110 }}
            controlPoints={[a, b]}
            stroke={{ width: 4, cap: "round" }}
          />
          {handle({ x: 40, y: 110 }, "#e4e4e7")}
          {handle({ x: 400, y: 110 }, "#e4e4e7")}
          {handle(a, "#f59e0b")}
          {handle(b, "#f59e0b")}
        </Group>
      </Scene>
      <Controls>
        <Range label="1st x" value={a.x} onChange={(x) => setA({ ...a, x })} min={0} max={440} />
        <Range label="1st y" value={a.y} onChange={(y) => setA({ ...a, y })} min={0} max={220} />
        <Range label="2nd x" value={b.x} onChange={(x) => setB({ ...b, x })} min={0} max={440} />
        <Range label="2nd y" value={b.y} onChange={(y) => setB({ ...b, y })} min={0} max={220} />
      </Controls>
    </>
  );
}
