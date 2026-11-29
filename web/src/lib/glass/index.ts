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
 * Content cards are glass too: a lit rim drawn for their shape, but no
 * bending lens (dozens of filters would slow scrolling), and only while on
 * screen or about to be. Similar sizes share one rim (see paintRim's step).
 */
export const CARD_SELECTOR = ".card, .group-list";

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

  // Cards get the lit rim only: a bending lens on each of dozens of cards costs
  // more rendering than it adds over the soft page wash.
  const lens = (el: HTMLElement) => {
    if (!attached.has(el)) attached.set(el, attachGlass(el, { rimOnly: !el.matches(selector) && el.matches(cards) }));
  };
  const release = (el: HTMLElement) => {
    attached.get(el)?.();
    attached.delete(el);
  };

  // Cards: attach while within 300px of the viewport, release once well off it.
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
          { rootMargin: "300px 0px" },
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
