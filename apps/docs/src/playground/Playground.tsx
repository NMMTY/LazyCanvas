"use client";

import type { Monaco } from "@monaco-editor/react";
import {
  type EditResult,
  type ImportSpec,
  type PropChange,
  type RunResult,
  SourceModel,
  applyChanges,
  applyEdits,
  applyJSONEdit,
  childrenOf,
  diffEdits,
  fontsOf,
  mapOffset,
  moveMode,
  parentOf,
  planMove,
  runSource,
  toJSONDocument,
  toNodeCode,
} from "@nmmty/editor-core";
import type { AnyLayer, Group } from "@nmmty/lazycanvas";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CanvasView } from "./CanvasView";
import { type CodeEditor, CodePanel, type CodeTab } from "./CodePanel";
import { Inspector } from "./Inspector";
import { LayersPanel } from "./LayersPanel";
import styles from "./playground.module.scss";
import { SIZE_PRESETS, type Template, blankScene } from "./templates";
import { useSceneRenderer } from "./useSceneRenderer";
import { PlaygroundAdapter } from "./adapter";
import { ExportMenu } from "./ExportMenu";

type Layer = AnyLayer | Group;
type Selection = { element: number; instance: number };

const STORAGE_KEY = "lazycanvas-playground:v1";

const NEW_LAYERS: Record<string, { jsx: string; imports: ImportSpec[] }> = {
  Rectangle: {
    jsx: `<Morph color="#38bdf8" size={{ width: 160, height: 100, radius: { all: 12 } }} />`,
    imports: [{ name: "Morph", from: "@nmmty/adapter-react" }],
  },
  Text: {
    jsx: `<Text text="Text" color="#ffffff" align="left" font={{ family: "sans-serif", size: 32, weight: 600 }} />`,
    imports: [{ name: "Text", from: "@nmmty/adapter-react" }],
  },
  Image: {
    jsx: `<Image src="/example/d34d1bbed57321667bdcdffe3044c33f.jpg" size={{ width: 160, height: 160, radius: { all: 80 } }} />`,
    imports: [{ name: "Image", from: "@nmmty/adapter-react" }],
  },
  Group: {
    jsx: `<Group layout={{ width: 200, height: 100, flexDirection: "row", gap: 8 }} />`,
    imports: [{ name: "Group", from: "@nmmty/adapter-react" }],
  },
};

/** Layers of the "+ Shape" menu: placed by hand, so they land where they are drawn. */
const NEW_SHAPES: Record<string, { jsx: string; imports: ImportSpec[] }> = {
  Polygon: {
    jsx: `<Polygon color="#a78bfa" size={{ width: 120, height: 120, radius: 60, count: 6 }} />`,
    imports: [{ name: "Polygon", from: "@nmmty/adapter-react" }],
  },
  Line: {
    jsx: `<Line color="#f472b6" filled={false} position={{ x: 40, y: 40, endX: 240, endY: 120 }} stroke={{ width: 4, cap: "round" }} />`,
    imports: [{ name: "Line", from: "@nmmty/adapter-react" }],
  },
  Bezier: {
    jsx: `<Bezier
  color="#facc15"
  position={{ x: 40, y: 160, endX: 280, endY: 160 }}
  controlPoints={[
    { x: 100, y: 80 },
    { x: 220, y: 240 },
  ]}
  stroke={{ width: 4 }}
/>`,
    imports: [{ name: "Bezier", from: "@nmmty/adapter-react" }],
  },
  Quadratic: {
    jsx: `<Quadratic color="#fb923c" filled={false} position={{ x: 40, y: 200, endX: 280, endY: 200 }} controlPoints={[{ x: 160, y: 80 }]} stroke={{ width: 4 }} />`,
    imports: [{ name: "Quadratic", from: "@nmmty/adapter-react" }],
  },
  Path: {
    jsx: `<Path2D color="#34d399" path2D="M 40 140 L 90 40 L 140 140 Z" />`,
    imports: [{ name: "Path2D", from: "@nmmty/adapter-react" }],
  },
};

function loadSaved(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)?.replace(/\r\n?/g, "\n") ?? null;
  } catch {
    return null;
  }
}

