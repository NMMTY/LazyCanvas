# LazyCanvas playground — design

The playground is a visual editor for LazyCanvas scenes at `/playground` on the documentation site. You draw an
image the way you would in Figma and copy the code into your own app. This package, `@nmmty/editor-core`
(private, not published), is its engine; the UI lives in `apps/docs`.

## Principles

- **The TSX code is the source of truth.** The canvas, the inspector and the JSON tab never hold state of their
  own: every edit becomes a minimal text patch of the code. Constants, `.map()` calls, comments and formatting
  stay as the user wrote them.
- **The preview is LazyCanvas itself.** The code is run the way `<Scene>` from `@nmmty/adapter-react` would run it,
  and the layers are real `Morph`, `Text`, … instances drawn by the core `Scene` with `BrowserCanvasAdapter`. What
  you see is exactly what your app draws. Generated Node.js scripts are tested to draw the same pixels.

## How code and canvas stay in sync

| Concern | Decision |
| --- | --- |
| Allowed code | Any synchronous JS. No React hooks, `async`/`await`, generators, dynamic `import()`, or imports other than `@nmmty/adapter-react`, `@nmmty/lazycanvas`, `@nmmty/lazycanvas/effects` and `react`. The default export returns `<Scene>`. |
| Layer ↔ code | Each JSX element is tagged with its source offset when the code is compiled for a run (`__lcloc`); nothing is added to the code the user sees. Elements in a `.map()` make several layers that share one element. |
| Props written by expressions | Names and member chains are followed to the `const` that holds a literal (`text={user.name}` → `const user = { name: … }`) and patched there. Anything computed (`20 + i * 10`, parameters, `let`, spreads) is shown as locked (`ƒx`) and edited in the code. |
| `.map()` instances | An edit goes to the template and changes every instance. |
| JSON tab | An edited JSON document is diffed against what the code produced; every changed value becomes a prop patch. Structure (adding, removing, reordering layers) is changed in the TSX. |
| Node.js tab | Read only, generated from the TSX AST with the logic kept: `classic` (`new Morph({ … }).add(…)`) or `jsx` (the LazyCanvas JSX runtime). |
| Broken code | The canvas keeps the last good render with an error banner; canvas editing waits until the code runs again. |
| Undo | One history over the text of the code (Monaco's); a drag is one step. |
| Formatting | Only what an edit touches changes, in the style of its neighbours. Whole-file formatting only on the Format button. |
| Gradients, patterns, links | Written as `new Gradient({ props: { … } })` so they can be patched; simple builder chains are read, others are locked. |
| Dragging | While dragging, the planned prop changes are applied to a draft of the code, which is run and drawn once per animation frame (running the profile card takes ~7 ms). Only the drop is committed, as one undo step. |
| Layers the scene holds directly | The layout pass sizes and places every root layer to the whole canvas, whatever its own `position` and `size`. The editor follows the library: root layers cannot be moved or resized on the canvas. |
| Line breaks | All code is kept with `\n` line breaks (templates, saved drafts, the editor model): offsets into the code would not match otherwise. |
| Running the code | In the page, with a counter in every loop body (1 000 000 iterations per run). There are no share links, so only the user's own code or our templates run. |

## Editor features (stages 2–4)

- Figma-like canvas: select, move, resize, rotate; create by dragging; zoom and pan; multi-select, copy/paste,
  group/ungroup (Ctrl+G); undo/redo; snapping to edges and centres; rulers.
- Inside flex layout: dragging reorders siblings (auto-layout), absolute layers move freely; resizing writes
  `layout.width/height` in a layout and `size` outside one.
- Point handles for `Line`, `Bezier`, `Quadratic`, `Polygon`; `Path2D` from its `d` string with point handles. A pen
  tool comes later.
- Text edited in place on double-click and in the inspector; per-range colours in the inspector.
- A pattern made from another scene is edited as its own document (double-click to enter).
- Inspector covering every layer and every prop (no animation or signals), driven by a hand-written registry that
  a test checks against the types; units `px`, `%`, `vw/vh/vmin/vmax` and `Link` ("bind to layer"). Built-in
  effects get fields; effects from `registerEffect` are code only.
- Images by URL only. When an image has no CORS headers, the preview loads it through the documentation site's
  `/api/og/proxy` (restricted to `http(s)`, `image/*`, a size limit and public addresses); the code keeps the
  original URL and the layer is marked.
- Fonts: Geist, web-safe fonts and Google Fonts by name; the generated code says how to load them.
- Layout: layers on the left, canvas in the middle, inspector on the right, code in a resizable bottom panel with
  TSX, JSON and Node.js (Classic/JSX) tabs, Copy and Format.
- Monaco with the types of the packages, loaded lazily. Autosave to `localStorage`. Download PNG/JPG/WebP at 1×,
  2× or 3×. Size presets and a few templates from the documentation examples. English, desktop only.

## Stages

1. **`editor-core`** (this package): run TSX, map layers to code, patch the AST, generate Node.js and JSON, apply
   JSON edits.
2. `/playground`: canvas, selection, move and resize, basic inspector, Monaco, undo, autosave, templates.
3. Every prop and layer type, units and `Link`, effects, gradients and patterns.
4. Point handles and `Path2D`, nested scenes, snapping and rulers, in-place text, the image proxy, export, library
   additions.

## API

```ts
import {
  runSource,      // code → { result: { width, height, roots, layers, sourceOf(layer), layersOf(element) }, diagnostics }
  SourceModel,    // describe(element, path), setProp, removeProp, insertElement, removeElement, moveElement
  applyChanges,   // several prop changes → new code and one edit (one undo step)
  toNodeCode,     // code → Node.js script, { variant: "classic" | "jsx" }
  toJSONDocument, // run result → JSON for JSONReader
  applyJSONEdit,  // edited JSON → new code
  applyEdits, mapOffset, diffEdit, // text edit helpers; mapOffset keeps a selection across edits
} from "@nmmty/editor-core";
```

Elements are addressed by the offset of their `<` in the current code. After an edit, `mapOffset` gives the new
offset of a selected element.
