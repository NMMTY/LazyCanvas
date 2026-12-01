"use client";

import { Group, Morph, Text } from "@nmmty/adapter-react";
import { useRef } from "react";
import { Scene } from "./kit";
import { Action, Controls } from "./ui";

// In a browser the canvas is a real <canvas>, so saving the picture is what any canvas does.
export default function ExportPng() {
  const canvas = useRef<HTMLCanvasElement | null>(null);

  const download = () => {
    canvas.current?.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "card.png";
      link.click();
      URL.revokeObjectURL(link.href);
    }, "image/png");
  };

  return (
    <>
      <Scene
        width={440}
        height={150}
        onReady={(_scene, element) => {
          canvas.current = element as HTMLCanvasElement;
        }}
      >
        <Group layout={{ width: 440, height: 150, justifyContent: "center", alignItems: "center", gap: 6 }}>
          <Morph color="#18181b" size={{ width: 440, height: 150, radius: { all: 20 } }} layout={{ position: "absolute", top: 0, left: 0 }} />
          <Text text="Order #4821" color="#fafafa" font={{ family: "sans-serif", size: 30, weight: 700 }} align="center" />
          <Text text="Shipped today" color="#a1a1aa" font={{ family: "sans-serif", size: 16, weight: 400 }} align="center" />
        </Group>
      </Scene>
      <Controls>
        <Action onClick={download}>Download card.png</Action>
      </Controls>
    </>
  );
}
