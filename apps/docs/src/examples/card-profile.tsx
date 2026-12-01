"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { Scene } from "./kit";

// A profile card: a header, then two panels side by side.
const font = (size: number, weight = 400) => ({ family: "sans-serif", size, weight });

// A plain function that returns layers. (A component of your own would not be drawn: only layers are.)
function panel(title: string, width: number, children: React.ReactNode) {
  return (
    <Morph
      color="#27272a"
      size={{ width, height: 116, radius: { all: 16 } }}
      layout={{ width, height: 116, flexDirection: "column", padding: 16, gap: 10 }}
    >
      <Text text={title} color="#a1a1aa" font={font(13, 600)} align="left" />
      {children}
    </Morph>
  );
}

export default function CardProfile() {
  return (
    <Scene width={520} height={250}>
      <Group>
        <Morph
          color="#18181b"
          size={{ width: 520, height: 250, radius: { all: 24 } }}
          layout={{ width: 520, height: 250, flexDirection: "column", padding: 20, gap: 16 }}
        >
          <Group layout={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Group layout={{ width: 64, height: 64, alignItems: "center", justifyContent: "center" }}>
              <Morph color="#3b82f6" size={{ width: 64, height: 64, radius: { all: 32 } }} layout={{ position: "absolute" }} />
              <Text text="A" color="#ffffff" font={font(30, 700)} align="center" baseline="middle" />
            </Group>
            <Group layout={{ flexDirection: "column", gap: 4 }}>
              <Text text="Ada Lovelace" color="#ffffff" font={font(26, 700)} align="left" />
              <Text text="@ada · joined 2024" color="#a1a1aa" font={font(14)} align="left" />
            </Group>
          </Group>

          <Group layout={{ flexDirection: "row", gap: 16 }}>
            {panel(
              "BIOGRAPHY",
              286,
              <Text
                text="Writes programs for machines that do not exist yet. Collects tiny notes and big ideas."
                color="#e4e4e7"
                font={font(15)}
                align="left"
                multiline={{ enabled: true, spacing: 1.25 }}
                size={{ width: 250, height: 80 }}
              />,
            )}
            {panel(
              "STATS",
              178,
              ["Level 12", "3 h 20 min voice", "1,284 messages"].map((line) => (
                <Text key={line} text={line} color="#e4e4e7" font={font(15)} align="left" />
              )),
            )}
          </Group>
        </Morph>
      </Group>
    </Scene>
  );
}
