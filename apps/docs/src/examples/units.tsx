"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useState } from "react";
import { Scene } from "./kit";
import { Choice, Controls } from "./ui";

export default function Units() {
  const [width, setWidth] = useState("50%");
  const [radius, setRadius] = useState("16");

  return (
    <>
      {/* Percentages are of the canvas, so this one is drawn at its real size */}
      <Scene width={440} height={150} pixelRatio={1}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 150, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          <Morph
            color="#3b82f6"
            size={{
              width: width.endsWith("%") ? (width as `${number}%`) : Number(width),
              height: 70,
              radius: { all: radius.endsWith("%") ? (radius as `${number}%`) : Number(radius) },
            }}
            position={{ x: 20, y: 20 }}
            centring="none"
          />
          <Text
            text={`width: ${JSON.stringify(Number.isNaN(Number(width)) ? width : Number(width))}   radius: ${JSON.stringify(Number.isNaN(Number(radius)) ? radius : Number(radius))}`}
            color="#e4e4e7"
            font={{ family: "monospace", size: 13, weight: 400 }}
            position={{ x: 20, y: 118 }}
            align="left"
            baseline="middle"
          />
        </Group>
      </Scene>
      <Controls>
        <Choice label="width" value={width} options={["120", "25%", "50%", "100%"]} onChange={setWidth} />
        <Choice label="radius" value={radius} options={["0", "16", "50%"]} onChange={setRadius} />
      </Controls>
    </>
  );
}
