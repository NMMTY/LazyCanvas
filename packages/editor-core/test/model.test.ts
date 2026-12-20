import { describe, expect, it } from "vitest";
import { REMOVE, RawCode, SourceModel, applyChanges, applyEdits, runSource } from "../src";

const scene = (
  body: string,
  head = "",
) => `import { Scene, Morph, Text, Group } from "@nmmty/adapter-react";
${head}
export default function Card() {
  return (
    <Scene width={400} height={200}>
${body}
    </Scene>
  );
}
`;

/** Offset of the n-th `<Tag` in the source. */
function at(source: string, tag: string, n = 0): number {
  let i = -1;
  for (let k = 0; k <= n; k++) i = source.indexOf(`<${tag}`, i + 1);
  if (i < 0) throw new Error(`no <${tag}`);
  return i;
}

function set(source: string, tag: string, path: string[], value: unknown, n = 0): string {
  const model = new SourceModel(source);
  const r = model.setProp(at(source, tag, n), path, value as never);
  if (!r.ok) throw new Error(r.reason);
  const out = applyEdits(source, r.edits);
  // Every result must still be a scene that runs.
  const run = runSource(out);
  if (!run.ok) throw new Error(`broken: ${JSON.stringify(run.diagnostics)}\n${out}`);
  return out;
}

describe("SourceModel.describe", () => {
  it("reads literals, nested fields and bare attributes", () => {
    const src = scene(`      <Text text="Hi" visible font={{ family: "Inter", size: 20 }} />`);
    const m = new SourceModel(src);
    const el = at(src, "Text");
    expect(m.describe(el, ["text"])).toMatchObject({ kind: "literal", value: "Hi", traced: false });
    expect(m.describe(el, ["visible"])).toMatchObject({ kind: "literal", value: true });
    expect(m.describe(el, ["font", "size"])).toMatchObject({ kind: "literal", value: 20 });
    expect(m.describe(el, ["font"])).toMatchObject({
      kind: "literal",
      value: { family: "Inter", size: 20 },
    });
    expect(m.describe(el, ["color"])).toEqual({ kind: "absent" });
    expect(m.describe(el, ["font", "weight"])).toEqual({ kind: "absent" });
  });

  it("follows names to the constants that hold them", () => {
    const src = scene(
      "      <Text text={user.name} font={font} color={palette[1]} />",
      `const user = { name: "Hitomi", level: 6 };\nconst font = { family: "Inter", size: 18 };\nconst palette = ["#000", "#fff"] as const;`,
    );
    const m = new SourceModel(src);
    const el = at(src, "Text");
    expect(m.describe(el, ["text"])).toMatchObject({
      kind: "literal",
      value: "Hitomi",
      traced: true,
    });
    expect(m.describe(el, ["font", "size"])).toMatchObject({
      kind: "literal",
      value: 18,
      traced: true,
    });
    expect(m.describe(el, ["color"])).toMatchObject({
      kind: "literal",
      value: "#fff",
      traced: true,
    });
  });

  it("locks what depends on parameters, lets and computations", () => {
    const src = scene(
      `      {items.map((item) => <Text key={item} text={item} color={dark ? "#000" : "#fff"} />)}`,
      `const items = ["a", "b"];\nlet dark = true;`,
    );
    const m = new SourceModel(src);
    const el = at(src, "Text");
    expect(m.describe(el, ["text"])).toMatchObject({ kind: "expression", code: "item" });
    expect(m.describe(el, ["color"]).kind).toBe("expression");
  });
});

