import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import {
  Gradient,
  Group,
  Image,
  JSONReader,
  Morph,
  Path2D,
  Polygon,
  Scene,
  Signal,
  Text,
  registerEffect,
} from "@nmmty/lazycanvas";
import {
  acrylic,
  backdropBlur,
  frostedGlass,
  glow,
  innerShadow,
  noise,
  tint,
} from "@nmmty/lazycanvas/effects";
import { describe, expect, it } from "vitest";
import { drawBlurred } from "../src/effects/surfaces";

const adapter = new NodeCanvasAdapter();
const WIDTH = 100;
const HEIGHT = 80;

/** Root layers are stretched over the canvas by the layout; inside a group they stay where they are put. */
const placed = (layers: unknown[]) => [new Group().add(...(layers as never[]))] as never;

type Pixels = (x: number, y: number) => [number, number, number, number];

async function draw(layers: unknown[], options: Record<string, unknown> = {}): Promise<Pixels> {
  const scene = new Scene(WIDTH, HEIGHT, { adapter, ...options });
  await scene.renderLatest(0, placed(layers));
  return pixels(scene);
}

function pixels(scene: Scene): Pixels {
  const data = Array.from(scene.getImageData());
  return (x, y) => {
    const i = (y * WIDTH + x) * 4;
    return data.slice(i, i + 4) as [number, number, number, number];
  };
}

const RED = [255, 0, 0, 255];
const GREEN = [0, 255, 0, 255];
const BLUE = [0, 0, 255, 255];
const NONE = [0, 0, 0, 0];

/** A 40×40 square with its top-left corner at (30, 20): it spans x 30–70 and y 20–60. */
const square = (props: Record<string, unknown> = {}) =>
  new Morph({
    position: { x: 30, y: 20 },
    size: { width: 40, height: 40 },
    centring: "none",
    color: "#ff0000",
    ...props,
  } as never);

/** Black on the left half, white on the right. */
const halves = () => [
  new Morph({ color: "#000000", size: { width: 50, height: 80 }, centring: "none" }),
  new Morph({
    color: "#ffffff",
    size: { width: 50, height: 80 },
    position: { x: 50, y: 0 },
    centring: "none",
  }),
];

