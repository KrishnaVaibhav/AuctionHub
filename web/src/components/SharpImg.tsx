import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { watchSharpness } from "../lib/sharpImage";

/**
 * A photo that paints its small copy first and moves to the full photo only
 * when it is on screen and the small copy would look soft (lib/sharpImage.ts).
 * `eager` is for the main photo of a page: it loads at high priority.
 */
export function SharpImg({
  thumb,
  full,
  eager = false,
  alt = "",
  ...rest
}: { thumb?: string | null; full: string; eager?: boolean } & Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "sizes">) {
  const first = thumb && thumb !== full ? thumb : full;
  const [shown, setShown] = useState({ first, src: first });
  // A different photo (gallery step, new lot): start again from its small copy.
  if (shown.first !== first) setShown({ first, src: first });
  const src = shown.first === first ? shown.src : first;
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (!img || src === full) return;
    return watchSharpness(img, full, () => setShown((s) => (s.first === first ? { first, src: full } : s)));
  }, [src, full, first]);

  return <img ref={ref} src={src} alt={alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async" {...rest} />;
}
