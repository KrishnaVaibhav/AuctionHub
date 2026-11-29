import { useState } from "react";
import { ArrowsOutIcon, CameraIcon } from "@phosphor-icons/react";
import { MediaViewer } from "./MediaViewer";
import { t } from "../lib/i18n";
import { photoSrcSet, publicUrl, thumbUrl } from "../lib/media";
import type { LotMedia } from "../lib/types";
import { MediaThumb } from "./MediaThumb";

export function LotGallery({ items, title }: { items: LotMedia[]; title: string }) {
  const [index, setIndex] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  if (items.length === 0) {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-[28px] bg-stone-900/[0.04] text-sm text-stone-500">
        <CameraIcon size={28} aria-hidden="true" />
        No photos
      </div>
    );
  }
  const current = items[Math.min(index, items.length - 1)];
  const src = publicUrl("lot-media", current.path);

  return (
    <div className="space-y-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-stone-100">
        {current.kind === "video" ? (
          <video key={src} src={src} controls playsInline preload="metadata" className="h-full w-full bg-black object-contain" />
        ) : (
          <button type="button" className="h-full w-full cursor-zoom-in" onClick={() => setViewing(Math.min(index, items.length - 1))} aria-label={t("View full screen")}>
            <img
              src={src}
              srcSet={photoSrcSet(src, current.thumb_path ? thumbUrl(current) : null)}
              sizes="(min-width: 768px) 50vw, 100vw"
              alt={title}
              decoding="async"
              fetchPriority="high"
              className="h-full w-full object-contain"
            />
          </button>
        )}
        <button
          type="button"
          className="glass-clear absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full text-stone-900"
          onClick={() => setViewing(Math.min(index, items.length - 1))}
          aria-label={t("View full screen")}
        >
          <ArrowsOutIcon size={18} weight="bold" aria-hidden="true" />
        </button>
        {items.length > 1 && (
          <span className="glass-clear chip absolute top-3 right-3 px-3 py-1 text-stone-900 tabular-nums" aria-hidden="true">
            {Math.min(index, items.length - 1) + 1} / {items.length}
          </span>
        )}
      </div>
      {items.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {items.map((m, i) => (
            <button
              key={m.id}
              onClick={() => setIndex(i)}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${i === index ? "border-brand-500" : "border-transparent opacity-70 hover:opacity-100"}`}
            >
              <MediaThumb media={m} sizes="64px" className="h-full w-full" />
            </button>
          ))}
        </div>
      )}
      {viewing != null && <MediaViewer items={items} start={viewing} title={title} onClose={() => setViewing(null)} />}
    </div>
  );
}
