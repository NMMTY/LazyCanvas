"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range, TextInput } from "./ui";

const colors = { graphite: "#27272a", blue: "#1d4ed8", green: "#15803d", red: "#b91c1c" } as const;

export default function Reactive() {
  const [radius, setRadius] = useState(24);
  const [color, setColor] = useState<keyof typeof colors>("graphite");
  const [label, setLabel] = useState("Edit me");

  return (
    <>
      <Scene width={440} height={150}>
        <Group layout={{ width: 440, height: 150, justifyContent: "center", alignItems: "center" }}>
          <Morph
            color={colors[color]}
            size={{ width: 440, height: 150, radius: { all: radius } }}
            layout={{ position: "absolute", top: 0, left: 0 }}
          />
          <Text text={label} color="#ffffff" font={{ family: "sans-serif", size: 34, weight: 700 }} align="center" />
        </Group>
      </Scene>
      <Controls>
        <Range label="radius" value={radius} onChange={setRadius} min={0} max={75} />
        <Choice label="colour" value={color} options={["graphite", "blue", "green", "red"]} onChange={setColor} />
        <TextInput label="text" value={label} onChange={setLabel} />
      </Controls>
    </>
  );
}
