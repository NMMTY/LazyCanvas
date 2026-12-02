"use client";

import { Group, Morph, Polygon, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Controls, Range } from "./ui";

// A level-up card: two hexagons and an arrow.
const font = (size: number, weight = 400) => ({ family: "sans-serif", size, weight });

// A plain function that returns layers. (A component of your own would not be drawn: only layers are.)
function hex(value: number, color: string) {
  return (
    <Group layout={{ width: 76, height: 76 }}>
      <Polygon
        color={color}
        size={{ width: 76, height: 76, count: 6, radius: 8 }}
        stroke={{ width: 3 }}
        layout={{ position: "absolute", width: 76, height: 76 }}
      />
      {/* Digits are about 0.72 em tall, so on the baseline 0.36 em below the middle they are centred */}
      <Text
        text={`${value}`}
        color="#ffffff"
        font={{ family: "monospace", size: 30, weight: 400 }}
        position={{ x: 38, y: 38 + 0.36 * 30 }}
        align="center"
        baseline="alphabetic"
      />
    </Group>
  );
}

export default function CardLevel() {
  const [level, setLevel] = useState(12);

  return (
    <>
      <Scene width={420} height={120}>
        <Group>
          <Morph
            color="#18181b"
            size={{ width: 420, height: 120, radius: { all: 22 } }}
            layout={{ width: 420, height: 120, flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 22 }}
          >
            <Group layout={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
              {hex(level - 1, "#52525b")}
              <Text text="→" color="#a1a1aa" font={font(30)} align="left" />
              {hex(level, "#3b82f6")}
            </Group>
            <Group layout={{ flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
              <Text text="LEVEL UP" color="#ffffff" font={font(20, 700)} align="right" />
              <Text text="Ada Lovelace" color="#a1a1aa" font={font(14)} align="right" />
            </Group>
          </Morph>
        </Group>
      </Scene>
      <Controls>
        <Range label="level" value={level} onChange={setLevel} min={2} max={99} />
      </Controls>
    </>
  );
}
