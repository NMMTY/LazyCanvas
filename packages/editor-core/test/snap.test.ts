import { describe, expect, it } from "vitest";
import { snapBox, snapTargets } from "../src";

describe("snapping", () => {
  const targets = snapTargets([{ x: 100, y: 50, width: 40, height: 20 }], {
    width: 400,
    height: 200,
  });
  const all = { x: ["start", "center", "end"] as const, y: ["start", "center", "end"] as const };

  it("lands the nearest line of the box on the nearest target", () => {
    // Left edge 97 is 3 from 100; the centre 112 is 8 from 120.
    expect(snapBox({ x: 97, y: 0, width: 30, height: 10 }, targets, 5, all)).toEqual({
      dx: 3,
      dy: 0,
      guideX: 100,
      guideY: 0,
    });
    // The centre of the canvas.
    expect(snapBox({ x: 188, y: 93, width: 20, height: 10 }, targets, 5, all)).toMatchObject({
      dx: 2,
      dy: 2,
      guideX: 200,
      guideY: 100,
    });
  });

  it("only snaps the edges it is told to, within the threshold", () => {
    const box = { x: 60, y: 20, width: 41, height: 10 };
    expect(snapBox(box, targets, 5, { x: ["end"], y: [] })).toMatchObject({
      dx: -1,
      guideX: 100,
      guideY: null,
    });
    expect(snapBox(box, targets, 5, { x: ["start"], y: [] })).toMatchObject({
      dx: 0,
      guideX: null,
    });
  });
});
