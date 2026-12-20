"use client";

import { useState } from "react";
import { type ImageFormat, type PlaygroundAdapter, download, exportImage } from "./adapter";
import styles from "./playground.module.scss";

const FORMATS: Array<{ id: ImageFormat; label: string; ext: string }> = [
  { id: "png", label: "PNG", ext: "png" },
  { id: "jpeg", label: "JPG", ext: "jpg" },
  { id: "webp", label: "WebP", ext: "webp" },
];

/** Downloads the image as PNG, JPG or WebP at 1×, 2× or 3× its size. */
export function ExportMenu({
  source,
  adapter,
  name,
  size,
  disabled,
}: {
  source: string;
  adapter: PlaygroundAdapter;
  name: string;
  size: { w: number; h: number } | null;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ImageFormat>("png");
  const [scale, setScale] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const blob = await exportImage(source, format, scale, adapter);
      const ext = FORMATS.find((f) => f.id === format)!.ext;
      download(blob, `${name}${scale > 1 ? `@${scale}x` : ""}.${ext}`);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.menuWrap}>
      <button
        type="button"
        className={styles.button}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        disabled={disabled}
        title={disabled ? "Fix the errors in the code first" : "Download the image"}
      >
        Export ▾
      </button>
      {open && (
        <div className={`${styles.menu} ${styles.menuRight} ${styles.exportMenu}`}>
          <div className={styles.menuTitle}>Format</div>
          <span className={styles.segmented}>
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={f.id === format ? styles.segmentActive : styles.segment}
                onClick={() => setFormat(f.id)}
              >
                {f.label}
              </button>
            ))}
          </span>
          <div className={styles.menuTitle}>Size</div>
          <span className={styles.segmented}>
            {[1, 2, 3].map((s) => (
              <button
                key={s}
                type="button"
                className={s === scale ? styles.segmentActive : styles.segment}
                onClick={() => setScale(s)}
              >
                {s}×
              </button>
            ))}
          </span>
          {size && (
            <div className={styles.menuDetail}>
              {size.w * scale} × {size.h * scale} px{format === "jpeg" ? ", on white" : ""}
            </div>
          )}
          {error && <div className={styles.inspectorError}>{error}</div>}
          <button type="button" className={styles.primaryButton} onClick={save} disabled={busy}>
            {busy ? "Drawing…" : "Download"}
          </button>
        </div>
      )}
    </div>
  );
}
