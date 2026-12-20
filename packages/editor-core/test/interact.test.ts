import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import * as lc from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";
import {
  SourceModel,
  applyChanges,
  applyEdits,
  moveMode,
  planMove,
  planReorder,
  planResize,
  resizeTarget,
  runSource,
} from "../src";

const adapter = new NodeCanvasAdapter();

const src = `import { Scene, Group, Morph, Text } from "@nmmty/adapter-react";

export default function Card() {
  return (
    <Scene width={400} height={200}>
      <Group layout={{ width: 400, height: 200, flexDirection: "row", gap: 10 }}>
        <Morph id="bg" color="#111" size={{ width: 400, height: 200 }} layout={{ position: "absolute", top: 0, left: 0 }} />
        <Morph id="a" color="#f00" size={{ width: 50, height: 50 }} />
        <Morph id="b" color="#0f0" size={{ width: 60, height: 50 }} />
        <Morph id="c" color="#00f" size={{ width: 70, height: 50 }} />
        <Morph id="free" color="#fff" size={{ width: 20, height: 20 }} position={{ x: 300, y: 100 }} />
      </Group>
    </Scene>
  );
}
`;

async function render(source: string) {
  const out = runSource(source);
  if (!out.ok) throw new Error(JSON.stringify(out.diagnostics));
  const scene = new lc.Scene(out.result.width, out.result.height, { adapter });
  for (const r of out.result.roots) scene.load(r);
  await scene.lazyCanvas.manager.layout?.ready;
  await scene.renderFrame(0);
  const byId = (id: string) => out.result.layers.find((l) => l.id === id)!;
  return { run: out.result, model: new SourceModel(source), byId, scene };
}

describe("moving", () => {
  it("knows how each layer is placed", async () => {
    const { run, model, byId } = await render(src);
    expect(moveMode(byId("bg"), run, model)).toMatchObject({ kind: "absolute", left: 0, top: 0 });
    expect(moveMode(byId("a"), run, model)).toMatchObject({ kind: "flow", direction: "row" });
    expect(moveMode(byId("free"), run, model)).toMatchObject({ kind: "position", x: 300, y: 100 });
    expect(moveMode(run.roots[0], run, model).kind).toBe("locked");
  });

  it("moves hand-placed and absolute layers by the drag", async () => {
    const { run, model, byId } = await render(src);
    const r = applyChanges(src, [
      ...planMove(moveMode(byId("free"), run, model), 12.4, -20),
      ...planMove(moveMode(byId("bg"), run, model), 5, 6),
    ]);
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toContain("position={{ x: 312, y: 80 }}");
    expect(r.source).toContain('layout={{ position: "absolute", top: 6, left: 5 }}');
    const after = await render(r.source);
    const box = after.byId("free").worldBounds();
    const before = byId("free").worldBounds();
    expect(box.x - before.x).toBe(12);
    expect(box.y - before.y).toBe(-20);
  });

  it("reorders layers in the flow", async () => {
    const { run, model, byId } = await render(src);
    const a = byId("a");
    const mode = moveMode(a, run, model);
    if (mode.kind !== "flow") throw new Error();
    const c = byId("c").worldBounds();
    // Past the middle of the last one: goes to the end.
    const drop = planReorder(a, mode, { x: c.x + c.width - 1, y: c.y + 10 }, run, model);
    expect(drop.unchanged).toBe(false);
    const moved = model.moveElement(mode.element, mode.parent, drop.before);
    if (!moved.ok) throw new Error(moved.reason);
    const out = applyEdits(src, moved.edits);
    expect(out.indexOf('id="a"')).toBeGreaterThan(out.indexOf('id="c"'));
    // Over itself: nothing to do.
    const own = a.worldBounds();
    expect(planReorder(a, mode, { x: own.x + 5, y: own.y + 5 }, run, model).unchanged).toBe(true);
  });
});

describe("resizing", () => {
  it("writes where the layout reads the size from", async () => {
    const { run, model, byId } = await render(src);
    const target = resizeTarget(byId("b"), run, model);
    if (!("element" in target)) throw new Error(target.reason);
    expect(target.width?.path).toEqual(["size", "width"]);
    const r = applyChanges(src, planResize(target, "se", 10, 5));
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toContain('<Morph id="b" color="#0f0" size={{ width: 70, height: 55 }} />');

    const group = resizeTarget(run.roots[0], run, model);
    if (!("element" in group)) throw new Error(group.reason);
    expect(group.width?.path).toEqual(["layout", "width"]);
  });

  it("keeps the opposite edge of a hand-placed layer in place", async () => {
    const { run, model, byId } = await render(src);
    const free = byId("free");
    const before = free.worldBounds();
    const target = resizeTarget(free, run, model);
    if (!("element" in target)) throw new Error(target.reason);
    const r = applyChanges(src, planResize(target, "nw", -10, -6));
    if (!r.ok) throw new Error(r.reason);
    const after = (await render(r.source)).byId("free").worldBounds();
    expect(after.width).toBe(before.width + 10);
    expect(after.height).toBe(before.height + 6);
    expect(after.x + after.width).toBeCloseTo(before.x + before.width, 5);
    expect(after.y + after.height).toBeCloseTo(before.y + before.height, 5);
  });

  it("keeps the opposite edge of an absolute layer in place", async () => {
    const { run, model, byId } = await render(src);
    const bg = byId("bg");
    const target = resizeTarget(bg, run, model);
    if (!("element" in target)) throw new Error(target.reason);
    const r = applyChanges(src, planResize(target, "w", 30, 0));
    if (!r.ok) throw new Error(r.reason);
    const after = (await render(r.source)).byId("bg").worldBounds();
    expect(after.x).toBe(30);
    expect(after.x + after.width).toBe(400);
  });
});

describe("lines", () => {
  const lines = `import { Scene, Group, Line, Bezier } from "@nmmty/adapter-react";

export default function Card() {
  return (
    <Scene width={400} height={200}>
      <Group>
        <Line id="l" color="#fff" position={{ x: 10, y: 20, endX: 110, endY: 40 }} stroke={{ width: 2 }} />
        <Bezier
          id="b"
          color="#fff"
          position={{ x: 0, y: 0, endX: 100, endY: 0 }}
          controlPoints={[{ x: 30, y: 50 }, { x: 70, y: 50 }]}
          stroke={{ width: 2 }}
        />
      </Group>
    </Scene>
  );
}
`;

  it("moves every point of a line or curve with it, and does not resize it", async () => {
    const { run, model, byId } = await render(lines);
    const r = applyChanges(lines, [
      ...planMove(moveMode(byId("l"), run, model), 5, 10),
      ...planMove(moveMode(byId("b"), run, model), 1, 2),
    ]);
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toContain("position={{ x: 15, y: 30, endX: 115, endY: 50 }}");
    expect(r.source).toContain("position={{ x: 1, y: 2, endX: 101, endY: 2 }}");
    expect(r.source).toContain("controlPoints={[{ x: 31, y: 52 }, { x: 71, y: 52 }]}");
    expect(resizeTarget(byId("l"), run, model)).toEqual({
      reason: "A line is shaped by its points.",
    });
  });
});
