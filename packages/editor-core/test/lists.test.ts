import { Gradient, Link } from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";
import {
  type CodeValue,
  type EditResult,
  SourceModel,
  applyEdits,
  helperCall,
  readUnit,
  runSource,
  toCodeValue,
  writeUnit,
} from "../src";

const scene = (
  body: string,
  imports = "",
) => `import { Scene, Group, Morph } from "@nmmty/adapter-react";
${imports}
export default function Card() {
  return (
    <Scene width={400} height={200}>
      <Group>
${body}
      </Group>
    </Scene>
  );
}
`;

const FX = `import { acrylic, glow, noise } from "@nmmty/lazycanvas/effects";`;

const morph = (source: string) => source.indexOf("<Morph");

/** Applies an edit and checks that the result still runs. */
function done(source: string, result: EditResult): string {
  if (result.ok === false) throw new Error(result.reason);
  const out = applyEdits(source, result.edits);
  const run = runSource(out);
  if (run.ok === false) throw new Error(`broken: ${JSON.stringify(run.diagnostics)}\n${out}`);
  return out;
}

function set(source: string, path: string[], value: CodeValue): string {
  return done(source, new SourceModel(source).setProp(morph(source), path, value));
}

const GRADIENT = `new Gradient({
            props: {
              type: "linear",
              points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
              stops: [
                { offset: 0, color: "#000000" },
                { offset: 1, color: "#ffffff" },
              ],
            },
          })`;
const gradientScene = scene(
  `        <Morph
          size={{ width: 100, height: 50 }}
          color={${GRADIENT}}
        />`,
  `import { Gradient } from "@nmmty/lazycanvas";`,
);

describe("values made with new", () => {
  it("reads a gradient as a value", () => {
    const state = new SourceModel(gradientScene).describe(morph(gradientScene), ["color"]);
    expect(state.kind).toBe("literal");
    const value = state.kind === "literal" ? state.value : null;
    expect(value).toBeInstanceOf(Gradient);
    expect((value as Gradient).stops[1].color).toBe("#ffffff");
  });

  it("edits one field inside it", () => {
    const out = set(gradientScene, ["color", "stops", "#1", "color"], "#ff0000");
    expect(out).toBe(gradientScene.replace(`color: "#ffffff"`, `color: "#ff0000"`));
    const angled = set(gradientScene, ["color", "angle"], 45);
    expect(angled).toContain(`stops: [
                { offset: 0, color: "#000000" },
                { offset: 1, color: "#ffffff" },
              ],
              angle: 45,`);
  });

  it("adds and removes items of a list inside it", () => {
    const model = new SourceModel(gradientScene);
    const items = model.items(morph(gradientScene), ["color", "stops"]);
    expect(items.kind === "items" && items.items.map((i) => i.path.join("."))).toEqual([
      "color.stops.#0",
      "color.stops.#1",
    ]);
    const added = done(
      gradientScene,
      model.insertItem(morph(gradientScene), ["color", "stops"], { offset: 0.5, color: "#888888" }),
    );
    expect(added).toContain(`{ offset: 1, color: "#ffffff" },
                { offset: 0.5, color: "#888888" },
              ],`);
    const removed = done(
      gradientScene,
      model.removeItem(morph(gradientScene), ["color", "stops"], 0),
    );
    expect(removed).toContain(`stops: [
                { offset: 1, color: "#ffffff" },
              ],`);
  });

  it("turns a colour into a gradient and adds the import", () => {
    const src = scene(`        <Morph size={{ width: 10, height: 10 }} color="#fff" />`);
    const gradient = new Gradient({
      props: {
        type: "linear",
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
        stops: [
          { offset: 0, color: "#000" },
          { offset: 1, color: "#fff" },
        ],
      } as never,
    });
    const out = set(src, ["color"], toCodeValue(gradient));
    expect(out).toContain(`color={new Gradient({ props: { type: "linear", points: [`);
    expect(out).toContain(`import { Gradient } from "@nmmty/lazycanvas";`);
  });
});

