import { NodeCanvasAdapter } from "@nmmty/adapter-node";
import * as lc from "@nmmty/lazycanvas";
import { describe, expect, it } from "vitest";
import {
  SourceModel,
  applyChanges,
  movePathPoint,
  parsePath,
  pathPoints,
  planPoint,
  pointHandles,
  runSource,
} from "../src";

describe("path data", () => {
  it("reads absolute and relative commands, repeated pairs and closepath", () => {
    expect(parsePath("M10 10 L 20 20 30 30 Z")?.map((s) => s.command)).toEqual([
      "M",
      "L",
      "L",
      "Z",
    ]);
    expect(parsePath("m 0 0 10 0 0 10 z")?.map((s) => s.command)).toEqual(["m", "l", "l", "z"]);
    expect(parsePath("M1,2C3,4,5,6,7,8")?.[1].args.map((a) => a.value)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(parsePath("M 10 L 5 5")).toBe(null);
    expect(parsePath("L 5 5")).toBe(null);
    expect(parsePath("M 0 0 L")).toBe(null);
    expect(parsePath("M 0 0 # 5")).toBe(null);
  });

  it("knows where every point is", () => {
    const pts = pathPoints("M 10 10 l 20 0 v 10 H 0 Q 5 5 10 10 c 1 1 2 2 3 3 z")!;
    expect(pts.map((p) => [p.x, p.y, p.end])).toEqual([
      [10, 10, true],
      [30, 10, true],
      [30, 20, true],
      [0, 20, true],
      [5, 5, false],
      [10, 10, true],
      [11, 11, false],
      [12, 12, false],
      [13, 13, true],
    ]);
  });

  it("moves one point and leaves the others where they are", () => {
    const d = "M 10 10 l 20 0 l 0 20 L 0 0";
    const pts = pathPoints(d)!;
    const moved = movePathPoint(d, pts[1], 5, -5);
    expect(moved).toBe("M 10 10 l 25 -5 l -5 25 L 0 0");
    const after = pathPoints(moved)!.map((p) => [p.x, p.y]);
    expect(after).toEqual([
      [10, 10],
      [35, 5],
      [30, 30],
      [0, 0],
    ]);
    // Formatting outside the numbers that change is kept.
    expect(movePathPoint("M1,2 L3,4", pathPoints("M1,2 L3,4")![1], 1, 1)).toBe("M1,2 L4,5");
  });
});

const adapter = new NodeCanvasAdapter();

async function render(source: string) {
  const out = runSource(source);
  if (!out.ok) throw new Error(JSON.stringify(out.diagnostics));
  const scene = new lc.Scene(out.result.width, out.result.height, { adapter });
  for (const r of out.result.roots) scene.load(r);
  await scene.renderFrame(0);
  const byId = (id: string) => out.result.layers.find((l) => l.id === id)!;
  return { run: out.result, model: new SourceModel(source), byId };
}

const shapes = `import { Scene, Group, Bezier, Polygon, Path2D } from "@nmmty/adapter-react";

export default function Card() {
  return (
    <Scene width={400} height={200}>
      <Group>
        <Bezier id="b" color="#fff" position={{ x: 0, y: 0, endX: 100, endY: 0 }} controlPoints={[{ x: 30, y: 50 }, { x: 70, y: 50 }]} stroke={{ width: 2 }} />
        <Polygon id="p" color="#fff" size={{ width: 100, height: 100, radius: 40, count: 6 }} position={{ x: 200, y: 100 }} />
        <Path2D id="d" color="#fff" path2D="M 300 20 l 40 0 l 0 40 z" />
      </Group>
    </Scene>
  );
}
`;

describe("point handles", () => {
  it("drags the ends and control points of a curve", async () => {
    const { run, model, byId } = await render(shapes);
    const handles = pointHandles(byId("b"), run, model);
    expect(handles.map((h) => h.id)).toEqual(["start", "end", "control-0", "control-1"]);
    const r = applyChanges(shapes, planPoint(handles[2], 5, -10));
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toContain("controlPoints={[{ x: 35, y: 40 }, { x: 70, y: 50 }]}");
  });

  it("drags the radius of a polygon and the points of a path", async () => {
    const { run, model, byId } = await render(shapes);
    const [radius] = pointHandles(byId("p"), run, model);
    expect(radius.kind).toBe("radius");
    const r = applyChanges(shapes, planPoint(radius, 10, 0));
    if (!r.ok) throw new Error(r.reason);
    expect(r.source).toContain("radius: 50, count: 6");

    const path = pointHandles(byId("d"), run, model);
    expect(path.map((h) => [h.x, h.y])).toEqual([
      [300, 20],
      [340, 20],
      [340, 60],
    ]);
    const p = applyChanges(shapes, planPoint(path[1], 0, 10));
    if (!p.ok) throw new Error(p.reason);
    expect(p.source).toContain(`path2D="M 300 20 l 40 10 l 0 30 z"`);
  });
});