describe("SourceModel.setProp", () => {
  it("replaces literals in place", () => {
    const src = scene(`      <Morph color="#fff" size={{ width: 100, height: 50 }} />`);
    expect(set(src, "Morph", ["color"], "#7c3aed")).toContain(
      `<Morph color="#7c3aed" size={{ width: 100, height: 50 }} />`,
    );
    expect(set(src, "Morph", ["size", "width"], 120.000001)).toContain(
      "size={{ width: 120, height: 50 }}",
    );
  });

  it("adds missing attributes and fields in the style around them", () => {
    const src = scene(`      <Morph color="#fff" size={{ width: 100, height: 50 }} />`);
    expect(set(src, "Morph", ["opacity"], 0.5)).toContain(
      `<Morph color="#fff" size={{ width: 100, height: 50 }} opacity={0.5} />`,
    );
    expect(set(src, "Morph", ["size", "radius"], { all: 8 })).toContain(
      "size={{ width: 100, height: 50, radius: { all: 8 } }}",
    );
    expect(set(src, "Morph", ["layout", "width"], 10)).toContain("layout={{ width: 10 }}");

    const multi = scene(`      <Morph
        color="#fff"
        size={{
          width: 100,
          height: 50,
        }}
      />`);
    const out = set(multi, "Morph", ["size", "radius"], 4);
    expect(out).toContain("          height: 50,\n          radius: 4,\n        }}");
    expect(set(multi, "Morph", ["opacity"], 1)).toContain(
      "        }}\n        opacity={1}\n      />",
    );
  });

  it("writes through to the constant a prop refers to", () => {
    const src = scene(
      "      <Text text={user.name} />",
      `const user = { name: "Hitomi", level: 6 };`,
    );
    const out = set(src, "Text", ["text"], "Mika");
    expect(out).toContain(`const user = { name: "Mika", level: 6 };`);
    expect(out).toContain("<Text text={user.name} />");
  });

  it("refuses to overwrite computed values", () => {
    const src = scene("      <Morph size={{ width: base * 2, height: 50 }} />", "const base = 10;");
    const m = new SourceModel(src);
    const r = m.setProp(at(src, "Morph"), ["size", "width"], 30);
    expect(r.ok).toBe(false);
    // Only the computed field is locked; its neighbour is a literal.
    expect(set(src, "Morph", ["size", "height"], 60)).toContain("height: 60");
  });

  it("turns bare attributes and strings into expressions when needed", () => {
    const src = scene(`      <Text text="a" visible />`);
    expect(set(src, "Text", ["visible"], false)).toContain("visible={false}");
    expect(set(src, "Text", ["text"], 'say "hi"')).toContain(`text={"say \\"hi\\""}`);
  });

  it("adds the imports a value needs", () => {
    const src = scene("      <Morph size={{ width: 100, height: 50 }} />");
    const value = new RawCode("new Gradient({ props: {} })", [
      { name: "Gradient", from: "@nmmty/lazycanvas" },
    ]);
    const out = set(src, "Morph", ["color"], value);
    expect(out).toContain(`import { Gradient } from "@nmmty/lazycanvas";`);
    const again = new SourceModel(out).setProp(at(out, "Morph"), ["color"], value);
    expect(again.ok && again.edits.some((e) => e.text.includes("import"))).toBe(false);
  });
});

describe("SourceModel.removeProp", () => {
  it("removes attributes and fields with their separators", () => {
    const src = scene(
      `      <Morph color="#fff" size={{ width: 100, height: 50, radius: 4 }} opacity={0.5} />`,
    );
    const m = new SourceModel(src);
    const el = at(src, "Morph");
    const rm = (path: string[]) => {
      const r = m.removeProp(el, path);
      if (!r.ok) throw new Error(r.reason);
      return applyEdits(src, r.edits);
    };
    expect(rm(["opacity"])).toContain(
      `<Morph color="#fff" size={{ width: 100, height: 50, radius: 4 }} />`,
    );
    expect(rm(["size", "width"])).toContain("size={{ height: 50, radius: 4 }}");
    expect(rm(["size", "radius"])).toContain("size={{ width: 100, height: 50 }}");
  });
});

