import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { ModalPanel } from "./ModalPanel";

const ASPECTS: { label: string; ratio: number | null }[] = [
  { label: "Original", ratio: null },
  { label: "Square", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:4", ratio: 3 / 4 },
  { label: "16:9", ratio: 16 / 9 },
];

/**
 * Rotate and crop a photo before it uploads. Pick a shape, drag the frame to
 * choose what stays, and set its size; the result replaces the picked file
 * (still converted to WebP on upload).
 */
export function PhotoEditor({
  file,
  onDone,
  onCancel,
  initialRatio = null,
}: {
  file: File;
  onDone: (file: File) => void;
  onCancel: () => void;
  /** Shape to start with (null: the photo's own). */
  initialRatio?: number | null;
}) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState(0); // quarter turns clockwise
  const [ratio, setRatio] = useState<number | null>(initialRatio);
  const [size, setSize] = useState(1); // crop frame size, share of the largest that fits
  const [center, setCenter] = useState({ x: 0.5, y: 0.5 }); // frame centre, share of the rotated photo
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    let live = true;
    createImageBitmap(file).then(
      (b) => live && setBitmap(b),
      () => live && setError("This browser can't open this photo for editing. It will still upload as it is."),
    );
    return () => {
      live = false;
    };
  }, [file]);

  // The photo as turned: its width and height.
  const sideways = turns % 2 === 1;
  const W = bitmap ? (sideways ? bitmap.height : bitmap.width) : 1;
  const H = bitmap ? (sideways ? bitmap.width : bitmap.height) : 1;

  // The crop frame in photo pixels: the largest of the chosen shape that fits, scaled by `size`.
  const frame = useMemo(() => {
    const r = ratio ?? W / H;
    let w = W;
    let h = W / r;
    if (h > H) {
      h = H;
      w = H * r;
    }
    w *= size;
    h *= size;
    const x = Math.min(Math.max(center.x * W - w / 2, 0), W - w);
    const y = Math.min(Math.max(center.y * H - h / 2, 0), H - h);
    return { x, y, w, h };
  }, [ratio, size, center, W, H]);

  // Draw the turned photo (no crop) into `ctx` scaled by `scale`.
  const paint = (ctx: CanvasRenderingContext2D, scale: number) => {
    if (!bitmap) return;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(W / 2, H / 2);
    ctx.rotate((turns * Math.PI) / 2);
    ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    ctx.restore();
  };

  const preview = Math.min(1, 560 / Math.max(W, H)); // preview scale
  useEffect(() => {
    const c = canvas.current;
    if (!c || !bitmap) return;
    c.width = Math.round(W * preview);
    c.height = Math.round(H * preview);
    const ctx = c.getContext("2d");
    if (ctx) paint(ctx, preview);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- paint reads the same values listed here
  }, [bitmap, turns, W, H, preview]);

  async function done() {
    if (!bitmap) return onCancel();
    const out = document.createElement("canvas");
    out.width = Math.round(frame.w);
    out.height = Math.round(frame.h);
    const ctx = out.getContext("2d");
    if (!ctx) return onCancel();
    ctx.translate(-frame.x, -frame.y);
    paint(ctx, 1);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) return onCancel();
    onDone(new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }));
  }

  return (
    <ModalPanel onClose={onCancel} label="Edit photo" scrimClassName="flex items-center justify-center p-3" className="glass-thick w-full max-w-2xl animate-rise space-y-4 rounded-[28px] p-5">
      <h2 className="section-title">Edit photo</h2>
      {error ? (
        <p className="text-sm text-stone-600">{error}</p>
      ) : (
        <div className="flex justify-center">
          <div
            ref={stage}
            className="relative touch-none select-none"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY, cx: center.x, cy: center.y };
              (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const box = stage.current?.getBoundingClientRect();
              if (!box) return;
              setCenter({
                x: Math.min(1, Math.max(0, drag.current.cx + (e.clientX - drag.current.x) / box.width)),
                y: Math.min(1, Math.max(0, drag.current.cy + (e.clientY - drag.current.y) / box.height)),
              });
            }}
            onPointerUp={() => (drag.current = null)}
          >
            <canvas ref={canvas} className="block max-h-[60dvh] max-w-full rounded-xl" />
            {bitmap && (
              <div
                className="pointer-events-none absolute rounded-md border-2 border-snow shadow-[0_0_0_9999px_rgb(0_0_0/0.5)]"
                style={{ left: `${(frame.x / W) * 100}%`, top: `${(frame.y / H) * 100}%`, width: `${(frame.w / W) * 100}%`, height: `${(frame.h / H) * 100}%` }}
              />
            )}
          </div>
        </div>
      )}
      {!error && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-ghost h-10 w-10 p-0" onClick={() => setTurns((n) => (n + 3) % 4)} aria-label="Rotate left">
              <ArrowCounterClockwiseIcon size={18} weight="bold" aria-hidden="true" />
            </button>
            <button type="button" className="btn-ghost h-10 w-10 p-0" onClick={() => setTurns((n) => (n + 1) % 4)} aria-label="Rotate right">
              <ArrowClockwiseIcon size={18} weight="bold" aria-hidden="true" />
            </button>
            <span className="mx-1 h-6 w-px bg-stone-900/10 dark:bg-snow/10" aria-hidden="true" />
            {ASPECTS.map((a) => (
              <button
                key={a.label}
                type="button"
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${ratio === a.ratio ? "bg-ink text-snow dark:bg-snow dark:text-ink" : "bg-stone-900/[0.06] dark:bg-snow/10"}`}
                onClick={() => {
                  setRatio(a.ratio);
                  if (a.ratio == null) setSize(1);
                }}
                aria-pressed={ratio === a.ratio}
              >
                {a.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-3 text-sm">
            <span className="shrink-0 text-stone-600">Crop size</span>
            <input type="range" min={0.3} max={1} step={0.01} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full accent-brand-500" />
          </label>
          <p className="text-xs text-stone-500">Drag on the photo to move the frame.</p>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        {!error && (
          <button type="button" className="btn-primary" disabled={!bitmap} onClick={() => void done()}>
            Use photo
          </button>
        )}
      </div>
    </ModalPanel>
  );
}
