/**
 * Progressive photos: a list shows the small copy first (fast, cheap), then,
 * only for photos that are on screen and would look soft at their real size,
 * the full photo is fetched in idle time, decoded off screen and swapped in
 * without a flash. Off-screen photos and photos already sharp enough never
 * download the full copy, so storage traffic stays low. Data Saver and 2G
 * connections keep the small copy.
 */

/** How much a photo is enlarged on screen: above ~1.1 it starts to look soft. */
export function upscale(box: { width: number; height: number }, natural: { width: number; height: number }, dpr: number, fit: string): number {
  if (!box.width || !box.height || !natural.width || !natural.height) return 0;
  const sx = (box.width * dpr) / natural.width;
  const sy = (box.height * dpr) / natural.height;
  // cover/fill: the photo is scaled until both sides fill the box (the larger factor).
  // contain/scale-down: it fits inside the box (the smaller factor).
  return fit === "contain" || fit === "scale-down" ? Math.min(sx, sy) : Math.max(sx, sy);
}

export const SOFT_ABOVE = 1.1;

type Conn = { saveData?: boolean; effectiveType?: string };
function frugal(): boolean {
  const c = (navigator as Navigator & { connection?: Conn }).connection;
  return Boolean(c?.saveData) || c?.effectiveType === "slow-2g" || c?.effectiveType === "2g";
}

// Safari has no requestIdleCallback: a short timeout stands in.
const idle = (fn: () => void) => (typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 300));

// One observer of each kind for the whole page, however many photos.
const visible = new Set<Element>();
const checks = new Map<Element, () => void>();
let io: IntersectionObserver | null = null;
let ro: ResizeObserver | null = null;
function observers() {
  io ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) visible.add(e.target);
        else visible.delete(e.target);
        if (e.isIntersecting) checks.get(e.target)?.();
      }
    },
    { rootMargin: "200px" },
  );
  ro ??= new ResizeObserver((entries) => entries.forEach((e) => checks.get(e.target)?.()));
  return { io, ro };
}

/**
 * Watch an <img> that shows a small copy and call `upgrade` once the full
 * photo at `full` is downloaded and decoded, if (and when) it is needed.
 * Returns a cleanup function.
 */
export function watchSharpness(img: HTMLImageElement, full: string, upgrade: () => void): () => void {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined" || frugal()) return () => {};
  let done = false;
  let alive = true;

  const check = () => {
    if (done || !alive || !visible.has(img) || !img.complete || !img.naturalWidth) return;
    const r = img.getBoundingClientRect();
    const factor = upscale(r, { width: img.naturalWidth, height: img.naturalHeight }, Math.min(window.devicePixelRatio || 1, 3), getComputedStyle(img).objectFit);
    if (factor <= SOFT_ABOVE) return;
    done = true;
    idle(() => {
      if (!alive) return;
      const pre = new Image();
      pre.decoding = "async";
      pre.src = full;
      // Swap only once the full photo can paint at once; on failure keep the small copy.
      pre.decode().then(
        () => alive && upgrade(),
        () => {
          done = false;
        },
      );
    });
  };

  const { io, ro } = observers();
  checks.set(img, check);
  io.observe(img);
  ro.observe(img);
  img.addEventListener("load", check);
  return () => {
    alive = false;
    checks.delete(img);
    visible.delete(img);
    io.unobserve(img);
    ro.unobserve(img);
    img.removeEventListener("load", check);
  };
}
