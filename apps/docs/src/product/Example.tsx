import fs from "node:fs";
import path from "node:path";
import { examples } from "@/examples";
import { Column, Text } from "@once-ui-system/core";
import { CodeBlock } from "@once-ui-system/core/code";
import React from "react";
import { LiveFrame } from "./LiveFrame";

interface ExampleProps {
  /** File name in `src/examples`, without the extension. */
  name: string;
  /** Hide the source and show only the live result. */
  hideCode?: boolean;
  caption?: string;
  /** Show the code folded away, whatever its length. */
  fold?: boolean;
  /** Leave out the button that plays an animated example from the start again. (A bare attribute: MDX here does not run `{…}` expressions.) */
  noReplay?: boolean;
}

/** The page shows `<Scene>` from the package; the example itself uses the sharp one from `./kit`. */
function forReaders(source: string): string {
  return source
    .replace(/^"use client";\s*/, "")
    .replace(/import \{ Scene \} from "\.\/kit";\n/, "")
    // Sliders and buttons are small helpers of the docs; the scene is what the example is about.
    .replace(
      /import \{ ([^}]*) \} from "\.\/ui";\n/,
      "// $1: small helpers for the sliders and buttons of this page, not part of LazyCanvas.\n",
    )
    .replace(/\s*pixelRatio=\{1\}/g, "")
    .replace(
      /import \{ ([^}]*) \} from "@nmmty\/adapter-react";/,
      (_whole, names: string) => {
        const all = new Set(names.split(",").map((n) => n.trim()).filter(Boolean));
        if (/<Scene\b/.test(source)) all.add("Scene");
        return `import { ${[...all].sort((a, b) => a.localeCompare(b)).join(", ")} } from "@nmmty/adapter-react";`;
      },
    )
    .trimEnd();
}

/**
 * A live example: the component in `src/examples/<name>.tsx` is rendered next
 * to its own source, so the code on the page is exactly the code that runs.
 */
export function Example({ name, hideCode = false, caption, fold, noReplay = false }: ExampleProps) {
  const Live = examples[name];
  if (!Live) throw new Error(`<Example name="${name}" />: no such example in src/examples`);

  const raw = fs.readFileSync(path.join(process.cwd(), "src", "examples", `${name}.tsx`), "utf8");
  const source = forReaders(raw);
  const lines = source.split("\n").length;
  const folded = fold ?? lines > 34;
  const animated = !noReplay && /\banimated\b|addAnimation/.test(raw);

  const code = (
    <CodeBlock
      marginTop="0"
      marginBottom="0"
      codes={[{ code: source, language: "tsx", label: "TSX" }]}
      copyButton
    />
  );

  return (
    <Column fillWidth gap="8" marginTop="8" marginBottom="16" className="lc-example">
      <LiveFrame replay={animated}>
        <Live />
      </LiveFrame>
      {caption && (
        <Text variant="label-default-s" onBackground="neutral-weak">
          {caption}
        </Text>
      )}
      {!hideCode &&
        (folded ? (
          <details className="lc-code">
            <summary>Show the code ({lines} lines)</summary>
            {code}
          </details>
        ) : (
          code
        ))}
    </Column>
  );
}
