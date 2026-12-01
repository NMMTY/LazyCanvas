"use client";

import { Group, Scene as BaseScene, type SceneProps, type SceneRef } from "@nmmty/adapter-react";
import { Transform } from "@nmmty/lazycanvas";
import { forwardRef, useEffect, useMemo, useState } from "react";

/**
 * The `<Scene>` of `@nmmty/adapter-react`, drawn at the pixel ratio of the screen.
 *
 * A canvas that is not told about a high-density screen is stretched by the browser and looks blurry. This one
 * is twice (or three times) as big as it is shown and everything in it is scaled to match, so the example code
 * can use plain pixels. The documentation page shows it as `<Scene>` from the package: the code is the same.
 */
export const Scene = forwardRef<SceneRef, SceneProps & { pixelRatio?: number }>(function Scene(
  { width, height, children, style, pixelRatio, ...rest },
  ref,
) {
  const [ratio, setRatio] = useState(pixelRatio ?? 1);
  useEffect(() => {
    setRatio(pixelRatio ?? Math.min(3, Math.max(1, Math.ceil(window.devicePixelRatio || 1))));
  }, [pixelRatio]);

  const scale = useMemo(
    () => (ratio === 1 ? undefined : new Transform({ scale: ratio, origin: "top-left" })),
    [ratio],
  );

  return (
    <BaseScene
      ref={ref}
      {...rest}
      width={width * ratio}
      height={height * ratio}
      style={{ ...style, width, height }}
    >
      {scale ? <Group transform={scale}>{children}</Group> : children}
    </BaseScene>
  );
});
