import { describe, expect, it } from "vitest";
import { applyEdits, diffEdits, mapOffset } from "../src";

describe("diffEdits", () => {
  it("keeps the text between two changes where it is", () => {
    const before = "import { A } from 'a';\n\nconst x = 1;\n<Morph color=\"#fff\" />\n";
    const after =
      "import { A } from 'a';\nimport { G } from 'g';\n\nconst x = 1;\n<Morph color={new G()} />\n";
    const edits = diffEdits(before, after);
    expect(edits.length).toBe(2);
    expect(applyEdits(before, edits)).toBe(after);
    const morph = before.indexOf("<Morph");
    expect(mapOffset(morph, edits)).toBe(after.indexOf("<Morph"));
  });

  it("turns any text into any other", () => {
    const cases = [
      ["", "a\nb"],
      ["a\nb", ""],
      ["a\nb\nc", "a\nc\nb"],
      ["x", "x\n"],
      ["one\ntwo\nthree\n", "zero\none\nthree\nfour"],
    ];
    for (const [before, after] of cases)
      expect(applyEdits(before, diffEdits(before, after))).toBe(after);
  });
});
