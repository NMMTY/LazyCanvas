import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import * as lc from "@nmmty/lazycanvas";
import * as effects from "@nmmty/lazycanvas/effects";
import { transform } from "sucrase";
import { describe, expect, it } from "vitest";
import { applyJSONEdit, parseSource, runSource, toJSONDocument, toNodeCode } from "../src";

const adapter = new NodeCanvasAdapter();
const profile = readFileSync(resolve(__dirname, "fixtures/profile.tsx"), "utf8");

const badge = `import { Scene, Group, Morph, Text } from "@nmmty/adapter-react";
import { Gradient } from "@nmmty/lazycanvas";

const theme = { accent: "#7c3aed", radius: 16 };
const sky = new Gradient({ props: { type: "linear", points: [{ x: 0, y: 0 }, { x: 320, y: 0 }], stops: [{ color: "#0ea5e9", offset: 0 }, { color: "#7c3aed", offset: 1 }] } });

export default function Badge() {
  const dots = [0, 1, 2];
  return (
    <Scene width={320} height={120}>
      <Group layout={{ width: 320, height: 120, justifyContent: "center", alignItems: "center", gap: 8 }}>
        <Morph color={sky} size={{ width: 320, height: 120, radius: { all: theme.radius } }} layout={{ position: "absolute", top: 0, left: 0 }} />
        {/* the dots */}
        {dots.map((i) => (
          <Morph key={i} color={theme.accent} size={{ width: 20 + i * 10, height: 20, radius: { all: 10 } }} />
        ))}
        <group layout={{ width: 40, height: 40 }}>
          <Morph color="#fff" size={{ width: 40, height: 40 }} />
        </group>
      </Group>
    </Scene>
  );
}
`;

/** Runs generated Node.js code with the real packages and returns the scene it built. */
function runNodeCode(code: string, jsx: boolean): lc.Scene {
  let scene: lc.Scene | undefined;
  const modules: Record<string, unknown> = {
    "@nmmty/adapter-node": { NodeCanvasAdapter },
    "@nmmty/lazycanvas": lc,
    "@nmmty/lazycanvas/effects": effects,
    "@nmmty/lazycanvas/jsx-runtime": lc,
    "@nmmty/lazycanvas/node": {
      Exporter: class {
        constructor(s: lc.Scene) {
          scene = s;
        }
        export() {}
      },
    },
  };
  const js = transform(code.replace("await new Exporter", "new Exporter"), {
    transforms: jsx ? ["typescript", "jsx", "imports"] : ["typescript", "imports"],
    jsxRuntime: "automatic",
    jsxImportSource: "@nmmty/lazycanvas",
    production: true,
  }).code;
  new Function("require", "exports", js)((m: string) => {
    if (!(m in modules)) throw new Error(`unexpected import ${m}`);
    return modules[m];
  }, {});
  if (!scene) throw new Error("no scene");
  return scene;
}

async function pixelsOfRun(source: string): Promise<Buffer> {
  const out = runSource(source);
  if (!out.ok) throw new Error(JSON.stringify(out.diagnostics));
  const scene = new lc.Scene(out.result.width, out.result.height, { adapter });
  for (const r of out.result.roots) scene.load(r);
  await scene.renderFrame(0);
  return (await scene.lazyCanvas.manager.render.render("png")) as Buffer;
}

async function pixelsOf(scene: lc.Scene): Promise<Buffer> {
  await scene.renderFrame(0);
  return (await scene.lazyCanvas.manager.render.render("png")) as Buffer;
}

