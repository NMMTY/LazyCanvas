"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range } from "./ui";

const names = ["Ada", "Ada Lovelace", "Augusta Ada King-Noel"] as const;

export default function LayoutNesting() {
  const [name, setName] = useState<(typeof names)[number]>("Ada Lovelace");
  const [padding, setPadding] = useState(16);

  return (
    <>
      <Scene width={440} height={120}>
        <Group>
          {/* A row: avatar, a column with two lines of text, empty space that grows, a badge. A Group with no flexDirection would stretch to the whole width, so the spacer has one. */}
          <Group layout={{ width: 440, height: 120, padding, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Morph
              color="#18181b"
              size={{ width: 440, height: 120, radius: { all: 16 } }}
              layout={{ position: "absolute", top: 0, left: 0 }}
            />
            <Morph
              color="#3b82f6"
              size={{ width: 64, height: 64, radius: { all: 32 } }}
              layout={{ width: 64, height: 64 }}
            />
            <Group layout={{ flexDirection: "column", gap: 4 }}>
              <Text text={name} color="#fafafa" font={{ family: "sans-serif", size: 22, weight: 700 }} align="left" />
              <Text text="analytical engineer" color="#a1a1aa" font={{ family: "sans-serif", size: 14, weight: 400 }} align="left" />
            </Group>
            <Group layout={{ flexDirection: "row", flexGrow: 1 }} />
            <Morph
              color="#22c55e"
              size={{ width: 54, height: 26, radius: { all: 13 } }}
              layout={{ width: 54, height: 26, flexDirection: "row", alignItems: "center", justifyContent: "center" }}
            >
              {/* absolute: taken out of the flow, but still centred by the parent's alignItems and justifyContent */}
              <Text
                text="PRO"
                color="#052e16"
                font={{ family: "sans-serif", size: 13, weight: 700 }}
                align="center"
                baseline="middle"
                layout={{ position: "absolute" }}
              />
            </Morph>
          </Group>
        </Group>
      </Scene>
      <Controls>
        <Choice label="name" value={name} options={names} onChange={setName} />
        <Range label="padding" value={padding} onChange={setPadding} min={0} max={40} />
      </Controls>
    </>
  );
}
