"use client";

import { Group, Line, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range } from "./ui";

export default function TextPlayground() {
  const [size, setSize] = useState(36);
  const [weight, setWeight] = useState<"400" | "700">("700");
  const [spacing, setSpacing] = useState(0);
  const [align, setAlign] = useState<"left" | "center" | "right">("center");
  const [baseline, setBaseline] = useState<"top" | "middle" | "alphabetic">("middle");

  return (
    <>
      <Scene width={440} height={150}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 150, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          {/* The point the text is anchored to: x 220, y 75 */}
          <Line filled={false} color="#3f3f46" position={{ x: 220, y: 10, endX: 220, endY: 140 }} stroke={{ width: 1 }} />
          <Line filled={false} color="#3f3f46" position={{ x: 10, y: 75, endX: 430, endY: 75 }} stroke={{ width: 1 }} />
          <Text
            text="Hello, text"
            color="#fafafa"
            font={{ family: "sans-serif", size, weight: Number(weight) }}
            letterSpacing={spacing}
            position={{ x: 220, y: 75 }}
            align={align}
            baseline={baseline}
          />
        </Group>
      </Scene>
      <Controls>
        <Range label="size" value={size} onChange={setSize} min={12} max={64} />
        <Range label="letterSpacing" value={spacing} onChange={setSpacing} min={-2} max={20} />
        <Choice label="weight" value={weight} options={["400", "700"]} onChange={setWeight} />
        <Choice label="align" value={align} options={["left", "center", "right"]} onChange={setAlign} />
        <Choice label="baseline" value={baseline} options={["top", "middle", "alphabetic"]} onChange={setBaseline} />
      </Controls>
    </>
  );
}