describe("stroke", () => {
  it("without a colour still replaces the fill", async () => {
    const at = await draw([square({ stroke: { width: 4 } })]);
    expect(at(30, 40)).toEqual(RED);
    expect(at(50, 40)).toEqual(NONE);
  });

  it("with a colour is drawn around the fill", async () => {
    const at = await draw([square({ stroke: { width: 4, color: "#00ff00" } })]);
    expect(at(50, 40)).toEqual(RED);
    expect(at(30, 40)).toEqual(GREEN);
    expect(at(28, 40)).toEqual(GREEN);
    expect(at(25, 40)).toEqual(NONE);
  });

  it.each([
    ["inside", 31, 25],
    ["outside", 27, 31],
  ])("lies %s the edge", async (align, painted, other) => {
    const at = await draw([square({ stroke: { width: 4, color: "#00ff00", align } })]);
    expect(at(painted, 40)).toEqual(GREEN);
    expect(at(other, 40)).toEqual(align === "inside" ? NONE : RED);
    expect(at(50, 40)).toEqual(RED);
  });

  it("moves away from the edge by the offset, leaving a gap", async () => {
    const at = await draw([
      square({ stroke: { width: 4, color: "#00ff00", align: "outside", offset: 6 } }),
    ]);
    expect(at(22, 40)).toEqual(GREEN);
    expect(at(27, 40)).toEqual(NONE);
    expect(at(31, 40)).toEqual(RED);
  });

  it("moves inwards with a negative offset", async () => {
    const at = await draw([
      square({ stroke: { width: 4, color: "#00ff00", align: "inside", offset: -6 } }),
    ]);
    expect(at(38, 40)).toEqual(GREEN);
    expect(at(33, 40)).toEqual(RED);
    expect(at(50, 40)).toEqual(RED);
  });

  it("can be several, in order", async () => {
    const at = await draw([
      square({
        stroke: [
          { width: 4, color: "#00ff00", align: "outside" },
          { width: 4, color: "#0000ff", align: "outside", offset: 4 },
        ],
      }),
    ]);
    expect(at(28, 40)).toEqual(GREEN);
    expect(at(24, 40)).toEqual(BLUE);
    expect(at(50, 40)).toEqual(RED);
  });

  it("takes a gradient and a translucent colour without doubling its alpha", async () => {
    const gradient = new Gradient()
      .setType("linear")
      .addPoints({ x: 0, y: 0 }, { x: 100, y: 0 })
      .addStops({ offset: 0, color: "#000000" }, { offset: 1, color: "#ffffff" });
    const at = await draw([square({ stroke: { width: 4, color: gradient, align: "outside" } })]);
    expect(at(28, 40)[0]).toBeLessThan(at(72, 40)[0]);

    const faint = await draw([
      square({ stroke: { width: 4, color: "rgba(0, 255, 0, 0.5)", align: "outside" } }),
    ]);
    expect(faint(28, 40)[3]).toBeGreaterThan(120);
    expect(faint(28, 40)[3]).toBeLessThan(135);
  });

  it("works with polygons, paths and images", async () => {
    const stroke = { width: 4, color: "#00ff00", align: "outside" as const };
    const polygon = await draw([
      new Polygon({
        position: { x: 30, y: 20 },
        size: { width: 40, height: 40, count: 4, radius: 0 },
        centring: "none",
        color: "#ff0000",
        stroke,
      }),
    ]);
    expect(polygon(50, 40)).toEqual(RED);
    expect(polygon(50, 17)).toEqual(GREEN);

    const path = await draw([
      new Path2D({ path2D: "M30 20H70V60H30Z", color: "#ff0000", stroke } as never),
    ]);
    expect(path(50, 40)).toEqual(RED);
    expect(path(28, 40)).toEqual(GREEN);

    const source = adapter.createCanvas(4, 4);
    const ctx = source.getContext("2d");
    ctx.fillStyle = "#0000ff";
    ctx.fillRect(0, 0, 4, 4);
    const image = await draw([
      new Image({
        src: (source as unknown as { toBuffer(m: string): Buffer }).toBuffer("image/png"),
        position: { x: 30, y: 20 },
        size: { width: 40, height: 40 },
        centring: "none",
        stroke: { width: 4, color: "#00ff00" },
      }),
    ]);
    expect(image(50, 40)).toEqual(BLUE);
    expect(image(30, 40)).toEqual(GREEN);
  });

  it("goes around glyphs as well as fills them", async () => {
    const text = (stroke?: object) =>
      new Text({
        text: "I",
        color: "#ff0000",
        font: { family: "sans-serif", size: 60, weight: 700 },
        position: { x: 40, y: 10 },
        baseline: "top",
        stroke,
      } as never);
    const count = (at: Pixels, colour: number[]) => {
      let n = 0;
      for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) if (at(x, y).join() === colour.join()) n++;
      }
      return n;
    };
    const plain = await draw([text()]);
    const outlined = await draw([text({ width: 3, color: "#00ff00", align: "outside" })]);
    expect(count(outlined, GREEN)).toBeGreaterThan(50);
    // An outline outside the glyph takes nothing away from it.
    expect(count(outlined, RED)).toBeGreaterThan(count(plain, RED) * 0.9);
  });

  it("is placed where the layer is under a transform and inside a group", async () => {
    const stroke = { width: 4, color: "#00ff00", align: "outside" as const };
    const at = await draw([
      new Group().add(square({ stroke, transform: { translate: { x: 10, y: 0 } } })),
    ]);
    expect(at(38, 40)).toEqual(GREEN);
    expect(at(78, 40)).toEqual(RED);
    expect(at(33, 40)).toEqual(NONE);
  });

  it("casts one shadow for fill and outline together", async () => {
    const at = await draw([
      square({
        stroke: { width: 4, color: "#00ff00", align: "outside" },
        shadow: { color: "#0000ff", blur: 0, offsetX: 12, offsetY: 0 },
      }),
    ]);
    expect(at(80, 40)).toEqual(BLUE);
    expect(at(72, 40)).toEqual(GREEN);
    expect(at(50, 40)).toEqual(RED);
  });
});