describe("structure", () => {
  const src = scene(`      <Group layout={{ width: 400, height: 200 }}>
        <Morph color="#f00" />
        <Morph color="#0f0" />
      </Group>
      <Text text="end" />`);

  it("inserts elements before a sibling or at the end", () => {
    const m = new SourceModel(src);
    const r = m.insertElement(at(src, "Group"), at(src, "Morph", 1), `<Text text="new" />`);
    if (!r.ok) throw new Error(r.reason);
    const out = applyEdits(src, r.edits);
    expect(out).toContain(
      `        <Morph color="#f00" />\n        <Text text="new" />\n        <Morph color="#0f0" />`,
    );
    const r2 = m.insertElement(at(src, "Group"), null, `<Text text="last" />`);
    if (!r2.ok) throw new Error(r2.reason);
    expect(applyEdits(src, r2.edits)).toContain(
      `<Morph color="#0f0" />\n        <Text text="last" />\n      </Group>`,
    );
  });

  it("opens self-closing parents", () => {
    const s = scene("      <Group layout={{ width: 10 }} />");
    const r = new SourceModel(s).insertElement(at(s, "Group"), null, `<Morph color="#fff" />`);
    if (!r.ok) throw new Error(r.reason);
    expect(applyEdits(s, r.edits)).toContain(
      `<Group layout={{ width: 10 }}>\n        <Morph color="#fff" />\n      </Group>`,
    );
  });

  it("removes and moves elements with their lines", () => {
    const m = new SourceModel(src);
    const r = m.removeElement(at(src, "Morph"));
    if (!r.ok) throw new Error(r.reason);
    expect(applyEdits(src, r.edits)).not.toContain("#f00");

    const mv = m.moveElement(at(src, "Morph", 1), at(src, "Group"), at(src, "Morph", 0));
    if (!mv.ok) throw new Error(mv.reason);
    const out = applyEdits(src, mv.edits);
    expect(out.indexOf("#0f0")).toBeLessThan(out.indexOf("#f00"));
    expect(runSource(out).ok).toBe(true);

    const out2 = m.moveElement(at(src, "Text"), at(src, "Group"), null);
    if (!out2.ok) throw new Error(out2.reason);
    const moved = applyEdits(src, out2.edits);
    expect(moved).toContain(`<Morph color="#0f0" />\n        <Text text="end" />\n      </Group>`);
  });

  it("refuses elements made by expressions", () => {
    const s = scene("      {[1, 2].map((i) => <Morph key={i} />)}");
    expect(new SourceModel(s).removeElement(at(s, "Morph")).ok).toBe(false);
  });
});

describe("applyChanges", () => {
  it("applies several changes as one edit", () => {
    const src = scene(`      <Morph color="#fff" />\n      <Text text="a" />`);
    const r = applyChanges(src, [
      { element: at(src, "Morph"), path: ["size", "width"], value: 10 },
      { element: at(src, "Text"), path: ["text"], value: "b" },
      { element: at(src, "Morph"), path: ["color"], value: REMOVE },
    ]);
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toContain("<Morph size={{ width: 10 }} />");
    expect(r.source).toContain(`<Text text="b" />`);
    expect(applyEdits(src, [r.edit!])).toBe(r.source);
  });
});

describe("analysis", () => {
  it("reports hooks, async code, foreign imports and skipped components", () => {
    const src = `import { Scene } from "@nmmty/adapter-react";
import { useState } from "react";
import fs from "node:fs";
function Card() { return null; }
export default function X() {
  const [a] = useState(1);
  return <Scene width={1} height={1}><Card /></Scene>;
}`;
    const msgs = new SourceModel(src).diagnostics.map((d) => `${d.severity}: ${d.message}`);
    expect(msgs.some((m) => m.includes("useState"))).toBe(true);
    expect(msgs.some((m) => m.includes("can be imported"))).toBe(true);
    expect(msgs.some((m) => m.startsWith("warning") && m.includes("<Card>"))).toBe(true);
  });

  it("stops runaway loops", () => {
    const src = `import { Scene } from "@nmmty/adapter-react";
export default function X() {
  while (true) {}
  return <Scene width={1} height={1}></Scene>;
}`;
    const out = runSource(src, { maxIterations: 1000 });
    expect(out.ok).toBe(false);
    expect(out.diagnostics[0].message).toContain("loop");
  });
});
