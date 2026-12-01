"use client";

import { Bezier, Group, Image, Line, Morph, Path2D, Polygon, Quadratic, Text } from "@nmmty/adapter-react";
import { Scene } from "./kit";

// A small picture made on the spot, so that the example needs no file or network.
const picture = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#fde68a"/><circle cx="32" cy="34" r="12" fill="#f59e0b"/><path d="M0 96 L36 52 L58 76 L74 58 L96 96 Z" fill="#0ea5e9"/></svg>',
)}`;

const label = (text: string, x: number, y: number) => (
  <Text
    text={text}
    color="#a1a1aa"
    font={{ family: "sans-serif", size: 13, weight: 600 }}
    position={{ x, y }}
    align="center"
    baseline="middle"
  />
);

export default function Layers() {
  // Four cells in a row, two rows: the centre of each cell is where its layer goes.
  const cx = (col: number) => 70 + col * 140;
  const cy = (row: number) => 56 + row * 124;

  return (
    <Scene width={560} height={260}>
      <Group>
        <Morph color="#18181b" size={{ width: 560, height: 260, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />

        <Morph color="#3b82f6" size={{ width: 72, height: 72, radius: { all: 18 } }} position={{ x: cx(0), y: cy(0) }} />
        {label("Morph", cx(0), cy(0) + 56)}

        <Text text="Text" color="#fafafa" font={{ family: "sans-serif", size: 34, weight: 700 }} position={{ x: cx(1), y: cy(0) }} align="center" baseline="middle" />
        {label("Text", cx(1), cy(0) + 56)}

        <Image src={picture} size={{ width: 72, height: 72, radius: { all: 12 } }} position={{ x: cx(2), y: cy(0) }} />
        {label("Image", cx(2), cy(0) + 56)}

        <Polygon color="#22c55e" size={{ width: 76, height: 76, count: 6, radius: 0 }} position={{ x: cx(3), y: cy(0) }} />
        {label("Polygon", cx(3), cy(0) + 56)}

        <Line filled={false} position={{ x: cx(0) - 36, y: cy(1) + 20, endX: cx(0) + 36, endY: cy(1) - 20 }} color="#f43f5e" stroke={{ width: 5, cap: "round" }} />
        {label("Line", cx(0), cy(1) + 56)}

        <Quadratic filled={false}
          position={{ x: cx(1) - 38, y: cy(1) + 18, endX: cx(1) + 38, endY: cy(1) + 18 }}
          controlPoints={[{ x: cx(1), y: cy(1) - 40 }]}
          color="#38bdf8"
          stroke={{ width: 5, cap: "round" }}
        />
        {label("Quadratic", cx(1), cy(1) + 56)}

        <Bezier
          position={{ x: cx(2) - 38, y: cy(1) + 20, endX: cx(2) + 38, endY: cy(1) - 20 }}
          controlPoints={[{ x: cx(2) - 38, y: cy(1) - 30 }, { x: cx(2) + 38, y: cy(1) + 30 }]}
          color="#f59e0b"
          stroke={{ width: 5, cap: "round" }}
        />
        {label("Bezier", cx(2), cy(1) + 56)}

        {/* a path is drawn where its own coordinates are, so the cell's position is in the string */}
        <Path2D path2D={`M${cx(3) - 20} ${cy(1) + 20} L${cx(3)} ${cy(1) - 24} L${cx(3) + 20} ${cy(1) + 20} L${cx(3)} ${cy(1) + 8} Z`} color="#a1a1aa" />
        {label("Path2D", cx(3), cy(1) + 56)}
      </Group>
    </Scene>
  );
}
