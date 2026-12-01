"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

const datasets = {
  week: { labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], values: [42, 58, 51, 74, 66, 38, 29] },
  quarter: { labels: ["Jan", "Feb", "Mar"], values: [120, 168, 143] },
} as const;

// Data in, picture out: the bars are an ordinary `map`.
export default function ReactChart() {
  const [name, setName] = useState<keyof typeof datasets>("week");
  const { labels, values } = datasets[name];
  const max = Math.max(...values);
  const slot = 360 / values.length;

  return (
    <>
      <Scene width={440} height={200}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 200, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          {/* Leaf layers only: a Group between the root and these would be stacked by the layout */}
          {values.flatMap((value, i) => {
            const height = (value / max) * 110;
            const x = 40 + i * slot + slot / 2;
            return [
              <Morph
                key={`bar-${labels[i]}`}
                color={value === max ? "#3b82f6" : "#3f3f46"}
                size={{ width: Math.min(34, slot - 12), height, radius: { all: 6 } }}
                position={{ x, y: 160 - height / 2 }}
              />,
              <Text key={`value-${labels[i]}`} text={`${value}`} color="#e4e4e7" font={{ family: "sans-serif", size: 12, weight: 600 }} position={{ x, y: 160 - height - 12 }} align="center" baseline="middle" />,
              <Text key={`label-${labels[i]}`} text={labels[i]} color="#a1a1aa" font={{ family: "sans-serif", size: 12, weight: 400 }} position={{ x, y: 180 }} align="center" baseline="middle" />,
            ];
          })}
        </Group>
      </Scene>
      <Controls>
        <Choice label="data" value={name} options={["week", "quarter"]} onChange={setName} />
      </Controls>
    </>
  );
}
