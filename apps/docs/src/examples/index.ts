import type { ComponentType } from "react";
import AnimationExample from "./animation";
import BakeBenchExample from "./bake-bench";
import BezierExample from "./bezier";
import BlendExample from "./blend";
import CardBalanceExample from "./card-balance";
import CardLevelExample from "./card-level";
import CardProfileExample from "./card-profile";
import CardRankExample from "./card-rank";
import CoordinatesExample from "./coordinates";
import EasingExample from "./easing";
import EffectsExample from "./effects";
import ExportPngExample from "./export-png";
import FillsExample from "./fills";
import FilmstripExample from "./filmstrip";
import FiltersExample from "./filters";
import GalleryExample from "./gallery";
import HelloExample from "./hello";
import HitTestExample from "./hit-test";
import ImagesExample from "./images";
import LayersExample from "./layers";
import LayoutExample from "./layout";
import LayoutGrowExample from "./layout-grow";
import LayoutNestingExample from "./layout-nesting";
import PathsExample from "./paths";
import ReactChartExample from "./react-chart";
import ReactPointerExample from "./react-pointer";
import ReactiveExample from "./reactive";
import ScrubExample from "./scrub";
import ShadowExample from "./shadow";
import ShapesExample from "./shapes";
import SpringPlaygroundExample from "./spring-playground";
import SpringsExample from "./springs";
import StaggerExample from "./stagger";
import StrokesExample from "./strokes";
import TextExample from "./text";
import TextPlaygroundExample from "./text-playground";
import TimelineExample from "./timeline";
import TransformExample from "./transform";
import TransformPlaygroundExample from "./transform-playground";
import UnitsExample from "./units";

/** Every live example, by the file name used in `<Example name="…" />`. */
export const examples: Record<string, ComponentType> = {
  animation: AnimationExample,
  "bake-bench": BakeBenchExample,
  bezier: BezierExample,
  blend: BlendExample,
  "card-balance": CardBalanceExample,
  "card-level": CardLevelExample,
  "card-profile": CardProfileExample,
  "card-rank": CardRankExample,
  coordinates: CoordinatesExample,
  easing: EasingExample,
  effects: EffectsExample,
  "export-png": ExportPngExample,
  fills: FillsExample,
  filmstrip: FilmstripExample,
  filters: FiltersExample,
  gallery: GalleryExample,
  hello: HelloExample,
  "hit-test": HitTestExample,
  images: ImagesExample,
  layers: LayersExample,
  layout: LayoutExample,
  "layout-grow": LayoutGrowExample,
  "layout-nesting": LayoutNestingExample,
  paths: PathsExample,
  "react-chart": ReactChartExample,
  "react-pointer": ReactPointerExample,
  reactive: ReactiveExample,
  scrub: ScrubExample,
  shadow: ShadowExample,
  shapes: ShapesExample,
  "spring-playground": SpringPlaygroundExample,
  springs: SpringsExample,
  stagger: StaggerExample,
  strokes: StrokesExample,
  text: TextExample,
  "text-playground": TextPlaygroundExample,
  timeline: TimelineExample,
  transform: TransformExample,
  "transform-playground": TransformPlaygroundExample,
  units: UnitsExample,
};