describe("a gap between the shape and its outline", () => {
  const outlined = (stroke: object) =>
    draw([square({ stroke: { width: 4, color: "#00ff00", ...stroke } })]);

  it("leaves clear space outside", async () => {
    // `center`, the default, cannot keep a distance from the edge, so it counts as outside.
    for (const align of [undefined, "center", "outside"]) {
      const at = await outlined({ gap: 6, align });
      expect(at(18, 40)).toEqual(NONE);
      expect(at(22, 40)).toEqual(GREEN);
      expect(at(27, 40)).toEqual(NONE);
      expect(at(31, 40)).toEqual(RED);
    }
  });

  it("goes inwards with align inside", async () => {
    const at = await outlined({ gap: 6, align: "inside" });
    expect(at(28, 40)).toEqual(NONE);
    expect(at(33, 40)).toEqual(RED);
    expect(at(38, 40)).toEqual(GREEN);
    expect(at(42, 40)).toEqual(RED);
  });

  it("of zero puts the outline against the edge", async () => {
    const at = await outlined({ gap: 0 });
    expect(at(27, 40)).toEqual(GREEN);
    expect(at(31, 40)).toEqual(RED);
  });

  it("can be a signal", async () => {
    const at = await outlined({ gap: new Signal(6) });
    expect(at(22, 40)).toEqual(GREEN);
    expect(at(27, 40)).toEqual(NONE);
  });

  it("grows with the canvas", () => {
    const scene = new Scene(WIDTH, HEIGHT, { adapter });
    scene.lazyCanvas.manager.layers.add(square({ stroke: { width: 4, gap: 6 } }));
    scene.lazyCanvas.resize(2);
    const [layer] = scene.lazyCanvas.manager.layers.toArray();
    expect((layer.props as { stroke: unknown }).stroke).toMatchObject({ width: 8, gap: 12 });
  });
});