function useTheme(): "dark" | "light" {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.getAttribute("data-theme") === "light" ? "light" : "dark");
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

/**
 * The editor fills the window: the page itself does not scroll while it is open, so focusing the
 * code or a field never moves the whole page.
 */
function usePageScrollLock() {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    // A focused field is still scrolled into view by the browser, through the root element even
    // when the window does not report it: put the page back.
    const back = () => {
      for (const el of [root, document.body]) {
        if (el.scrollTop !== 0 || el.scrollLeft !== 0) {
          el.scrollTop = 0;
          el.scrollLeft = 0;
        }
      }
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
    };
    back();
    document.addEventListener("scroll", back, true);
    return () => {
      document.removeEventListener("scroll", back, true);
      root.style.overflow = previous;
    };
  }, []);
}

/** The name of the component the code exports, for the file name of a download. */
function componentName(model: SourceModel): string {
  const fn = model.analysis.info?.component as { id?: { name?: string } | null } | undefined;
  return fn?.id?.name ?? "scene";
}

/** Where the element written by an insertion edit starts in the new code. */
function insertedAt(edits: { start: number; end: number; text: string }[], jsx: string): number | null {
  const firstLine = jsx.split("\n")[0];
  for (const edit of edits) {
    const i = edit.text.indexOf(firstLine);
    if (i >= 0) return mapOffset(edit.start, edits.filter((e) => e !== edit)) + i;
  }
  return null;
}

