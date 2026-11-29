import { fitBackdropLens } from "./lens";
import { attachGlass, GLASS, refractsBackdrop } from "./refraction";

/**
 * Every surface that is glass. Each one becomes a real lens: glisse's engine
 * (refraction.ts) bends the page behind its rim through a rounded bezel, in
 * Chromium with an SVG backdrop filter, and paints the lit rim iOS draws on
 * glass for its exact size and corners, in every browser. Blur is only a
 * light frost on top (see the glass utilities in index.css).
 */
export const GLASS_SELECTOR = ".glass, .glass-thick, .glass-clear, .segmented, .sheet, .toolbar, .btn-glass";

/**
 * Content cards are glass too: frosted in CSS, plus a lit rim drawn for their
 * shape while on screen or about to be. The bending lens only on the card under
 * a mouse (see installCardHover): measured, an SVG backdrop lens kept on even
 * one small card drops scrolling to a stutter (64 slow frames against 3 with
 * frost alone). Similar sizes share one rim (paintRim's step).
 */
export const CARD_SELECTOR = ".card, .group-list";

/** Largest card (CSS px²) that bends on hover: a bigger lens map costs a visible pause to build. */
const HOVER_LENS_AREA = 1100 * 800;

/**
 * Computers with a mouse: the card under the pointer lights up like glass
 * catching a lamp (a glare that follows the pointer, data-lens; see the card
 * utility in index.css) and, in Chromium, becomes a full lens (the page behind
 * its edge bends). Never while the page scrolls: it drops at once and comes
 * back on the next mouse move, so scrolling stays smooth. Lens maps are cached
 * per size, so hovering back costs nothing.
 */
function installCardHover(cards: string): () => void {
  if (typeof matchMedia === "undefined") return () => {};
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return () => {};
  if (matchMedia("(prefers-reduced-transparency: reduce)").matches) return () => {};
  const bends = refractsBackdrop();
  let active: HTMLElement | null = null;
  let scrollingUntil = 0;
  let frame = 0;
  let px = 0;
  let py = 0;
  const clear = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!active) return;
    active.style.removeProperty("--lg-filter");
    active.style.removeProperty("--mx");
    active.style.removeProperty("--my");
    active.removeAttribute("data-lens");
    active = null;
  };
  // The glare follows the pointer, once per frame at most.
  const follow = () => {
    frame = 0;
    if (!active) return;
    const box = active.getBoundingClientRect();
    active.style.setProperty("--mx", `${Math.round(px - box.left)}px`);
    active.style.setProperty("--my", `${Math.round(py - box.top)}px`);
  };
  const over = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    px = event.clientX;
    py = event.clientY;
    const card = event.target instanceof Element ? event.target.closest<HTMLElement>(cards) : null;
    if (card !== active) {
      clear();
      if (!card || performance.now() < scrollingUntil) return;
      active = card;
      card.setAttribute("data-lens", "");
      if (bends && card.offsetWidth * card.offsetHeight <= HOVER_LENS_AREA) fitBackdropLens(card, GLASS);
    }
    if (!frame) frame = requestAnimationFrame(follow);
  };
  const scrolled = () => {
    scrollingUntil = performance.now() + 150;
    clear();
  };
  const root = document.documentElement;
  document.addEventListener("pointerover", over, { passive: true });
  document.addEventListener("pointermove", over, { passive: true });
  window.addEventListener("scroll", scrolled, { passive: true, capture: true });
  root.addEventListener("pointerleave", clear);
  return () => {
    clear();
    document.removeEventListener("pointerover", over);
    document.removeEventListener("pointermove", over);
    window.removeEventListener("scroll", scrolled, { capture: true });
    root.removeEventListener("pointerleave", clear);
  };
}

/**
 * Watches the page and turns every element matching the selectors into a lens
 * as it appears, and lets it go when it leaves or loses its glass class. Call
 * once at startup. Returns a function that stops it all.
 */
export function installGlass(selector = GLASS_SELECTOR, cards = CARD_SELECTOR): () => void {
  if (typeof document === "undefined") return () => {};
  const attached = new Map<HTMLElement, () => void>();
  const watched = new Set<HTMLElement>();
  const all = `${selector}, ${cards}`;

  // Cards get the lit rim only (see CARD_SELECTOR).
  const lens = (el: HTMLElement) => {
    if (!attached.has(el)) attached.set(el, attachGlass(el, { rimOnly: !el.matches(selector) && el.matches(cards) }));
  };
  const release = (el: HTMLElement) => {
    attached.get(el)?.();
    attached.delete(el);
  };

  // Cards: attach while within 150px of the viewport, release once well off it.
  const visible =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              const el = e.target as HTMLElement;
              if (e.isIntersecting) lens(el);
              else release(el);
            }
          },
          { rootMargin: "150px 0px" },
        );

  const add = (el: Element) => {
    if (!(el instanceof HTMLElement)) return;
    if (el.matches(selector)) lens(el);
    else if (el.matches(cards) && !watched.has(el)) {
      watched.add(el);
      if (visible) visible.observe(el);
      else lens(el);
    }
  };
  const scan = (root: Element) => {
    if (root.matches(all)) add(root);
    root.querySelectorAll(all).forEach(add);
  };
  const prune = () => {
    for (const [el] of attached) {
      if (el.isConnected && el.matches(all)) continue;
      release(el);
    }
    for (const el of watched) {
      if (el.isConnected && el.matches(cards)) continue;
      visible?.unobserve(el);
      watched.delete(el);
      release(el);
    }
  };

  const observer = new MutationObserver((records) => {
    let gone = false;
    for (const record of records) {
      if (record.type === "attributes") {
        const el = record.target as Element;
        if (el.matches(all)) add(el);
        else if (attached.has(el as HTMLElement) || watched.has(el as HTMLElement)) gone = true;
        continue;
      }
      record.addedNodes.forEach((node) => node instanceof Element && scan(node));
      if (record.removedNodes.length) gone = true;
    }
    if (gone) prune();
  });

  scan(document.body);
  const stopHover = installCardHover(cards);
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  return () => {
    observer.disconnect();
    visible?.disconnect();
    stopHover();
    for (const stop of attached.values()) stop();
    attached.clear();
    watched.clear();
  };
}
