import { BrowserCanvasAdapter } from "@nmmty/adapter-browser";
import * as lc from "@nmmty/lazycanvas";
import {
  type ICanvas,
  type ICanvasAdapter,
  type LayerCacheOptions,
  Scene as LazyScene,
  type Signal,
  type ThreadGenerator,
  collectFontSpecs,
  createElement,
} from "@nmmty/lazycanvas";
import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  createContext,
  useContext,
  forwardRef,
  useImperativeHandle,
  type ReactNode,
  type ForwardRefExoticComponent,
  type RefAttributes,
} from "react";

// ---------------------------------------------------------------------------
// LazyCanvas layer class registry
// ---------------------------------------------------------------------------

interface LayerMeta {
  classRef: any;
  component?: ForwardRefExoticComponent<any>;
}

const LAYER_REGISTRY: Record<string, LayerMeta> = {};

/**
 * Marker symbol to identify wrapper components created by `layerComponent`.
 */
const LAZY_LAYER_CLASS = Symbol.for("@nmmty/adapter-react:layerClass");

/**
 * Register a LazyCanvas layer class for use in JSX.
 * Returns a React component wrapper that can be used directly.
 *
 * @example
 * ```tsx
 * import { registerLayer } from "@nmmty/adapter-react";
 * import { Badge } from "./Badge"; // your own layer class
 *
 * const BadgeComponent = registerLayer("Badge", Badge);
 *
 * // Use in JSX:
 * <BadgeComponent color="#ff0000" size={{ width: 200, height: 100 }} />
 * ```
 */
export function registerLayer<T extends Record<string, any>>(
  name: string,
  LayerClass: new (props?: T, misc?: any) => any,
): ForwardRefExoticComponent<T & { children?: React.ReactNode } & RefAttributes<any>> {
  if (!LAYER_REGISTRY[name]) {
    const component = createLayerComponent(LayerClass, name);
    LAYER_REGISTRY[name] = { classRef: LayerClass, component };
  }
  return LAYER_REGISTRY[name].component!;
}

/**
 * Create a React component wrapper around a LazyCanvas layer class.
 * The wrapper stores props and attaches a `__lazyLayerClass` marker so that
 * the Scene's tree converter can instantiate the real layer. A `ref` on the
 * component receives that layer instance, as it does with the core JSX runtime.
 *
 * @example
 * ```tsx
 * import { createLayerComponent } from "@nmmty/adapter-react";
 * import { Badge } from "./Badge"; // your own layer class
 *
 * const BadgeComponent = createLayerComponent(Badge);
 *
 * // Use in JSX:
 * <BadgeComponent color="#ff0000" size={{ width: 200, height: 100 }} />
 * ```
 */
export function createLayerComponent<T extends Record<string, any>, I extends object = any>(
  LayerClass: new (props?: T, misc?: any) => I,
  displayName?: string,
): ForwardRefExoticComponent<T & { children?: React.ReactNode } & RefAttributes<I>> {
  // The component never renders DOM: `createElementTree` reads the marker below
  // and instantiates the real layer from the element's props.
  const Wrapper = forwardRef<I, T & { children?: React.ReactNode }>(
    () => null,
  ) as ForwardRefExoticComponent<T & { children?: React.ReactNode } & RefAttributes<I>> & {
    [LAZY_LAYER_CLASS]: any;
  };

  const name = displayName || LayerClass.name || "LazyLayer";
  Wrapper.displayName = name;
  (Wrapper as any)[LAZY_LAYER_CLASS] = LayerClass;

  return Wrapper;
}

/**
 * Check if a React component type is a LazyCanvas layer wrapper.
 */
