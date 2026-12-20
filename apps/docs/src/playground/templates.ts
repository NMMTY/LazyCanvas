/** A size to start a blank image from. */
export interface SizePreset {
  name: string;
  width: number;
  height: number;
}

export const SIZE_PRESETS: SizePreset[] = [
  { name: "Open Graph", width: 1200, height: 630 },
  { name: "Square", width: 1080, height: 1080 },
  { name: "Profile card", width: 900, height: 350 },
  { name: "Story", width: 1080, height: 1920 },
  { name: "Badge", width: 320, height: 96 },
];

/** A blank scene of the given size: a background and a line of text, centred. */
export function blankScene(width: number, height: number): string {
  const size = Math.max(16, Math.round(Math.min(width, height) / 10));
  return `import { Group, Morph, Scene, Text } from "@nmmty/adapter-react";

export default function Image() {
  return (
    <Scene width={${width}} height={${height}}>
      <Group layout={{ width: ${width}, height: ${height}, justifyContent: "center", alignItems: "center" }}>
        <Morph
          color="#18181b"
          size={{ width: ${width}, height: ${height} }}
          layout={{ position: "absolute", top: 0, left: 0 }}
        />
        <Text text="Hello, LazyCanvas!" color="#fafafa" font={{ family: "sans-serif", size: ${size}, weight: 700 }} />
      </Group>
    </Scene>
  );
}
`;
}

/** A template: a scene from the documentation examples. */
export interface Template {
  id: string;
  name: string;
  source: string;
}
