import type { ComponentType } from "react";
import Animation from "./animation";
import Effects from "./effects";
import Fills from "./fills";
import Hello from "./hello";
import Layout from "./layout";
import Reactive from "./reactive";
import Shapes from "./shapes";
import Springs from "./springs";
import TextExample from "./text";
import TimelineExample from "./timeline";
import TransformExample from "./transform";
import ImagesExample from "./images";
import Profile from "./profile";
import Glass from "./glass";
import Outline from "./outline";

/** Every live example, by the file name used in `<Example name="…" />`. */
export const examples: Record<string, ComponentType> = {
  animation: Animation,
  effects: Effects,
  fills: Fills,
  hello: Hello,
  layout: Layout,
  reactive: Reactive,
  shapes: Shapes,
  springs: Springs,
  text: TextExample,
  timeline: TimelineExample,
  transform: TransformExample,
  images: ImagesExample,
  profile: Profile,
  glass: Glass,
  outline: Outline,
};
