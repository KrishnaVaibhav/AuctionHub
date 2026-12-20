import { useState } from "react";
import { CheckIcon, ShareNetworkIcon } from "@phosphor-icons/react";
import { t } from "../lib/i18n";

/** Share a link: the phone's share sheet where there is one, otherwise copy it. */
export function ShareButton({ title, url, className = "btn-ghost h-10 w-10 p-0" }: { title: string; url: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        // Closing the sheet is not a failure; anything else falls back to copying.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t("Copy this link"), url);
    }
  }

  return (
    <button type="button" className={className} onClick={() => void share()} aria-label={copied ? t("Link copied") : t("Share this lot")} title={copied ? t("Link copied") : t("Share this lot")}>
      <span key={copied ? "done" : "share"} className="icon-swap inline-flex">{copied ? <CheckIcon size={16} weight="bold" aria-hidden="true" /> : <ShareNetworkIcon size={16} weight="bold" aria-hidden="true" />}</span>
    </button>
  );
}
