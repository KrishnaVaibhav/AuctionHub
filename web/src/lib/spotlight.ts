/**
 * Feeds the pointer position to the card under it as --mx/--my, so the
 * .card-hover spotlight in index.css follows the mouse. One listener for the
 * whole page; touch and pen are ignored.
 */
export function startSpotlight(): () => void {
  if (typeof window === "undefined" || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return () => {};
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const card = (e.target as Element | null)?.closest?.(".card-hover") as HTMLElement | null;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  document.addEventListener("pointermove", onMove, { passive: true });
  return () => document.removeEventListener("pointermove", onMove);
}
