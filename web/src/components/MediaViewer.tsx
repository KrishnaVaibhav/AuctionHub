import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaretLeftIcon, CaretRightIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon, XIcon } from "@phosphor-icons/react";
import { publicUrl } from "../lib/media";
import { useModal } from "../lib/useModal";
import { t } from "../lib/i18n";

export interface ViewerItem {
  path: string;
  kind: "image" | "video";
}

/**
 * Full-screen viewer for a lot's photos and videos: opens over the page on a
 * click, arrows / swipe / ← → keys step through, double-click or the zoom
 * button enlarges a photo (drag to look around), Escape or × closes.
 */
export function MediaViewer({ items, start, title, onClose }: { items: ViewerItem[]; start: number; title: string; onClose: () => void }) {
  const ref = useModal<HTMLDivElement>(onClose);
  const [index, setIndex] = useState(start);
  const [zoom, setZoom] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const swipe = useRef<number | null>(null);
  const item = items[index];
  const many = items.length > 1;

  const go = (dir: -1 | 1) => {
    setIndex((i) => (i + dir + items.length) % items.length);
    setZoom(false);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && many) go(-1);
      else if (e.key === "ArrowRight" && many) go(1);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go only reads stable setters
  }, [many]);

  if (!item) return null;
  const src = publicUrl("lot-media", item.path);
  const toggleZoom = () => {
    setZoom((z) => !z);
    setPan({ x: 0, y: 0 });
  };

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t("Photos of {title}", { title })}
      tabIndex={-1}
      className="fixed inset-0 z-[70] flex flex-col bg-black/95 text-snow outline-none"
    >
      <div className="flex items-center justify-between gap-3 p-3" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <p className="min-w-0 truncate text-sm font-medium">
          {title}
          {many && <span className="ml-2 text-snow/60 tabular-nums">{index + 1} / {items.length}</span>}
        </p>
        <div className="flex items-center gap-1">
          {item.kind === "image" && (
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-snow/10" onClick={toggleZoom} aria-label={zoom ? t("Zoom out") : t("Zoom in")}>
              {zoom ? <MagnifyingGlassMinusIcon size={22} aria-hidden="true" /> : <MagnifyingGlassPlusIcon size={22} aria-hidden="true" />}
            </button>
          )}
          <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-snow/10" onClick={onClose} aria-label={t("Close")}>
            <XIcon size={22} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Swipe and tap-outside for pointers; keyboard users have ← →, Escape and the buttons. */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div
        className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center overflow-hidden"
        onPointerDown={(e) => {
          if (zoom) drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
          else swipe.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (zoom && drag.current) setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y });
        }}
        onPointerUp={(e) => {
          drag.current = null;
          if (swipe.current != null && many) {
            const dx = e.clientX - swipe.current;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          }
          swipe.current = null;
        }}
        onClick={(e) => {
          // A tap on the dark area around the picture closes the viewer.
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {item.kind === "video" ? (
          <video key={src} src={src} controls autoPlay playsInline className="max-h-full max-w-full" />
        ) : (
          // Double-click zooms; the zoom button does the same from the keyboard.
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
          <img
            key={src}
            src={src}
            alt={title}
            draggable={false}
            onDoubleClick={toggleZoom}
            className={`max-h-full max-w-full select-none transition-transform duration-200 ${zoom ? "cursor-grab" : "cursor-zoom-in"}`}
            style={{ transform: zoom ? `translate(${pan.x}px, ${pan.y}px) scale(2.2)` : undefined }}
          />
        )}
        {many && (
          <>
            <button type="button" className="absolute left-2 flex h-12 w-12 items-center justify-center rounded-full bg-black/50 hover:bg-black/70" onClick={() => go(-1)} aria-label={t("Previous")}>
              <CaretLeftIcon size={24} weight="bold" aria-hidden="true" />
            </button>
            <button type="button" className="absolute right-2 flex h-12 w-12 items-center justify-center rounded-full bg-black/50 hover:bg-black/70" onClick={() => go(1)} aria-label={t("Next")}>
              <CaretRightIcon size={24} weight="bold" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
