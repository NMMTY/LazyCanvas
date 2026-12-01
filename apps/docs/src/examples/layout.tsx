"use client";

import { Group, Morph } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range } from "./ui";

const items = [
  { color: "#3b82f6", width: 56, height: 56 },
  { color: "#e4e4e7", width: 40, height: 88 },
  { color: "#71717a", width: 72, height: 40 },
  { color: "#a1a1aa", width: 48, height: 64 },
];

export default function Layout() {
  const [flexDirection, setDirection] = useState<"row" | "column">("row");
  const [justifyContent, setJustify] = useState<"flex-start" | "center" | "flex-end" | "space-between" | "space-around">("flex-start");
  const [alignItems, setAlign] = useState<"flex-start" | "center" | "flex-end">("center");
  const [gap, setGap] = useState(12);

  return (
    <>
      <Scene width={440} height={230}>
        <Group layout={{ width: 440, height: 230, padding: 16, flexDirection, justifyContent, alignItems, gap }}>
          {/* The background does not take part in the flow */}
          <Morph
            color="#18181b"
            size={{ width: 440, height: 230, radius: { all: 16 } }}
            layout={{ position: "absolute", top: 0, left: 0 }}
          />
          {items.map((item) => (
            <Morph
              key={item.color}
              color={item.color}
              size={{ width: item.width, height: item.height, radius: { all: 10 } }}
              layout={{ width: item.width, height: item.height }}
            />
          ))}
        </Group>
      </Scene>
      <Controls>
        <Choice label="flexDirection" value={flexDirection} options={["row", "column"]} onChange={setDirection} />
        <Choice
          label="justifyContent"
          value={justifyContent}
          options={["flex-start", "center", "flex-end", "space-between", "space-around"]}
          onChange={setJustify}
        />
        <Choice label="alignItems" value={alignItems} options={["flex-start", "center", "flex-end"]} onChange={setAlign} />
        <Range label="gap" value={gap} onChange={setGap} min={0} max={40} />
      </Controls>
    </>
  );
}
