"use client";

import { Group, Image, Morph } from "@nmmty/adapter-react";
import { Filters } from "@nmmty/lazycanvas";
import { useState } from "react";
import { Scene } from "./kit";
import { Controls, Range } from "./ui";

const picture = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#fde68a"/><circle cx="50" cy="40" r="18" fill="#ef4444"/><path d="M0 120 L60 52 L96 92 L122 64 L160 120 Z" fill="#3b82f6"/></svg>',
)}`;

export default function FiltersExample() {
  const [blur, setBlur] = useState(0);
  const [gray, setGray] = useState(0);
  const [hue, setHue] = useState(0);
  const [bright, setBright] = useState(100);

  // Any CSS filter string works, and several can be joined with a space.
  const filter = [Filters.blur(blur), Filters.grayscale(gray), Filters.hueRotate(hue), Filters.brightness(bright)].join(" ");

  return (
    <>
      <Scene width={440} height={170}>
        <Group>
          <Morph color="#18181b" size={{ width: 440, height: 170, radius: { all: 16 } }} position={{ x: 0, y: 0 }} centring="none" />
          <Image src={picture} size={{ width: 200, height: 150, radius: { all: 12 } }} position={{ x: 220, y: 85 }} filter={filter} />
        </Group>
      </Scene>
      <Controls>
        <Range label="blur" value={blur} onChange={setBlur} min={0} max={12} unit="px" />
        <Range label="grayscale" value={gray} onChange={setGray} min={0} max={100} unit="%" />
        <Range label="hueRotate" value={hue} onChange={setHue} min={0} max={360} unit="°" />
        <Range label="brightness" value={bright} onChange={setBright} min={20} max={200} unit="%" />
      </Controls>
    </>
  );
}