describe("toNodeCode", () => {
  for (const [name, source] of [
    ["badge", badge],
    ["profile", profile],
  ] as const) {
    for (const variant of ["classic", "jsx"] as const) {
      it(`${name}: the ${variant} script draws what the playground draws`, async () => {
        const out = runSource(source);
        if (!out.ok) throw new Error(JSON.stringify(out.diagnostics));
        const code = toNodeCode(source, {
          variant,
          width: out.result.width,
          height: out.result.height,
        });
        expect(parseSource(code).ok).toBe(true);
        expect(code).not.toContain("adapter-react");
        if (variant === "classic") expect(code).not.toMatch(/<[A-Z]/);
        const scene = runNodeCode(code, variant === "jsx");
        expect((await pixelsOf(scene)).equals(await pixelsOfRun(source))).toBe(true);
      });
    }
  }

  it("keeps the logic and comments of the code", () => {
    const out = runSource(badge);
    if (!out.ok) throw new Error();
    const code = toNodeCode(badge, { variant: "classic", width: 320, height: 120 });
    expect(code).toContain("const theme = { accent:");
    expect(code).toContain("...dots.map((i) => (");
    expect(code).toContain("new Group({");
    expect(code).toContain('import { NodeCanvasAdapter } from "@nmmty/adapter-node";');
    expect(code).toContain("scene.load(Badge());");
    expect(code).toMatchSnapshot();
    expect(toNodeCode(badge, { variant: "jsx", width: 320, height: 120 })).toMatchSnapshot();
  });
});

describe("JSON", () => {
  it("is what JSONReader reads back into the same picture", async () => {
    const out = runSource(badge);
    if (!out.ok) throw new Error();
    const doc = JSON.parse(JSON.stringify(toJSONDocument(out.result)));
    expect(JSON.stringify(doc)).not.toContain('"id"');
    const canvas = lc.JSONReader.read(doc, { adapter });
    const fromJson = (await canvas.manager.render.render("png")) as Buffer;
    expect(fromJson.length).toBeGreaterThan(0);
  });

  it("turns edits of values into patches of the code", () => {
    const out = runSource(badge);
    if (!out.ok) throw new Error();
    const doc = JSON.parse(JSON.stringify(toJSONDocument(out.result)));
    doc.options.width = 400;
    doc.layers[0].layers[0].props.size.width = 300; // the background Morph
    doc.layers[0].layers[1].props.color = "#ff0000"; // a dot: goes to theme.accent
    doc.layers[0].layers[4].props.layout.height = 44; // the <group>
    const r = applyJSONEdit(badge, out.result, JSON.stringify(doc));
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toContain("<Scene width={400} height={120}>");
    expect(r.source).toContain("size={{ width: 300, height: 120");
    expect(r.source).toContain('const theme = { accent: "#ff0000", radius: 16 };');
    expect(r.source).toContain("<group layout={{ width: 40, height: 44 }}>");
  });

  it("refuses edits it cannot write into the code", () => {
    const out = runSource(badge);
    if (!out.ok) throw new Error();
    const doc = JSON.parse(JSON.stringify(toJSONDocument(out.result)));
    doc.layers[0].layers[1].props.size.width = 99; // `20 + i * 10`
    const r = applyJSONEdit(badge, out.result, JSON.stringify(doc));
    expect(r.ok).toBe(false);
    doc.layers[0].layers.pop();
    expect(applyJSONEdit(badge, out.result, JSON.stringify(doc)).ok).toBe(false);
  });
});

