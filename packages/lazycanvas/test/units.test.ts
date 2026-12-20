import { describe, expect, it } from "vitest";
import { Gradient, Link, Pattern } from "../src";
import { parseToNormal, resize } from "../src/utils/utils";

const canvas = { width: 400, height: 200 } as never;
const ctx = {} as never;

describe("units", () => {
  it("reads percentages and pixels with a fraction or a sign", () => {
    expect(parseToNormal("50%", ctx, canvas)).toBe(200);
    expect(parseToNormal("12.5%", ctx, canvas)).toBe(50);
    expect(parseToNormal("12.5%", ctx, canvas, undefined, { vertical: true })).toBe(25);
    expect(parseToNormal("-10%", ctx, canvas)).toBe(-40);
    expect(parseToNormal("7.5px", ctx, canvas)).toBe(7.5);
    expect(parseToNormal("-4px", ctx, canvas)).toBe(-4);
    expect(resize("7.5px", 2)).toBe(15);
  });
});

describe("fills made from props", () => {
  it("take the props they are given and default the rest", () => {
    const gradient = new Gradient({
      props: { type: "radial", stops: [{ offset: 0, color: "#fff" }] },
    });
    expect(gradient.toJSON()).toMatchObject({
      fillType: "gradient",
      type: "radial",
      points: [],
      angle: 0,
    });
    expect(new Pattern({ props: { src: "tile.png" } }).type).toBe("repeat");
    expect(new Link({ props: { source: "card" } }).type).toBe("width");
  });
});
