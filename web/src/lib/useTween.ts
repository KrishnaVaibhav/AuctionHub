import { useEffect, useRef, useState } from "react";

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A number that glides to its new value (ease-out, `ms` long) instead of
 * jumping: a new bid counts up on screen. Lands exactly on the value;
 * a new `key` (another lot) shows its value at once;
 * jumps straight there when the user prefers reduced motion.
 */
export function useTween(value: number, ms = 450, key?: string): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const frame = useRef(0);
  const lastKey = useRef(key);

  useEffect(() => {
    const start = from.current;
    // A different thing (another lot): show its value at once, don't glide from the last one.
    const switched = lastKey.current !== key;
    lastKey.current = key;
    if (start === value || switched || reduced()) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = p >= 1 ? value : start + (value - start) * eased;
      from.current = next;
      setShown(next);
      if (p < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [value, ms, key]);

  // On the render that switches lots, show the new value before the effect catches up.
  return key !== lastKey.current ? value : shown;
}
