import { Link } from "react-router";
import { usePageTitle } from "../lib/usePageTitle";
import { t } from "../lib/i18n";
import { Masthead } from "../components/Masthead";

export function NotFound() {
  usePageTitle(t("Page not found"));
  return (
    <Masthead
      center
      className="min-h-[70svh]"
      eyebrow={<span className="font-display text-[clamp(6rem,22vw,16rem)] leading-none font-extrabold tracking-[-0.06em] text-transparent [-webkit-text-stroke:2px_var(--color-brand-400)]">404</span>}
      title="Unsold. Page not found."
      sub="The link may be old, or the auction was removed."
    >
      <Link viewTransition to="/" className="btn-accent px-7 py-3.5 text-base">
        Back to auctions
      </Link>
    </Masthead>
  );
}
