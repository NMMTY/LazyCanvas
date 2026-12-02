"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls, Range } from "./ui";

// A rank card for a chat bot: the layout is flexbox all the way down.
const themes = {
  midnight: { bg: "#18181b", accent: "#3b82f6" },
  forest: { bg: "#14201a", accent: "#22c55e" },
  ember: { bg: "#221a16", accent: "#f97316" },
};
const NEXT_LEVEL = 3000;
const BAR = 372;

const font = (size: number, weight = 400) => ({ family: "sans-serif", size, weight });

export default function CardRank() {
  const [xp, setXp] = useState(2430);
  const [theme, setTheme] = useState<keyof typeof themes>("midnight");
  const { bg, accent } = themes[theme];
  const fill = Math.max(30, ((BAR - 6) * xp) / NEXT_LEVEL);

  return (
    <>
      <Scene width={560} height={200}>
        <Group>
          <Morph
            color={bg}
            size={{ width: 560, height: 200, radius: { all: 24 } }}
            layout={{ width: 560, height: 200, flexDirection: "row", alignItems: "center", padding: 20, gap: 20 }}
          >
            {/* The avatar: a ring with a letter in it */}
            <Group layout={{ width: 120, height: 120 }}>
              <Morph color={accent} size={{ width: 120, height: 120, radius: { all: 60 } }} layout={{ position: "absolute" }} />
              {/* Capitals are about 0.72 em tall, so on the baseline 0.36 em below the middle they are centred */}
              <Text text="A" color="#ffffff" font={font(56, 700)} position={{ x: 60, y: 60 + 0.36 * 56 }} align="center" baseline="alphabetic" />
            </Group>

            <Group layout={{ flexDirection: "column", width: BAR, gap: 10 }}>
              <Text text="Ada Lovelace" color="#ffffff" font={font(34, 700)} align="left" />
              <Group layout={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: BAR }}>
                <Text text="@ada" color="#a1a1aa" font={font(18)} align="left" />
                <Morph
                  color="#ffffff"
                  size={{ width: 96, height: 26, radius: { all: 13 } }}
                  layout={{ width: 96, height: 26, flexDirection: "row", alignItems: "center", justifyContent: "center" }}
                >
                  <Text text="3 h 20 min" color="#18181b" font={font(14, 600)} align="center" baseline="middle" layout={{ position: "absolute" }} />
                </Morph>
              </Group>

              {/* The bar: the track holds the fill (out of the flow) and two labels */}
              <Morph
                color="#ffffff1f"
                size={{ width: BAR, height: 34, radius: { all: 17 } }}
                layout={{ width: BAR, height: 34, flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: [0, 14] }}
              >
                <Morph color={accent} size={{ width: fill, height: 28, radius: { all: 14 } }} layout={{ position: "absolute", left: 3, top: 3 }} />
                <Text text="LEVEL 12" color="#ffffff" font={font(14, 600)} align="left" baseline="middle" />
                <Text text={`${xp} / ${NEXT_LEVEL}`} color="#ffffff" font={font(14, 600)} align="right" baseline="middle" />
              </Morph>
            </Group>
          </Morph>
        </Group>
      </Scene>
      <Controls>
        <Range label="xp" value={xp} onChange={setXp} min={0} max={NEXT_LEVEL} step={30} />
        <Choice label="theme" value={theme} options={Object.keys(themes) as (keyof typeof themes)[]} onChange={setTheme} />
      </Controls>
    </>
  );
}
