import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { t } from "../lib/i18n";

interface Zone {
  el: HTMLElement | null;
  hovered: boolean;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}

// Every upload area on the page, so a paste can find the right one.
const zones = new Set<Zone>();

/**
 * Pasted files (a copied photo or screenshot) go to the upload area under the
 * pointer, else the one holding keyboard focus, else the only one on the page.
 */
function onPaste(e: ClipboardEvent) {
  const files = Array.from(e.clipboardData?.files ?? []);
  if (!files.length) return;
  const open = [...zones].filter((z) => !z.disabled);
  const target =
    open.find((z) => z.hovered) ?? open.find((z) => z.el?.contains(document.activeElement)) ?? (open.length === 1 ? open[0] : undefined);
  if (!target) return;
  e.preventDefault();
  target.onFiles(files);
}

/**
 * Wraps an upload area so files can also be dragged onto it from the desktop
 * or another window, or pasted (Ctrl+V / ⌘V). While files hover over it, it
 * lights up and says what a drop will do. `onFiles` gets the files; filtering
 * by type is up to the caller (see mediaFiles in lib/media.ts).
 */
export function DropZone({
  onFiles,
  disabled = false,
  label,
  className = "",
  children,
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  /** What a drop does, e.g. "Drop photos or videos to add them". */
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  // dragenter/dragleave fire for every child: count them so the highlight doesn't flicker.
  const depth = useRef(0);
  const el = useRef<HTMLDivElement>(null);
  const zone = useRef<Zone>({ el: null, hovered: false, disabled, onFiles });
  zone.current.disabled = disabled;
  zone.current.onFiles = onFiles;
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  useEffect(() => {
    const z = zone.current;
    z.el = el.current;
    if (!zones.size) document.addEventListener("paste", onPaste);
    zones.add(z);
    return () => {
      zones.delete(z);
      if (!zones.size) document.removeEventListener("paste", onPaste);
    };
  }, []);

  return (
    <div
      ref={el}
      className={`relative rounded-2xl transition ${over ? "ring-2 ring-brand-500 ring-offset-2 ring-offset-transparent" : ""} ${className}`}
      onPointerEnter={() => (zone.current.hovered = true)}
      onPointerLeave={() => (zone.current.hovered = false)}
      onDragEnter={(e) => {
        if (disabled || !hasFiles(e)) return;
        e.preventDefault();
        depth.current += 1;
        setOver(true);
      }}
      onDragOver={(e) => {
        if (disabled || !hasFiles(e)) return;
        // Required, or the browser opens the file instead of dropping it here.
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        if (disabled || !hasFiles(e)) return;
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFiles(files);
      }}
    >
      {children}
      {over && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-brand-50/90 text-sm font-semibold text-brand-800 dark:bg-ink/85 dark:text-brand-300">
          {label ?? t("Drop files to upload")}
        </div>
      )}
    </div>
  );
}