describe("effects", () => {
  it("edits the parameters and options of an effect function", () => {
    const src = scene(
      `        <Morph size={{ width: 10, height: 10 }} effects={[glow("#fff", 12)]} />`,
      FX,
    );
    const spread = set(src, ["effects", "#0", "spread"], 4);
    expect(spread).toContain(`effects={[glow("#fff", 12, { spread: 4 })]}`);
    const blur = set(spread, ["effects", "#0", "blur"], 20);
    expect(blur).toContain(`effects={[glow("#fff", 20, { spread: 4 })]}`);
    const removed = done(
      blur,
      new SourceModel(blur).removeProp(morph(blur), ["effects", "#0", "spread"]),
    );
    expect(removed).toContain(`effects={[glow("#fff", 20)]}`);
    expect(() => set(src, ["effects", "#0", "type"], "tint")).toThrow(/kind of effect/);
  });

  it("writes the arguments before the one it sets", () => {
    const src = scene("        <Morph size={{ width: 10, height: 10 }} effects={[noise()]} />", FX);
    expect(set(src, ["effects", "#0", "seed"], 3)).toContain("noise(0.05, { seed: 3 })");
  });

  it("reads a preset, edits its options and adds to it", () => {
    const src = scene(
      "        <Morph size={{ width: 10, height: 10 }} effects={acrylic({ blur: 20 })} />",
      FX,
    );
    const model = new SourceModel(src);
    const items = model.items(morph(src), ["effects"]);
    expect(items.kind).toBe("items");
    if (items.kind !== "items") return;
    expect(items.single).toBe(true);
    expect(items.items[0].helper).toBe("acrylic");
    expect(
      Array.isArray(items.items[0].state.kind === "literal" && items.items[0].state.value),
    ).toBe(true);
    expect(set(src, ["effects", "blur"], 10)).toContain("effects={acrylic({ blur: 10 })}");
    const added = done(
      src,
      model.insertItem(morph(src), ["effects"], helperCall("glow", { color: "#ffffff", blur: 12 })),
    );
    expect(added).toContain(`effects={[...acrylic({ blur: 20 }), glow("#ffffff", 12)]}`);
    // The list reads as the effects it makes.
    const after = new SourceModel(added).describe(morph(added), ["effects"]);
    expect(after.kind === "literal" && (after.value as unknown[]).length).toBe(4);
    const second = new SourceModel(added).items(morph(added), ["effects"]);
    expect(second.kind === "items" && second.items.map((i) => [i.helper, i.spread])).toEqual([
      ["acrylic", true],
      ["glow", false],
    ]);
    expect(set(added, ["effects", "#0", "noise"], 0)).toContain(
      "...acrylic({ blur: 20, noise: 0 })",
    );
  });

  it("adds the first effect with its import, and removing the last takes the prop", () => {
    const src = scene("        <Morph size={{ width: 10, height: 10 }} />");
    const model = new SourceModel(src);
    const added = done(
      src,
      model.insertItem(morph(src), ["effects"], helperCall("glow", { color: "#ffffff", blur: 12 })),
    );
    expect(added).toContain(
      `<Morph size={{ width: 10, height: 10 }} effects={[glow("#ffffff", 12)]} />`,
    );
    expect(added).toContain(`import { glow } from "@nmmty/lazycanvas/effects";`);
    const removed = done(added, new SourceModel(added).removeItem(morph(added), ["effects"], 0));
    expect(removed).toContain("<Morph size={{ width: 10, height: 10 }} />");
  });

  it("does not take a function of the same name for an effect", () => {
    const src = scene(
      `        <Morph size={{ width: 10, height: 10 }} effects={[glow("#fff", 12)]} />`,
      `const glow = (color: string, blur: number) => ({ type: "glow", color, blur });`,
    );
    const items = new SourceModel(src).items(morph(src), ["effects"]);
    expect(items.kind === "items" && items.items[0].helper).toBe(null);
    expect(items.kind === "items" && items.items[0].state.kind).toBe("expression");
  });
});

describe("units", () => {
  it("reads and writes every unit", () => {
    for (const value of [12, "12px", "12.5%", "vw", "vmin", "auto", "link-w-avatar-10"]) {
      expect(writeUnit(readUnit(value)!)).toBe(value);
    }
    expect(readUnit("link-h-a_1-4.5")).toEqual({
      unit: "link",
      amount: 4.5,
      link: { source: "a_1", type: "height", form: "string" },
    });
    const link = new Link({ props: { source: "card", type: "x", additionalSpacing: -8 } } as never);
    const read = readUnit(link)!;
    expect(read).toMatchObject({ unit: "link", amount: -8, link: { source: "card", type: "x" } });
    expect(String((writeUnit(read) as { code: string }).code)).toBe(
      `new Link({ props: { source: "card", type: "x", additionalSpacing: -8 } })`,
    );
    expect(readUnit("12em")).toBe(null);
  });
});

describe("builder chains", () => {
  const src = scene(
    "        <Morph size={{ width: 10, height: 10 }} color={linear} />",
    `import { Gradient } from "@nmmty/lazycanvas";
const linear = new Gradient()
  .setType("linear")
  .setPoints({ x: 0, y: 0 }, { x: 10, y: 10 })
  .setStops({ color: "#f43f5e", offset: 0 }, { color: "#6366f1", offset: 1 });`,
  );

  it("reads a chain of setters as the value it makes", () => {
    const state = new SourceModel(src).describe(morph(src), ["color"]);
    expect(state.kind).toBe("literal");
    const value = state.kind === "literal" ? (state.value as Gradient) : null;
    expect(value).toBeInstanceOf(Gradient);
    expect(value?.stops.map((s) => s.color)).toEqual(["#f43f5e", "#6366f1"]);
    expect(value?.points).toHaveLength(2);
  });

  it("locks its fields, and replaces it whole when it is set", () => {
    const model = new SourceModel(src);
    expect(model.describe(morph(src), ["color", "stops", "#0", "color"]).kind).toBe("expression");
    const out = set(src, ["color"], "#ffffff");
    expect(out).toContain(`const linear = "#ffffff";`);
  });

  it("does not run methods it does not know", () => {
    const odd = src.replace(`.setType("linear")`, `.setType("linear").toJSON()`);
    expect(new SourceModel(odd).describe(morph(odd), ["color"]).kind).toBe("expression");
  });
});