describe("effects", () => {
  it("blurs what is under the layer, only inside its shape", async () => {
    const at = await draw([...halves(), square({ effects: [backdropBlur(6)], color: undefined })]);
    expect(at(48, 40)[0]).toBeGreaterThan(30);
    expect(at(48, 40)[0]).toBeLessThan(225);
    expect(at(48, 10)).toEqual([0, 0, 0, 255]);
    expect(at(52, 10)).toEqual([255, 255, 255, 255]);
  });

  it("does not darken a backdrop at the edge of the canvas", async () => {
    const white = new Morph({
      color: "#ffffff",
      size: { width: WIDTH, height: HEIGHT },
      centring: "none",
    });
    const panel = new Morph({
      size: { width: WIDTH, height: HEIGHT },
      centring: "none",
      effects: [backdropBlur(10)],
    });
    const at = await draw([white, panel]);
    expect(at(0, 0)).toEqual([255, 255, 255, 255]);
    expect(at(99, 40)).toEqual([255, 255, 255, 255]);
  });

  it("tints the shape", async () => {
    const at = await draw([square({ effects: [tint("#0000ff")] })]);
    expect(at(50, 40)).toEqual(BLUE);
    expect(at(25, 40)).toEqual(NONE);
  });

  it("glows outside and does not light a translucent layer from below", async () => {
    const at = await draw([
      square({ color: "rgba(255, 0, 0, 0.2)", effects: [glow("#00ff00", 12)] }),
    ]);
    expect(at(26, 40)[1]).toBeGreaterThan(0);
    expect(at(26, 40)[3]).toBeGreaterThan(20);
    expect(at(50, 40)[1]).toBe(0);
    expect(at(50, 40)[3]).toBeLessThan(60);
  });

  it("casts a shadow inwards from the edge", async () => {
    const at = await draw([square({ effects: [innerShadow("#000000", 10)] })]);
    expect(at(31, 40)[0]).toBeLessThan(220);
    expect(at(50, 40)).toEqual(RED);
    expect(at(27, 40)).toEqual(NONE);
  });

  it("adds grain that is the same in every frame", async () => {
    const grain = () => square({ effects: [noise(0.5)] });
    const first = await draw([grain()]);
    const second = await draw([grain()]);
    const row = (at: Pixels) => Array.from({ length: 30 }, (_, i) => at(35 + i, 40)[1]);
    expect(row(second)).toEqual(row(first));
    expect(new Set(row(first)).size).toBeGreaterThan(5);
  });

  it("fades as a whole with the opacity of the layer", async () => {
    const at = await draw([square({ opacity: 0.5, effects: [tint("#0000ff")] })]);
    expect(at(50, 40)[3]).toBeGreaterThan(120);
    expect(at(50, 40)[3]).toBeLessThan(135);
  });

  it("draws the presets", async () => {
    for (const preset of [acrylic(), frostedGlass()]) {
      const at = await draw([...halves(), square({ effects: preset, color: undefined })]);
      expect(at(40, 40)[0]).toBeGreaterThan(20);
      expect(at(40, 10)).toEqual([0, 0, 0, 255]);
    }
  });

  it("follows a signal", async () => {
    const radius = new Signal(0);
    const effect = backdropBlur(radius);
    const layer = square({ color: undefined, effects: [effect] });
    const scene = new Scene(WIDTH, HEIGHT, { adapter });
    await scene.renderLatest(0, placed([...halves(), layer]));
    expect(pixels(scene)(48, 40)[0]).toBe(0);
    radius.set(8);
    await scene.renderFrame(1);
    expect(pixels(scene)(48, 40)[0]).toBeGreaterThan(30);
    // The effect handed in is not changed: another layer may use it.
    expect(effect.radius).toBe(radius);
  });

  it("is not kept by the layer cache or the baker", async () => {
    const layers = () => [
      ...halves(),
      new Group().add(square({ color: undefined, effects: [backdropBlur(6)] })),
    ];
    for (const options of [{ cache: true }, { bake: { always: true } }]) {
      const scene = new Scene(WIDTH, HEIGHT, { adapter, ...options });
      for (let i = 0; i < 4; i++) await scene.renderLatest(0, placed(layers()));
      // What is under the glass changes; the glass has to show the change.
      const swapped = layers();
      (swapped[1] as Morph).setColor("#000000");
      await scene.renderLatest(0, placed(swapped));
      expect(pixels(scene)(48, 40)[0]).toBe(0);
    }
  });

  it("is not painted over by the recolouring of the layer cache", async () => {
    const blurred = () =>
      square({ filter: "blur(2px)", stroke: { width: 4, color: "#00ff00", align: "outside" } });
    const at = await draw([blurred()], { cache: true });
    expect(at(28, 40)[1]).toBeGreaterThan(at(28, 40)[0]);
  });

  it("blurs without ctx.filter, as in Safari", () => {
    const createSurface = (width = 64, height = 16) => {
      const surface = adapter.createCanvas(width, height);
      return { surface, ctx: surface.getContext("2d") };
    };
    const source = createSurface();
    source.ctx.fillStyle = "#000000";
    source.ctx.fillRect(0, 0, 32, 16);
    source.ctx.fillStyle = "#ffffff";
    source.ctx.fillRect(32, 0, 32, 16);
    const target = createSurface();
    const env = { width: 64, height: 16, createSurface, supportsFilter: false };
    drawBlurred(env, target.ctx, source.surface, 8);
    const row = (x: number) => target.ctx.getImageData(x, 8, 1, 1).data[0];
    expect(row(30)).toBeGreaterThan(40);
    expect(row(30)).toBeLessThan(row(34));
    expect(row(34)).toBeLessThan(215);
    expect(row(2)).toBeLessThan(10);
    expect(row(61)).toBeGreaterThan(245);
  });

  it("draws text of several lines and columns, and layers off the canvas", async () => {
    const effects = [glow("#00ff00", 6), tint("#0000ff")];
    const stroke = { width: 2, color: "#ffffff", align: "outside" as const };
    const base = {
      text: "one two three",
      color: "#ff0000",
      font: { family: "sans-serif", size: 16, weight: 400 },
      size: { width: 80, height: 70 },
      effects,
      stroke,
    };
    for (const extra of [
      { multiline: { enabled: true } },
      { direction: "ttb" },
      { transform: { rotate: 30, origin: "center" } },
      { position: { x: 500, y: 500 } },
    ]) {
      const at = await draw([new Text({ ...base, ...extra } as never)]);
      let painted = 0;
      for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) if (at(x, y)[3] > 0) painted++;
      }
      if ("position" in extra) expect(painted).toBe(0);
      else expect(painted).toBeGreaterThan(50);
    }
  });

  it("can be one of your own", async () => {
    registerEffect("test-wash", {
      stage: "over",
      render: (env) => {
        env.ctx.fillStyle = env.options.ink as string;
        env.ctx.fillRect(0, 0, env.width, env.height);
      },
    });
    const at = await draw([square({ effects: [{ type: "test-wash", ink: "#0000ff" }] })]);
    expect(at(50, 40)).toEqual(BLUE);
  });

  it("says which effect it does not know", async () => {
    await expect(draw([square({ effects: [{ type: "sparkle" }] })])).rejects.toThrow(/sparkle/);
  });

  it("survives JSON", async () => {
    const gradient = new Gradient()
      .setType("linear")
      .addPoints({ x: 0, y: 0 }, { x: 100, y: 0 })
      .addStops({ offset: 0, color: "#0000ff" }, { offset: 1, color: "#0000ff" });
    const layer = square({
      stroke: { width: 4, color: gradient, align: "outside" },
      effects: [tint(gradient)],
    });
    const json = JSON.parse(JSON.stringify(layer.toJSON()));
    const read = JSONReader.read(
      { options: { width: WIDTH, height: HEIGHT, exportType: "png" }, layers: [json] } as never,
      { adapter },
    );
    const at = await draw(read.manager.layers.toArray());
    expect(at(50, 40)).toEqual(BLUE);
    expect(at(28, 40)).toEqual(BLUE);
  });
});

