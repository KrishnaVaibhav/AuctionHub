import { attachGlass } from "./refraction";

/**
 * Every surface that is glass. Each one becomes a real lens: glisse's engine
 * (refraction.ts) bends the page behind its rim through a rounded bezel, in
 * Chromium with an SVG backdrop filter, and paints the lit rim iOS draws on
 * glass for its exact size and corners, in every browser. Blur is only a
 * light frost on top (see the glass utilities in index.css).
 */
export const GLASS_SELECTOR = ".glass, .glass-thick, .glass-clear, .segmented, .sheet, .toolbar, .btn-glass";

/**
 * Content cards are glass too, only while on screen or about to be: a lit rim
 * drawn for their shape and, for cards up to about a screen in size, the
 * bending lens. Bigger cards (long tables, lists) keep the rim and frost only:
 * a lens map that large costs more to build than it shows.
 */
export const CARD_SELECTOR = ".card, .group-list";

/** Largest card (in CSS px²) that gets a bending lens: about 900 × 700. */
export const CARD_LENS_AREA = 900 * 700;

const lensFits = (el: HTMLElement) => el.offsetWidth * el.offsetHeight <= CARD_LENS_AREA;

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

  // Cards bigger than about a screen get the lit rim only (see CARD_LENS_AREA).
  const lens = (el: HTMLElement) => {
    if (attached.has(el)) return;
    const card = !el.matches(selector) && el.matches(cards);
    attached.set(el, attachGlass(el, { rimOnly: card && !lensFits(el) }));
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
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  return () => {
    observer.disconnect();
    visible?.disconnect();
    for (const stop of attached.values()) stop();
    attached.clear();
    watched.clear();
  };
}