function getLayerClass(type: any): any {
  if (!type) return null;
  if (type[LAZY_LAYER_CLASS]) return type[LAZY_LAYER_CLASS];
  if (typeof type === "function" && type.displayName) {
    const meta = LAYER_REGISTRY[type.displayName];
    if (meta) return meta.classRef;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Scene context
// ---------------------------------------------------------------------------

/** The value of the scene context: the live scene, its canvas and the adapter. */
export interface SceneContextValue {
  scene: LazyScene | null;
  canvas: ICanvas | null;
  adapter: ICanvasAdapter;
}

const SceneContext = createContext<SceneContextValue>({
  scene: null,
  canvas: null,
  adapter: null as any,
});

/**
 * Hook to access the Scene context from child components.
 */
export function useScene(): SceneContextValue {
  return useContext(SceneContext);
}

// ---------------------------------------------------------------------------
// Tree conversion: React elements → LazyCanvas instances
// ---------------------------------------------------------------------------

function createElementTree(
  element: React.ReactElement | React.ReactElement[] | null,
  adapter: ICanvasAdapter,
): any {
  if (!element) return null;

  if (Array.isArray(element)) {
    return element.map((el) => createElementTree(el, adapter)).filter(Boolean);
  }

  if (!React.isValidElement(element)) {
    return null;
  }

  const { type, props } = element;
  const elementProps = props || {};
  const elementChildren = (elementProps as any).children;

  // Fragment
  if (type === React.Fragment) {
    const childArray = React.Children.toArray(elementChildren);
    return childArray
      .map((child) => (React.isValidElement(child) ? createElementTree(child, adapter) : null))
      .filter(Boolean);
  }

  // <group> intrinsic
  if (type === "group") {
    const lcChildren = React.Children.toArray(elementChildren)
      .map((child) => (React.isValidElement(child) ? createElementTree(child, adapter) : null))
      .filter(Boolean);
    const { children: _, ...groupProps } = elementProps as any;
    return createElement("group", groupProps, ...lcChildren);
  }

  const LayerClass = getLayerClass(type);
  if (LayerClass) {
    return instantiateLayer(
      LayerClass,
      elementProps,
      elementChildren,
      adapter,
      elementRef(element),
    );
  }

  // Function / class component: look it up in the registry by display name.
  // Anything unknown (plain DOM elements and user components) is skipped.
  if (typeof type === "function") {
    const name = (type as any).displayName || (type as any).name || "";
    const meta = LAYER_REGISTRY[name];
    if (meta) {
      return instantiateLayer(
        meta.classRef,
        elementProps,
        elementChildren,
        adapter,
        elementRef(element),
      );
    }
    return null;
  }

  return null;
}

/** The `ref` of an element: a prop from React 19 on, a field of the element before that. */
function elementRef(element: React.ReactElement): unknown {
  const fromProps = (element.props as any)?.ref;
  if (fromProps !== undefined) return fromProps;
  // Reading `element.ref` warns in React 19, where it no longer exists.
  return Number.parseInt(React.version, 10) < 19 ? (element as any).ref : undefined;
}

/** Hands `instance` to a callback ref or a ref object, as the core JSX runtime does. */
function setRef(ref: unknown, instance: unknown): void {
  if (typeof ref === "function") ref(instance);
  else if (ref && typeof ref === "object" && "current" in ref)
    (ref as { current: unknown }).current = instance;
}

/**
 * The props with every pattern whose scene is written in JSX (`src: { width, height, layers: <Group>…</Group> }`)
 * replaced by one whose layers are real layers. Only plain objects and arrays are looked into, a few levels
 * deep (`color`, `stroke[].color`, the colour of an effect); the props given are left as they are.
 */
export function withPatternLayers<T>(
  value: T,
  convert: (layers: unknown) => unknown,
  depth = 4,
): T {
  if (value instanceof lc.Pattern) {
    const src = value.src;
    if (!lc.isPatternScene(src)) return value;
    const list = (Array.isArray(src.layers) ? src.layers : [src.layers]).flat(
      Number.POSITIVE_INFINITY,
    );
    if (!list.some((item) => React.isValidElement(item))) return value;
    const layers = convert(list);
    return new lc.Pattern({
      props: { type: value.type, src: { width: src.width, height: src.height, layers } },
    }) as T;
  }
  if (depth <= 0 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const next = withPatternLayers(item, convert, depth - 1);
      if (next !== item) changed = true;
      return next;
    });
    return (changed ? out : value) as T;
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  let out: Record<string, unknown> | null = null;
  for (const [key, item] of Object.entries(value)) {
    const next = withPatternLayers(item, convert, depth - 1);
    if (next !== item) {
      out ??= { ...(value as Record<string, unknown>) };
      out[key] = next;
    }
  }
  return (out ?? value) as T;
}

function instantiateLayer(
  LayerClass: any,
  props: Record<string, any>,
  children: any,
  adapter: ICanvasAdapter,
  ref?: unknown,
): any {
  const { children: _c, ref: _r, ...rawProps } = props;
  const layerProps = withPatternLayers(rawProps, (layers) =>
    createElementTree(layers as React.ReactElement[], adapter),
  );
  const instance = new LayerClass(layerProps, {});
  setRef(ref, instance);

  if (children) {
    const lcChildren = React.Children.toArray(children)
      .map((child) => (React.isValidElement(child) ? createElementTree(child, adapter) : null))
      .filter(Boolean);
    if (lcChildren.length > 0 && instance.add) {
      instance.add(...lcChildren);
    }
  }

  return instance;
}

// ---------------------------------------------------------------------------
// Scene component
// ---------------------------------------------------------------------------

/** Replaces the content of `target` with `source` in one synchronous step. */
function present(target: HTMLCanvasElement, source: ICanvas): void {
  const ctx = target.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source as unknown as CanvasImageSource, 0, 0);
}

