"use client";

import { Group, Line, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range } from "./ui";

export default function Coordinates() {
  const [x, setX] = useState(200);
  const [y, setY] = useState(100);
  const [centring, setCentring] = useState<"none" | "center">("center");

  // A grid every 40 px, so that the numbers mean something.
  const columns = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const rows = [1, 2, 3, 4, 5];

  return (
    <>
      <Scene width={440} height={220}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 220, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          {columns.map((c) => (
            <Line filled={false} key={`c${c}`} position={{ x: c * 40, y: 0, endX: c * 40, endY: 220 }} color="#ffffff14" stroke={{ width: 1 }} />
          ))}
          {rows.map((r) => (
            <Line filled={false} key={`r${r}`} position={{ x: 0, y: r * 40, endX: 440, endY: r * 40 }} color="#ffffff14" stroke={{ width: 1 }} />
          ))}

          <Morph
            color="#3b82f6cc"
            size={{ width: 100, height: 70, radius: { all: 14 } }}
            position={{ x, y }}
            centring={centring}
          />

          {/* The point `position` names */}
          <Morph color="#f59e0b" size={{ width: 10, height: 10, radius: { all: 5 } }} position={{ x, y }} />
          <Text
            text={`position { x: ${x}, y: ${y} }`}
            color="#e4e4e7"
            font={{ family: "monospace", size: 13, weight: 400 }}
            position={{ x: 14, y: 14 }}
            align="left"
            baseline="top"
          />
        </Group>
      </Scene>
      <Controls>
        <Range label="x" value={x} onChange={setX} min={0} max={440} step={10} />
        <Range label="y" value={y} onChange={setY} min={0} max={220} step={10} />
        <Choice label="centring" value={centring} options={["center", "none"]} onChange={setCentring} />
      </Controls>
    </>
  );
}