describe("a shape with no colour", () => {
  const shapes = {
    morph: (props: object) => new Morph(props as never),
    polygon: (props: object) => new Polygon(props as never),
    path: (props: object) =>
      new Path2D({
        path2D: "M30 20H70V60H30Z",
        loadFromSVG: false,
        ...props,
      } as never),
  };
  const box = {
    position: { x: 30, y: 20 },
    size: { width: 40, height: 40, count: 4, radius: 0 },
    centring: "none",
  };
  const inked = async (layer: unknown) => {
    const at = await draw([layer]);
    let count = 0;
    for (let x = 0; x < WIDTH; x++) for (let y = 0; y < HEIGHT; y++) if (at(x, y)[3]) count++;
    return { at, count };
  };
  const make = (kind: keyof typeof shapes, props: object = {}) =>
    shapes[kind](
      kind === "path" ? props : { ...box, size: { ...box.size, radius: undefined }, ...props },
    );

  for (const kind of Object.keys(shapes) as (keyof typeof shapes)[]) {
    it(`is not filled (${kind})`, async () => {
      expect(make(kind).props.color).toBeUndefined();
      expect((await inked(make(kind))).count).toBe(0);
      expect((await inked(make(kind, { shadow: { color: "#000000", blur: 4 } }))).count).toBe(0);
    });

    it(`keeps a black outline that has no colour of its own (${kind})`, async () => {
      for (const stroke of [{ width: 4 }, { width: 4, align: "outside" }]) {
        const { at, count } = await inked(make(kind, { stroke }));
        expect(count).toBeGreaterThan(0);
        expect(at(50, 40)[3]).toBe(0);
      }
    });

    it(`draws only the outline when that has a colour (${kind})`, async () => {
      const { at, count } = await inked(make(kind, { stroke: { width: 4, color: "#00ff00" } }));
      expect(count).toBeGreaterThan(0);
      expect(at(50, 40)[3]).toBe(0);
    });

    it(`stays without one through JSON (${kind})`, () => {
      const json = JSON.parse(JSON.stringify(make(kind).toJSON()));
      const read = JSONReader.read(
        { options: { width: WIDTH, height: HEIGHT, exportType: "png" }, layers: [json] } as never,
        { adapter },
      );
      expect((read.manager.layers.toArray()[0].props as { color?: string }).color).toBeUndefined();
    });
  }

  it("still glows around its shape", async () => {
    const at = await draw([square({ color: undefined, effects: [glow("#00ff00", 12)] })]);
    expect(at(26, 40)[3]).toBeGreaterThan(20);
    expect(at(50, 40)[3]).toBe(0);
  });
});