/** A function that returns a fresh animation generator, so a looping scene can replay it. */
export type AnimationFactory = () => ThreadGenerator;

/** The imperative handle exposed through `<Scene ref>`. */
export interface SceneRef {
  renderFrame(time: number): Promise<void>;
  playAnimation(signal: Signal<any>, generatorOrFactory: any): void;
  addAnimation(generatorOrFactory: any): void;
  clearAnimations(): void;
  resetTimeline(): void;
  getLayer(id: string): any | undefined;
  readonly scene: LazyScene | null;
}

/** Props of {@link Scene}. */
export interface SceneProps {
  width: number;
  height: number;
  children: ReactNode;
  adapter?: ICanvasAdapter;
  className?: string;
  style?: React.CSSProperties;
  onReady?: (scene: LazyScene, canvas: ICanvas) => void;
  onFrame?: (scene: LazyScene) => void;
  autoRender?: boolean;
  /** false = single render, true = infinite loop, number = duration in seconds */
  animated?: boolean | number;
  debug?: boolean;
  /**
   * Keep the picture of layers between frames and reuse it while nothing that shows in it has
   * changed (default `true`). A scene that is redrawn on every change (a live preview) skips the
   * expensive layers, such as blurred shapes, that did not change, and repaints a blurred shape
   * whose only change is its colour instead of blurring it again. Pass `false` to draw every
   * layer in every frame, or options to tune the memory the pictures may take. See `LayerCache`.
   */
  cache?: boolean | LayerCacheOptions;
}

/**
 * Renders a LazyCanvas scene onto a `<canvas>` element.
 *
 * The children are layer components (`Morph`, `Text`, `Group`, ...), not DOM:
 * they are converted into LazyCanvas layers and redrawn whenever they change.
 *
 * @example
 * ```tsx
 * <Scene width={320} height={96}>
 *   <Morph color="#7c3aed" size={{ width: 320, height: 96 }} />
 * </Scene>
 * ```
 */
