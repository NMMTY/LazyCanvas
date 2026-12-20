"use client";

import Editor, { type Monaco, type OnMount } from "@monaco-editor/react";
import type { Diagnostic } from "@nmmty/editor-core";
import { useEffect, useRef, useState } from "react";
import styles from "./playground.module.scss";

export type CodeTab = "tsx" | "json" | "node";

let typesLoaded: Promise<void> | null = null;

/** Gives the editor the declarations of LazyCanvas, its React adapter and React, once. */
function loadTypes(monaco: Monaco) {
  typesLoaded ??= fetch("/playground/types")
    .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : Promise.reject(new Error(r.statusText))))
    .then((files) => {
      const ts = monaco.languages.typescript;
      for (const [file, text] of Object.entries(files)) ts.typescriptDefaults.addExtraLib(text, `file:///${file}`);
      ts.typescriptDefaults.setDiagnosticsOptions({
        noSemanticValidation: false,
        noSyntaxValidation: false,
        // "Cannot find module" for an import the playground does not offer: the analysis says it better.
        diagnosticCodesToIgnore: [2307, 2792],
      });
    })
    .catch(() => {
      typesLoaded = null;
    });
}

/** The Monaco editor instance. */
export type CodeEditor = Parameters<OnMount>[0];

interface CodePanelProps {
  tab: CodeTab;
  onTab(tab: CodeTab): void;
  source: string;
  onSourceChange(value: string): void;
  diagnostics: Diagnostic[];
  json: string | null;
  onApplyJSON(text: string): string | null;
  nodeCode: string | null;
  nodeVariant: "classic" | "jsx";
  onNodeVariant(variant: "classic" | "jsx"): void;
  onEditorReady(editor: CodeEditor, monaco: Monaco): void;
  theme: "dark" | "light";
}

const TS_URI = "file:///scene.tsx";

/**
 * The code of the scene: the TSX (the source of truth, editable), its JSON (editable, applied back
 * to the TSX) and the Node.js script (read only).
 */
export function CodePanel(props: CodePanelProps) {
  const { tab, onTab: setTab } = props;
  const [jsonDraft, setJsonDraft] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const editorRef = useRef<CodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);

  // Errors and warnings of the scene as squiggles in the TSX.
  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    monaco.editor.setModelMarkers(
      model,
      "lazycanvas",
      props.diagnostics
        .filter((d) => d.end <= model.getValueLength())
        .map((d) => {
          const start = model.getPositionAt(d.start);
          const end = model.getPositionAt(Math.max(d.end, d.start + 1));
          return {
            message: d.message,
            severity: d.severity === "error" ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
            startLineNumber: start.lineNumber,
            startColumn: start.column,
            endLineNumber: end.lineNumber,
            endColumn: end.column,
          };
        }),
    );
  }, [props.diagnostics]);

  const onMount: OnMount = (ed, monaco) => {
    editorRef.current = ed;
    monacoRef.current = monaco;
    // Offsets into the code are counted with \n line breaks, whatever the code was pasted with.
    ed.getModel()?.setEOL(monaco.editor.EndOfLineSequence.LF);
    const ts = monaco.languages.typescript;
    ts.typescriptDefaults.setCompilerOptions({
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      jsxImportSource: "react",
      allowNonTsExtensions: true,
      moduleResolution: ts.ModuleResolutionKind.NodeJs,
      esModuleInterop: true,
      skipLibCheck: true,
      strict: false,
    });
    // Until the types of the packages are in, only syntax errors and ours are shown.
    ts.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
    loadTypes(monaco);
    props.onEditorReady(ed, monaco);
  };

  const shownJson = jsonDraft ?? props.json ?? "";
  const text = tab === "tsx" ? props.source : tab === "json" ? shownJson : (props.nodeCode ?? "");

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const applyJson = () => {
    if (jsonDraft === null) return;
    const error = props.onApplyJSON(jsonDraft);
    setJsonError(error);
    if (!error) setJsonDraft(null);
  };

  return (
    <div className={styles.code}>
      <div className={styles.codeBar}>
        <div className={styles.tabs} role="tablist">
          {(
            [
              ["tsx", "TSX"],
              ["json", "JSON"],
              ["node", "Node.js"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? styles.tabActive : styles.tab}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={styles.codeActions}>
          {tab === "node" && (
            <div className={styles.segmented} role="radiogroup" aria-label="Node.js code style">
              {(["classic", "jsx"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={props.nodeVariant === v}
                  className={props.nodeVariant === v ? styles.segmentActive : styles.segment}
                  onClick={() => props.onNodeVariant(v)}
                >
                  {v === "classic" ? "Classic" : "JSX"}
                </button>
              ))}
            </div>
          )}
          {tab === "json" && jsonDraft !== null && (
            <>
              <button type="button" className={styles.button} onClick={() => { setJsonDraft(null); setJsonError(null); }}>
                Discard
              </button>
              <button type="button" className={styles.buttonPrimary} onClick={applyJson}>
                Apply JSON
              </button>
            </>
          )}
          {tab === "tsx" && (
            <button
              type="button"
              className={styles.button}
              onClick={() => editorRef.current?.getAction("editor.action.formatDocument")?.run()}
            >
              Format
            </button>
          )}
          <button type="button" className={styles.button} onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      {tab === "json" && jsonError && <div className={styles.codeError}>{jsonError}</div>}
      <div className={styles.codeBody}>
        {/* The TSX editor stays mounted: its undo history is the history of the scene. */}
        <div className={styles.editorSlot} style={{ display: tab === "tsx" ? "block" : "none" }}>
          <Editor
            path={TS_URI}
            defaultLanguage="typescript"
            value={props.source}
            theme={props.theme === "dark" ? "vs-dark" : "light"}
            onMount={onMount}
            onChange={(value) => value !== undefined && props.onSourceChange(value)}
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              tabSize: 2,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              fixedOverflowWidgets: true,
            }}
          />
        </div>
        {tab === "json" && (
          <Editor
            path="file:///scene.json"
            defaultLanguage="json"
            value={shownJson}
            theme={props.theme === "dark" ? "vs-dark" : "light"}
            onChange={(value) => {
              if (value === undefined) return;
              setJsonDraft(value === props.json ? null : value);
            }}
            options={{ minimap: { enabled: false }, fontSize: 13, tabSize: 2, automaticLayout: true }}
          />
        )}
        {tab === "node" && (
          <Editor
            path={`file:///render-${props.nodeVariant}.${props.nodeVariant === "jsx" ? "tsx" : "ts"}`}
            defaultLanguage="typescript"
            value={props.nodeCode ?? "// Fix the errors in the TSX first."}
            theme={props.theme === "dark" ? "vs-dark" : "light"}
            options={{ readOnly: true, minimap: { enabled: false }, fontSize: 13, automaticLayout: true }}
          />
        )}
      </div>
    </div>
  );
}
