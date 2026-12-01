"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

const presets = {
  "1 : 1 : 1": [1, 1, 1],
  "fixed, grow, fixed": [0, 1, 0],
  "1 : 2 : 1": [1, 2, 1],
} as const;

const colors = ["#3b82f6", "#e4e4e7", "#71717a"];

export default function LayoutGrow() {
  const [preset, setPreset] = useState<keyof typeof presets>("1 : 2 : 1");
  const grows = presets[preset];

  return (
    <>
      <Scene width={440} height={150}>
        <Group>
          <Group layout={{ width: 440, height: 150, padding: 16, flexDirection: "row", gap: 10, alignItems: "center" }}>
            <Morph
              color="#18181b"
              size={{ width: 440, height: 150, radius: { all: 16 } }}
              layout={{ position: "absolute", top: 0, left: 0 }}
            />
            {grows.map((grow, i) => (
              <Morph
                key={colors[i]}
                color={colors[i]}
                size={{ width: 60, height: 70, radius: { all: 12 } }}
                // flexGrow shares out what is left; an item that does not grow keeps its width
                layout={{ flexGrow: grow, width: grow === 0 ? 60 : undefined, height: 70 }}
              />
            ))}
          </Group>
          <Text
            text={`flexGrow: ${grows.join(", ")}`}
            color="#ffffffcc"
            font={{ family: "monospace", size: 12, weight: 400 }}
            position={{ x: 220, y: 128 }}
            align="center"
            baseline="middle"
          />
        </Group>
      </Scene>
      <Controls>
        <Choice value={preset} options={Object.keys(presets) as (keyof typeof presets)[]} onChange={setPreset} />
      </Controls>
    </>
  );
}