export const Scene = forwardRef<SceneRef, SceneProps>(function Scene(
  {
    width,
    height,
    children,
    adapter,
    className,
    style,
    onReady,
    onFrame,
    autoRender = true,
    animated = false,
    debug = false,
    cache = true,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<LazyScene | null>(null);
  const adapterRef = useRef<ICanvasAdapter | null>(adapter ?? null);

  // Callbacks are read through refs so that a new inline function on every
  // parent render does not tear down the scene or restart the animation loop.
  const onReadyRef = useRef(onReady);
  const onFrameRef = useRef(onFrame);
  onReadyRef.current = onReady;
  onFrameRef.current = onFrame;
  // Options are read when a scene is created; only switching the cache on or off recreates it.
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const cacheOn = cache !== false;

  // Stores registered animation factories so a loop can replay them.
  type AnimEntry = { signal: Signal<any> | null; factory: () => ThreadGenerator };
  const animEntriesRef = useRef<AnimEntry[]>([]);
  const origPlayRef = useRef<(signal: any, gen: any) => void>(() => {});
  const origAddRef = useRef<(gen: any) => void>(() => {});

  // Bumped whenever a new LazyScene instance exists, so the render effects
  // below re-run against it.
  const [sceneGeneration, setSceneGeneration] = useState(0);

  const [contextValue, setContextValue] = useState<SceneContextValue>({
    scene: null,
    canvas: null,
    adapter: adapterRef.current as ICanvasAdapter,
  });

  const flushAnimations = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.clearAnimations();
    scene.resetTimeline();
    for (const entry of animEntriesRef.current) {
      if (entry.signal) {
        origPlayRef.current(entry.signal, entry.factory());
      } else {
        origAddRef.current(entry.factory());
      }
    }
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      get scene() {
        return sceneRef.current;
      },
      renderFrame(time: number) {
        if (!sceneRef.current) return Promise.resolve();
        return sceneRef.current.renderFrame(time);
      },
      playAnimation(signal: Signal<any>, genOrFactory: any) {
        sceneRef.current?.playAnimation(signal, genOrFactory);
      },
      addAnimation(genOrFactory: any) {
        sceneRef.current?.addAnimation(genOrFactory);
      },
      clearAnimations() {
        animEntriesRef.current = [];
        sceneRef.current?.clearAnimations();
      },
      resetTimeline() {
        sceneRef.current?.resetTimeline();
      },
      getLayer(id: string) {
        return sceneRef.current?.getLayer(id);
      },
    }),
    [],
  );

  // --- Scene lifecycle ------------------------------------------------------
  useEffect(() => {
    const visible = canvasRef.current;
    if (!visible) return;

    // Frames are drawn layer by layer with awaits in between (images, fonts), and the browser
    // paints in those gaps. Drawing straight onto the visible canvas therefore shows half-drawn
    // frames, and on a scene that is redrawn all the time it shows little else. So the scene
    // draws on a detached back buffer and each finished frame is copied over in one step. A
    // custom adapter owns its own surface, so it is used as given.
    const buffered = !adapter;
    const canvasAdapter = adapter ?? new BrowserCanvasAdapter();
    adapterRef.current = canvasAdapter;

    const sc: LazyScene = new LazyScene(width, height, {
      adapter: canvasAdapter,
      debug,
      cache: cacheOn ? cacheRef.current : false,
      // Runs inside the render queue, so the back buffer still holds this very frame.
      onFrameDrawn: () => {
        if (sceneRef.current !== sc) return;
        try {
          onFrameRef.current?.(sc);
        } catch (err) {
          console.error("[Scene] onFrame error:", err);
        }
        if (buffered) present(visible, sc.lazyCanvas.canvas);
      },
    });
    sceneRef.current = sc;
    animEntriesRef.current = [];

    // Record every animation so `animated` loops can replay them from the start.
    const origPlay = sc.playAnimation.bind(sc);
    const origAdd = sc.addAnimation.bind(sc);
    origPlayRef.current = origPlay;
    origAddRef.current = origAdd;
    sc.playAnimation = (signal: any, genOrFactory: any) => {
      const factory = typeof genOrFactory === "function" ? genOrFactory : () => genOrFactory;
      animEntriesRef.current.push({ signal, factory });
      origPlay(signal, factory());
    };
    sc.addAnimation = (genOrFactory: any) => {
      const factory = typeof genOrFactory === "function" ? genOrFactory : () => genOrFactory;
      animEntriesRef.current.push({ signal: null, factory });
      origAdd(factory());
    };

    // The element on the page is the canvas callers know about; the back buffer is an internal detail.
    const shown = buffered ? (visible as unknown as ICanvas) : sc.lazyCanvas.canvas;
    setContextValue({ scene: sc, canvas: shown, adapter: canvasAdapter });
    setSceneGeneration((g) => g + 1);
    onReadyRef.current?.(sc, shown);

    return () => {
      sc.clearAnimations();
      sceneRef.current = null;
    };
  }, [width, height, adapter, debug, cacheOn]);

  // --- Build the layer tree and draw one frame ------------------------------
  // Depends on `children`, so updating a layer's props from React state
  // re-renders the canvas.
  // biome-ignore lint/correctness/useExhaustiveDependencies: sceneGeneration signals that sceneRef holds a new LazyScene, which the rule cannot see.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !autoRender) return;

    let isCancelled = false;

    (async () => {
      const layoutManager = scene.lazyCanvas.manager.layout;
      if (layoutManager?.ready) await layoutManager.ready;
      if (isCancelled) return;

      const tree = createElementTree(
        React.createElement(React.Fragment, null, children),
        adapterRef.current as ICanvasAdapter,
      );

      const roots: any[] = [];
      for (const layer of Array.isArray(tree) ? tree : [tree]) {
        if (layer && typeof layer === "object" && "id" in layer) roots.push(layer);
      }
      if (roots.length === 0) return;

      // Load the fonts this tree needs before the first frame. A canvas asking
      // for a family does not make the browser fetch it, and document.fonts.ready
      // only waits for fonts something else already requested — so without this
      // the first paint silently uses a fallback. Fonts must be loaded before
      // rendering because the flex layout measures text.
      const adapter_ = adapterRef.current as {
        fontsReady?: () => Promise<void>;
        loadFonts?: (specs: string[]) => Promise<void>;
      } | null;

      if (typeof adapter_?.loadFonts === "function") {
        await adapter_.loadFonts(collectFontSpecs(roots));
      }
      if (typeof adapter_?.fontsReady === "function") await adapter_.fontsReady();
      if (isCancelled) return;

      // `renderLatest` swaps the trees in between frames and, when several changes arrive while a
      // frame is being drawn, draws only the newest. A frame that has started is finished and shown
      // even though `isCancelled` is already set for it: a continuous drag cancels every run, and
      // dropping each frame would leave the preview frozen until the drag stops.
      try {
        await scene.renderLatest(0, roots);
      } catch (err) {
        if (sceneRef.current === scene) console.error("[Scene] renderFrame error:", err);
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, [children, autoRender, sceneGeneration]);

  // --- Animation loop -------------------------------------------------------
  // Kept separate from the tree build so that re-rendering children does not
  // restart a running animation.
  // biome-ignore lint/correctness/useExhaustiveDependencies: sceneGeneration signals that sceneRef holds a new LazyScene, which the rule cannot see.
  useEffect(() => {
    if (!autoRender || !animated) return;

    let isCancelled = false;
    let rafId: number | null = null;

    const maxLoops = typeof animated === "number" ? animated : Number.POSITIVE_INFINITY;
    let loopCount = 0;
    let lastSchedulerEmpty = true;
    let animStartTime = performance.now();

    const animate = () => {
      if (isCancelled) return;

      const sc = sceneRef.current;
      if (!sc) return;

      const hasThreads = sc.hasActiveAnimations();

      // All generators finished — replay them if we still have loops left.
      if (!hasThreads && !lastSchedulerEmpty && animEntriesRef.current.length > 0) {
        loopCount++;
        if (loopCount >= maxLoops) return;
        flushAnimations();
        animStartTime = performance.now();
      }
      lastSchedulerEmpty = !hasThreads;

      if (sc.lazyCanvas.manager.layers.size() === 0) {
        rafId = requestAnimationFrame(animate);
        return;
      }

      const elapsed = (performance.now() - animStartTime) / 1000;
      sc.renderFrame(elapsed)
        .then(() => {
          if (isCancelled) return;
          rafId = requestAnimationFrame(animate);
        })
        .catch(() => {
          if (!isCancelled) rafId = requestAnimationFrame(animate);
        });
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      isCancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [autoRender, animated, sceneGeneration, flushAnimations]);

  return (
    <SceneContext.Provider value={contextValue}>
      <canvas ref={canvasRef} width={width} height={height} className={className} style={style} />
    </SceneContext.Provider>
  );
});

// ---------------------------------------------------------------------------
// Pre-made wrappers for built-in layers
// ---------------------------------------------------------------------------

/**
 * Each component below has the name of the layer class it wraps, and the same name is also a type:
 * `useRef<Morph>(null)` is a ref to the layer, the way it is in `@nmmty/lazycanvas`. The props types
 * (`IMorphProps`, …) are re-exported too, so code moves between the two packages by changing only
 * the import.
 */
export type {
  IBaseLayerProps,
  IBezierProps,
  IGroupProps,
  IImageProps,
  ILineProps,
  IMorphProps,
  IPath2DProps,
  IPolygonProps,
  IQuadraticProps,
  ITextProps,
} from "@nmmty/lazycanvas";

export type Morph = lc.Morph;
export type Text = lc.Text;
export type Image = lc.Image;
export type Line = lc.Line;
export type Bezier = lc.Bezier;
export type Quadratic = lc.Quadratic;
export type Polygon = lc.Polygon;
export type Path2D = lc.Path2D;
export type Group = lc.Group;

/** `Morph` as a React component. */
export const Morph = createLayerComponent(lc.Morph, "Morph");
/** `Text` as a React component. */
export const Text = createLayerComponent(lc.Text, "Text");
/** `Image` as a React component. */
export const Image = createLayerComponent(lc.Image, "Image");
/** `Line` as a React component. */
export const Line = createLayerComponent(lc.Line, "Line");
/** `Bezier` as a React component. */
export const Bezier = createLayerComponent(lc.Bezier, "Bezier");
/** `Quadratic` as a React component. */
export const Quadratic = createLayerComponent(lc.Quadratic, "Quadratic");
/** `Polygon` as a React component. */
export const Polygon = createLayerComponent(lc.Polygon, "Polygon");
/** `Path2D` as a React component. */
export const Path2D = createLayerComponent(lc.Path2D, "Path2D");
/** `Group`, the flexbox container layer, as a React component. */
export const Group = createLayerComponent(lc.Group, "Group");