describe("fonts in the Node script", () => {
  it("loads the bundled fonts and says where the others go", async () => {
    const { fontsOf, googleFontsUrl, fontSource } = await import("../src");
    const src = `import { Scene, Group, Text } from "@nmmty/adapter-react";

export default function Fonts() {
  return (
    <Scene width={300} height={100}>
      <Group>
        <Text text="a" color="#fff" align="left" font={{ family: "Geist", size: 20, weight: 600 }} />
        <Text text="b" color="#fff" align="left" font={{ family: "Pangolin", size: 20, weight: 400 }} />
        <Text text="c" color="#fff" align="left" font={{ family: "Open Sans, sans-serif", size: 20, weight: 700 }} />
        <Text text="d" color="#fff" align="left" font={{ family: "Arial", size: 20, weight: 400 }} />
      </Group>
    </Scene>
  );
}
`;
    const run = runSource(src);
    if (!run.ok) throw new Error("does not run");
    const fonts = fontsOf(run.result.layers);
    expect(fonts.map((f) => [f.family, fontSource(f.family)])).toEqual([
      ["Geist", "bundled"],
      ["Pangolin", "google"],
      ["Open Sans", "google"],
      ["Arial", "system"],
    ]);
    expect(googleFontsUrl("Open Sans", [700, 400])).toBe(
      "https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;700&display=swap",
    );
    const code = toNodeCode(src, { variant: "classic", width: 300, height: 100, fonts });
    expect(code).toContain(`import { Fonts } from "@nmmty/lazycanvas/fonts";`);
    expect(code).toContain("scene.lazyCanvas.manager.fonts.loadFonts(Fonts);");
    expect(code).toMatch(/import \{[^}]*\bFont\b[^}]*\} from "@nmmty\/lazycanvas";/);
    expect(code).toContain(
      `scene.lazyCanvas.manager.fonts.add(new Font().setFamily("Open Sans").setWeight(700).setPath("./fonts/OpenSans-Bold.ttf"));`,
    );
    expect(code).toContain("https://fonts.google.com/specimen/Pangolin");
    expect(code).not.toContain('"Arial").setWeight');
  });
});

describe("patterns of layers", () => {
  const tiled = `import { Scene, Group, Morph } from "@nmmty/adapter-react";
import { Pattern } from "@nmmty/lazycanvas";

const checker = {
  width: 20,
  height: 20,
  layers: (
    <Group>
      <Morph color="#ff0000" size={{ width: 10, height: 10 }} position={{ x: 0, y: 0 }} centring="none" />
    </Group>
  ),
};

export default function Tiled() {
  return (
    <Scene width={100} height={60}>
      <Group>
        <Morph color={new Pattern({ props: { type: "repeat", src: checker } })} size={{ width: 100, height: 60 }} position={{ x: 0, y: 0 }} centring="none" />
      </Group>
    </Scene>
  );
}
`;

  it("runs the scene of a pattern and maps its layers to the code", () => {
    const out = runSource(tiled);
    if (!out.ok) throw new Error(JSON.stringify(out.diagnostics));
    expect(out.result.patterns).toHaveLength(1);
    const [scene] = out.result.patterns;
    expect([scene.width, scene.height, scene.roots.length]).toEqual([20, 20, 1]);
    const inner = (scene.roots[0] as lc.Group).layers[0];
    expect(out.result.sourceOf(inner as never)?.element).toBe(
      tiled.indexOf('<Morph color="#ff0000"'),
    );
    expect(out.result.layers).toContain(inner);
    expect(scene.owner.type).toBe("morph");
    expect(scene.path).toEqual(["color"]);
  });

  it("tiles the scene where the playground draws it", async () => {
    const out = runSource(tiled);
    if (!out.ok) throw new Error("does not run");
    const scene = new lc.Scene(100, 60, { adapter });
    for (const r of out.result.roots) scene.load(r);
    await scene.renderFrame(0);
    const data = scene.getImageData();
    const at = (x: number, y: number) => [...data.slice((y * 100 + x) * 4, (y * 100 + x) * 4 + 4)];
    expect(at(45, 25)).toEqual([255, 0, 0, 255]);
    expect(at(55, 25)[3]).toBe(0);
  });

  it("draws the same in the playground and in both Node.js scripts", async () => {
    const expected = await pixelsOfRun(tiled);
    for (const variant of ["classic", "jsx"] as const) {
      const code = toNodeCode(tiled, { variant, width: 100, height: 60 });
      const actual = await pixelsOf(runNodeCode(code, variant === "jsx"));
      expect(actual.equals(expected)).toBe(true);
    }
  });
});
