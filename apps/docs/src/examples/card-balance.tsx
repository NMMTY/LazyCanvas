"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

// A balance card: two numbers, a card number and a name, laid out as columns.
const themes = { graphite: "#27272a", ocean: "#1e3a5f", moss: "#27402f" } as const;

const font = (size: number, weight = 400) => ({ family: "sans-serif", size, weight });

export default function CardBalance() {
  const [theme, setTheme] = useState<keyof typeof themes>("graphite");

  return (
    <>
      <Scene width={430} height={250}>
        <Group>
          <Morph
            color={themes[theme]}
            size={{ width: 430, height: 250, radius: { all: 24 } }}
            layout={{ width: 430, height: 250, flexDirection: "column", justifyContent: "space-between", padding: 26 }}
          >
            {/* Two overlapping circles, in the corner */}
            <Morph color="#ffffff" opacity={0.55} size={{ width: 36, height: 36, radius: { all: 18 } }} layout={{ position: "absolute", top: 24, right: 52 }} />
            <Morph color="#ffffff" opacity={0.55} size={{ width: 36, height: 36, radius: { all: 18 } }} layout={{ position: "absolute", top: 24, right: 28 }} />

            <Group layout={{ flexDirection: "column", gap: 6 }}>
              <Text text="Wallet  1,240" color="#ffffff" font={font(20, 600)} align="left" />
              <Text text="Bank  8,900" color="#ffffffb3" font={font(20)} align="left" />
            </Group>

            <Group layout={{ flexDirection: "column", gap: 16 }}>
              <Text text="4242  1234  5678  0000" color="#ffffff" font={{ family: "monospace", size: 26, weight: 400 }} align="left" />
              <Text text="ADA LOVELACE" color="#ffffffb3" font={font(16, 600)} align="left" />
            </Group>
          </Morph>
        </Group>
      </Scene>
      <Controls>
        <Choice label="colour" value={theme} options={Object.keys(themes) as (keyof typeof themes)[]} onChange={setTheme} />
      </Controls>
    </>
  );
}