export function Playground({ templates }: { templates: Template[] }) {
  const [source, setSource] = useState<string>(() => loadSaved() ?? templates[0]?.source ?? blankScene(1200, 630));
  const [draft, setDraft] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hovered, setHovered] = useState<Layer | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [tab, setTab] = useState<CodeTab>("tsx");
  const [nodeVariant, setNodeVariant] = useState<"classic" | "jsx">("classic");
  const [codeHeight, setCodeHeight] = useState(280);
  const [menu, setMenu] = useState(false);
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const editorRef = useRef<{ editor: CodeEditor; monaco: Monaco } | null>(null);
  const theme = useTheme();
  usePageScrollLock();

  // --- Running the code --------------------------------------------------------------------
  const shown = draft ?? source;
  const runInfo = useRef(new WeakMap<RunResult, { source: string; model: SourceModel }>());
  const model = useMemo(() => new SourceModel(source), [source]);
  const outcome = useMemo(() => runSource(shown), [shown]);
  const lastGood = useRef<RunResult | null>(null);
  if (outcome.ok === true) {
    if (!runInfo.current.has(outcome.result)) {
      runInfo.current.set(outcome.result, { source: shown, model: shown === source ? model : new SourceModel(shown) });
    }
    lastGood.current = outcome.result;
  }
  const baseRun = outcome.ok === true ? outcome.result : lastGood.current;

  // --- A pattern's scene, edited as a document of its own -------------------------------------
  /** The element of the first layer of the pattern scene being edited, or `null` for the scene. */
  const [focus, setFocus] = useState<number | null>(null);
  const focusScene = useMemo(() => {
    if (!baseRun || focus === null) return null;
    return baseRun.patterns.find((p) => p.roots[0] && baseRun.sourceOf(p.roots[0])?.element === focus) ?? null;
  }, [baseRun, focus]);
  const run = useMemo(() => {
    if (!baseRun || !focusScene) return baseRun;
    const layers: Layer[] = [];
    const visit = (layer: Layer) => {
      layers.push(layer);
      for (const child of childrenOf(layer)) visit(child as Layer);
    };
    for (const root of focusScene.roots) visit(root);
    const tile: RunResult = {
      ...baseRun,
      width: focusScene.width,
      height: focusScene.height,
      roots: focusScene.roots,
      layers,
    };
    const info = runInfo.current.get(baseRun);
    if (info) runInfo.current.set(tile, info);
    return tile;
  }, [baseRun, focusScene]);
  // The scene the pattern was in is gone from the code: back to the whole scene.
  useEffect(() => {
    if (focus !== null && baseRun && outcome.ok === true && !focusScene) setFocus(null);
  }, [focus, baseRun, focusScene, outcome.ok]);
  const adapter = useMemo(() => new PlaygroundAdapter(), []);
  const [, setProxiedCount] = useState(0);
  useEffect(() => {
    adapter.onProxied = () => setProxiedCount(adapter.proxiedUrls.size);
    return () => {
      adapter.onProxied = null;
    };
  }, [adapter]);
  const { drawn, error: renderError } = useSceneRenderer(canvasEl, run, adapter);
  const drawnInfo = drawn ? runInfo.current.get(drawn.run) ?? null : null;
  const editable = outcome.ok && drawnInfo?.source === source;

  // --- Saving --------------------------------------------------------------------------------
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, source);
      } catch {
        // Private mode or full storage: the work is still in the editor.
      }
    }, 400);
    return () => clearTimeout(id);
  }, [source]);

  // --- Selection follows the code as it changes ---------------------------------------------
  const prevSource = useRef(source);
  const pendingSelection = useRef<Selection | null | undefined>(undefined);
  useEffect(() => {
    const prev = prevSource.current;
    prevSource.current = source;
    if (pendingSelection.current !== undefined) {
      setSelection(pendingSelection.current);
      pendingSelection.current = undefined;
      return;
    }
    if (prev === source) return;
    setFocus((f) => {
      if (f === null) return f;
      const element = mapOffset(f, diffEdits(prev, source));
      return model.element(element) ? element : null;
    });
    setSelection((sel) => {
      if (!sel) return sel;
      const element = mapOffset(sel.element, diffEdits(prev, source));
      return model.element(element) ? { ...sel, element } : null;
    });
  }, [source, model]);
  useEffect(() => setHovered(null), [drawn]);

  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(null), 4000);
    return () => clearTimeout(id);
  }, [hint]);

  /** The layer of the drawn run the selection points at. */
  const selectedLayer = useMemo((): Layer | null => {
    if (!selection || !drawn || !drawnInfo) return null;
    let element = selection.element;
    if (drawnInfo.source !== source) {
      element = mapOffset(element, diffEdits(source, drawnInfo.source));
    }
    const list = drawn.run.layersOf(element);
    return (list[selection.instance] ?? list[0] ?? null) as Layer | null;
  }, [selection, drawn, drawnInfo, source]);

  const select = useCallback(
    (layer: Layer | null) => {
      if (!layer || !drawn) return setSelection(null);
      const src = drawn.run.sourceOf(layer);
      setSelection(src ? { element: src.element, instance: src.instance } : null);
    },
    [drawn],
  );

  // --- Writing the code ------------------------------------------------------------------
  /** Replaces the code with `next` as one undo step of the editor. */
  const commit = useCallback((next: string, selectAfter?: Selection | null) => {
    const ed = editorRef.current;
    if (selectAfter !== undefined) pendingSelection.current = selectAfter;
    const model = ed?.editor.getModel();
    if (!ed || !model) {
      setSource(next);
      return;
    }
    const edits = diffEdits(model.getValue(), next);
    if (edits.length === 0) {
      if (selectAfter !== undefined) {
        pendingSelection.current = undefined;
        setSelection(selectAfter);
      }
      return;
    }
    ed.editor.pushUndoStop();
    ed.editor.executeEdits(
      "playground",
      edits.map((edit) => {
        const a = model.getPositionAt(edit.start);
        const b = model.getPositionAt(edit.end);
        return {
          range: new ed.monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column),
          text: edit.text,
          forceMoveMarkers: true,
        };
      }),
    );
    ed.editor.pushUndoStop();
  }, []);

  const applyPropChanges = useCallback(
    (changes: PropChange[]): string | null => {
      if (changes.length === 0) return null;
      const r = applyChanges(source, changes);
      if (r.ok === false) return r.reason;
      commit(r.source);
      return null;
    },
    [source, commit],
  );

  const applyEdit = useCallback(
    (result: EditResult, select?: (edits: { start: number; end: number; text: string }[]) => Selection | null): string | null => {
      if (result.ok === false) return result.reason;
      const next = applyEdits(source, result.edits);
      commit(next, select ? select(result.edits) : undefined);
      return null;
    },
    [source, commit],
  );

  // A drag shows its result through a draft of the code, drawn once per animation frame.
  const previewRef = useRef<{ changes: PropChange[] | null; frame: number | null }>({ changes: null, frame: null });
  const preview = useCallback(
    (changes: PropChange[] | null) => {
      const p = previewRef.current;
      p.changes = changes;
      if (changes === null) {
        if (p.frame !== null) cancelAnimationFrame(p.frame);
        p.frame = null;
        setDraft(null);
        return;
      }
      if (p.frame !== null) return;
      p.frame = requestAnimationFrame(() => {
        p.frame = null;
        if (!p.changes) return;
        const r = applyChanges(source, p.changes);
        setDraft(r.ok === true ? r.source : null);
        if (r.ok === false) setHint(r.reason);
      });
    },
    [source],
  );

  const reorder = useCallback(
    (element: number, parent: number, before: number | null) => {
      const result = model.moveElement(element, parent, before);
      if (result.ok === false) return setHint(result.reason);
      const jsx = source.slice(element, model.element(element)!.end as number);
      const err = applyEdit(result, (edits) => {
        const at = insertedAt(edits, jsx.split("\n")[0]);
        return at === null ? null : { element: at, instance: 0 };
      });
      if (err) setHint(err);
    },
    [model, source, applyEdit],
  );

  /** Inserts a new layer into the selected container, next to the selected layer, or at the top level. */
  const insertLayer = ({ jsx, imports }: { jsx: string; imports: ImportSpec[] }) => {
    if (!editable || !drawn) return setHint("Fix the errors in the code first.");
    let parentEl: number | null = null;
    const layer = selectedLayer;
    const sourceOf = (l: Layer | null) => (l ? drawn.run.sourceOf(l)?.element ?? null : null);
    if (layer) {
      const name = model.elementName(sourceOf(layer) ?? -1);
      const isContainer = name === "Group" || name === "group" || childrenOf(layer).length > 0;
      parentEl = isContainer ? sourceOf(layer) : sourceOf(parentOf(layer));
    }
    if (parentEl === null) parentEl = sourceOf(drawn.run.roots[0] ?? null) ?? drawn.run.scene;
    const result = model.insertElement(parentEl, null, jsx, imports);
    const err = applyEdit(result, (edits) => {
      const at = insertedAt(edits, jsx);
      return at === null ? null : { element: at, instance: 0 };
    });
    if (err) setHint(err);
  };

  const removeSelected = useCallback(() => {
    if (!selection) return;
    const err = applyEdit(model.removeElement(selection.element));
    if (err) setHint(err);
    else setSelection(null);
  }, [selection, model, applyEdit]);

  // --- Keyboard ------------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      const ed = editorRef.current?.editor;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        ed?.trigger("playground", e.shiftKey ? "redo" : "undo", null);
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        ed?.trigger("playground", "redo", null);
        return;
      }
      if (e.key === "Escape") {
        if (!selectedLayer && focus !== null) return setFocus(null);
        return setSelection(null);
      }
      if (!selectedLayer || !drawn || !drawnInfo) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removeSelected();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const next = e.shiftKey ? parentOf(selectedLayer) : childrenOf(selectedLayer)[0];
        if (next) select(next);
        return;
      }
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      if (arrows[e.key] && editable) {
        e.preventDefault();
        const mode = moveMode(selectedLayer, drawn.run, drawnInfo.model);
        if (mode.kind !== "position" && mode.kind !== "absolute") {
          setHint(mode.kind === "locked" ? mode.reason : "In auto layout: drag it to reorder.");
          return;
        }
        const step = e.shiftKey ? 10 : 1;
        const err = applyPropChanges(planMove(mode, arrows[e.key][0] * step, arrows[e.key][1] * step));
        if (err) setHint(err);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedLayer, drawn, drawnInfo, editable, removeSelected, select, applyPropChanges]);

  // --- Code tabs -----------------------------------------------------------------------------
  const json = useMemo(
    () => (outcome.ok && draft === null ? JSON.stringify(toJSONDocument(outcome.result), null, 2) : null),
    [outcome, draft],
  );
  const nodeCode = useMemo(() => {
    if (outcome.ok === false || draft !== null) return null;
    try {
      return toNodeCode(source, {
        variant: nodeVariant,
        width: outcome.result.width,
        height: outcome.result.height,
        fonts: fontsOf(outcome.result.layers),
      });
    } catch {
      return null;
    }
  }, [outcome, draft, source, nodeVariant]);

  const reveal = (start: number, end: number) => {
    setTab("tsx");
    const ed = editorRef.current;
    const m = ed?.editor.getModel();
    if (!ed || !m) return;
    const a = m.getPositionAt(start);
    const b = m.getPositionAt(end);
    const range = new ed.monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column);
    setTimeout(() => {
      ed.editor.setSelection(range);
      ed.editor.revealRangeInCenter(range);
      ed.editor.focus();
    }, 0);
  };

  // --- Resizing the code panel ---------------------------------------------------------------
  const startResize = (e: React.PointerEvent) => {
    const startY = e.clientY;
    const startH = codeHeight;
    const move = (ev: PointerEvent) => setCodeHeight(Math.min(window.innerHeight * 0.7, Math.max(36, startH - (ev.clientY - startY))));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const firstError = outcome.ok === true ? null : outcome.diagnostics.find((d) => d.severity === "error");
  const sceneSize = run ? { w: run.width, h: run.height } : null;
  /** Where the size of what the canvas shows is written: the scene, or the pattern scene. */
  const setSceneSize = (key: "width" | "height", value: number) => {
    if (!baseRun) return;
    if (focusScene) {
      const owner = baseRun.sourceOf(focusScene.owner);
      if (!owner) return setHint("The layer of this pattern is not written in the code.");
      return setHint(applyPropChanges([{ element: owner.element, path: [...focusScene.path, "src", key], value }]));
    }
    setHint(applyPropChanges([{ element: baseRun.scene, path: [key], value }]));
  };

  /** Opens the scene of the pattern a layer is filled with, when it is one. */
  const openPattern = (layer: Layer): boolean => {
    const scene = baseRun?.patterns.find((p) => p.owner === layer);
    if (!scene || !baseRun) return false;
    const element = scene.roots[0] ? baseRun.sourceOf(scene.roots[0])?.element : undefined;
    if (element === undefined) {
      setHint("The layers of this pattern are not written in the code.");
      return true;
    }
    setSelection(null);
    setFocus(element);
    return true;
  };

  return (
    <>
      <div className={styles.narrow}>
        The playground needs a larger screen. Open this page on a computer to design images with LazyCanvas.
      </div>
      <div className={styles.root} style={{ gridTemplateRows: `auto minmax(0, 1fr) ${codeHeight}px` }}>
        <div className={styles.toolbar}>
          <div className={styles.toolGroup}>
            <div className={styles.menuWrap}>
              <button type="button" className={styles.button} onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
                New ▾
              </button>
              {menu && (
                <div className={styles.menu} onMouseLeave={() => setMenu(false)}>
                  <div className={styles.menuTitle}>Blank</div>
                  {SIZE_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      className={styles.menuItem}
                      onClick={() => {
                        setMenu(false);
                        commit(blankScene(p.width, p.height), null);
                      }}
                    >
                      {p.name}
                      <span className={styles.menuDetail}>
                        {p.width} × {p.height}
                      </span>
                    </button>
                  ))}
                  <div className={styles.menuTitle}>Templates</div>
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={styles.menuItem}
                      onClick={() => {
                        setMenu(false);
                        commit(t.source, null);
                      }}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className={styles.divider} />
            {Object.entries(NEW_LAYERS).map(([k, spec]) => (
              <button key={k} type="button" className={styles.button} onClick={() => insertLayer(spec)} title={`Add a ${k.toLowerCase()}`}>
                + {k}
              </button>
            ))}
            <select
              className={styles.button}
              value=""
              aria-label="Add a shape"
              onChange={(e) => e.target.value && insertLayer(NEW_SHAPES[e.target.value])}
            >
              <option value="">+ Shape…</option>
              {Object.keys(NEW_SHAPES).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.toolGroup}>
            {sceneSize && (
              <span className={styles.sceneSize}>
                <SizeInput
                  value={sceneSize.w}
                  label="Width"
                  onCommit={(v) => setSceneSize("width", v)}
                />
                ×
                <SizeInput
                  value={sceneSize.h}
                  label="Height"
                  onCommit={(v) => setSceneSize("height", v)}
                />
              </span>
            )}
            <button type="button" className={styles.button} onClick={() => editorRef.current?.editor.trigger("playground", "undo", null)} title="Undo (Ctrl+Z)">
              Undo
            </button>
            <button type="button" className={styles.button} onClick={() => editorRef.current?.editor.trigger("playground", "redo", null)} title="Redo (Ctrl+Shift+Z)">
              Redo
            </button>
            <ExportMenu
              source={source}
              adapter={adapter}
              name={componentName(model)}
              size={sceneSize}
              disabled={!(outcome.ok === true)}
            />
          </div>
        </div>

        <aside className={styles.left}>
          <div className={styles.panelTitle}>Layers</div>
          <LayersPanel
            run={drawn?.run ?? null}
            model={drawnInfo?.model ?? model}
            selected={selectedLayer}
            hovered={hovered}
            onSelect={select}
            onHover={setHovered}
          />
        </aside>

        <main className={styles.center}>
          {firstError && (
            <div className={styles.banner} role="alert">
              <strong>The code does not run:</strong> {firstError.message}{" "}
              <span className={styles.bannerNote}>The canvas shows the last version that did.</span>
            </div>
          )}
          {renderError && <div className={styles.banner}>Drawing failed: {renderError}</div>}
          {focusScene && (
            <div className={styles.breadcrumb}>
              <button type="button" className={styles.button} onClick={() => setFocus(null)} title="Back to the scene (Esc)">
                ← Scene
              </button>
              <span>
                Pattern tile · {focusScene.width} × {focusScene.height}
              </span>
              <span className={styles.breadcrumbNote}>It repeats across the layer it fills.</span>
            </div>
          )}
          {run && (
            <CanvasView
              width={run.width}
              height={run.height}
              onCanvas={setCanvasEl}
              drawn={drawn && drawnInfo ? { run: drawn.run, scene: drawn.scene, model: drawnInfo.model } : null}
              editable={editable}
              selected={selectedLayer}
              hovered={hovered}
              onSelect={select}
              onHover={setHovered}
              onPreview={preview}
              onCommit={(changes) => {
                const err = applyPropChanges(changes);
                if (err) setHint(err);
              }}
              onReorder={reorder}
              onHint={setHint}
              onOpenPattern={openPattern}
            />
          )}
          {hint && <div className={styles.hintToast}>{hint}</div>}
        </main>

        <aside className={styles.right}>
          <div className={styles.panelTitle}>Inspector</div>
          <Inspector
            layer={selectedLayer}
            run={drawn?.run ?? null}
            model={drawnInfo?.model ?? model}
            onChanges={applyPropChanges}
            proxied={adapter.proxiedUrls}
            onOpenPattern={(layer) => {
              openPattern(layer);
            }}
            onReveal={reveal}
            disabled={!editable}
          />
        </aside>

        <section className={styles.bottom}>
          <div className={styles.resizer} onPointerDown={startResize} title="Drag to resize" />
          <CodePanel
            tab={tab}
            onTab={setTab}
            source={source}
            onSourceChange={setSource}
            diagnostics={outcome.diagnostics}
            json={json}
            onApplyJSON={(text) => {
              if (outcome.ok === false) return "Fix the errors in the TSX first.";
              const r = applyJSONEdit(source, outcome.result, text);
              if (r.ok === false) return r.reason;
              commit(r.source);
              return null;
            }}
            nodeCode={nodeCode}
            nodeVariant={nodeVariant}
            onNodeVariant={setNodeVariant}
            onEditorReady={(editor, monaco) => {
              editorRef.current = { editor, monaco };
            }}
            theme={theme}
          />
        </section>
      </div>
    </>
  );
}

function SizeInput({ value, label, onCommit }: { value: number; label: string; onCommit(v: number): void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = (raw: string) => {
    setText(null);
    const n = Math.round(Number(raw));
    if (Number.isFinite(n) && n > 0 && n !== value) onCommit(n);
  };
  return (
    <input
      aria-label={label}
      className={styles.sizeInput}
      value={text ?? String(value)}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => text !== null && commit(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
    />
  );
}
