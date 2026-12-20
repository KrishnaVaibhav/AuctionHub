import type { CSSProperties } from "react";
import { money } from "../lib/format";
import { minNextBid } from "../lib/bidding";
import type { Auction, Lot, LotMedia } from "../lib/types";
import { t } from "../lib/i18n";
import { LotBadge } from "./StatusBadge";
import { Countdown } from "./Countdown";
import { MediaThumb } from "./MediaThumb";

/**
 * One lot in the auction room's grid: photo, price, status, clock, leader and
 * a one-tap bid for the next step. Used by the room and by the live demos in
 * the user guide, so the guide always shows the card as it really is.
 * `data-demo` names let the guide's pointer find the parts.
 */
export function LotCard({
  lot: l,
  auction,
  cover,
  index = 0,
  leader,
  mine,
  biddable,
  busy,
  note,
  selected = false,
  onOpen,
  onBid,
}: {
  lot: Lot;
  auction: Pick<Auction, "status" | "settings">;
  cover?: LotMedia;
  index?: number;
  /** Who leads ("You", a name) or null. */
  leader: string | null | undefined;
  mine: boolean;
  biddable: boolean;
  busy: boolean;
  note?: { ok: boolean; text: string } | null;
  selected?: boolean;
  onOpen: () => void;
  onBid: () => void;
}) {
  return (
    // The whole card opens the lot (a stretched button); the bid button sits above it.
    <div style={{ "--i": Math.min(index, 8) } as CSSProperties} className={`card enter group relative flex gap-3 p-3 card-hover ${selected ? "ring-2 ring-brand-500" : ""}`}>
      <button type="button" onClick={onOpen} className="absolute inset-0 rounded-[inherit]" aria-label={t("Open lot #{n}: {title}", { n: l.position + 1, title: l.title })} />
      <div className="pointer-events-none h-20 w-20 shrink-0 overflow-hidden rounded-[6px] bg-stone-100">
        {cover ? (
          <MediaThumb media={cover} sizes="80px" className="h-full w-full transition duration-700 ease-[var(--ease-spring)] group-hover:scale-110" />
        ) : (
          <div className="flex h-full items-center justify-center font-mono text-xs text-stone-500">#{l.position + 1}</div>
        )}
      </div>
      <div className="pointer-events-none min-w-0 flex-1">
        <p className="line-clamp-1 text-sm font-semibold">
          <span className="mr-1 text-stone-500">#{l.position + 1}</span>
          {l.title}
        </p>
        <p data-demo="price" className="font-display text-lg font-extrabold tabular-nums">
          {money(l.current_bid ?? l.start_price, auction.settings)}
        </p>
        <div data-demo="status" className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <LotBadge status={l.status} />
          {l.status === "open" && auction.status === "live" && <Countdown endsAt={l.ends_at} />}
          {leader && <span className="truncate">{t(l.status === "sold" ? "Won by {name}" : "Leader: {name}", { name: leader })}</span>}
        </div>
        {biddable && (
          <div className="pointer-events-auto relative mt-2 flex flex-wrap items-center gap-2">
            {mine ? (
              <span data-demo="winning" className="chip bg-emerald-100 text-emerald-800">
                {t("You're winning")}
              </span>
            ) : (
              <button type="button" data-demo="bid" className="btn-accent px-3 py-1.5 text-xs" disabled={busy} onClick={onBid}>
                {busy ? t("Bidding...") : t("Bid {amount}", { amount: money(minNextBid(l, auction.settings), auction.settings) })}
              </button>
            )}
          </div>
        )}
        {note && (
          <p role="status" className={`mt-1 text-xs font-medium ${note.ok ? "text-emerald-700" : "text-red-600"}`}>
            {note.text}
          </p>
        )}
      </div>
    </div>
  );
}
