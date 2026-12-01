import { GavelIcon, ShareNetworkIcon, TrophyIcon } from "@phosphor-icons/react";
import { shareCard } from "../lib/shareCard";
import { t } from "../lib/i18n";
import { EmptyState } from "../components/EmptyState";

const tr = t;
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase, errorMessage } from "../lib/supabase";
import { money } from "../lib/format";
import { useProfileNames } from "../lib/profiles";
import type { LotStatus, AuctionStatus } from "../lib/types";
import { LotBadge } from "../components/StatusBadge";
import { Countdown } from "../components/Countdown";
import { DealChat } from "../components/DealChat";
import { WatchingList } from "../components/WatchingList";
import { RateTrade } from "../components/RateTrade";
import { useAuth } from "../lib/auth";
import { usePageTitle } from "../lib/usePageTitle";
import { Masthead } from "../components/Masthead";

interface MyLot {
  lot_id: string;
  auction_id: string;
  auction_title: string;
  auction_status: AuctionStatus;
  currency: string;
  host_id: string;
  title: string;
  status: LotStatus;
  current_bid: number;
  my_top_bid: number;
  my_max: number | null;
  is_leader: boolean;
  ends_at: string | null;
  last_bid_at: string;
  host_email: string | null;
  host_phone: string | null;
  host_note: string | null;
}

type Tab = "active" | "won" | "lost" | "watching";

export function MyActivity() {
  usePageTitle(t("My bids"));
  const [rows, setRows] = useState<MyLot[]>([]);
  const [tab, setTab] = useState<Tab>("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hosts = useProfileNames(rows.map((r) => r.host_id));
  const { session } = useAuth();
  const [deal, setDeal] = useState<MyLot | null>(null);

  // Winning and outbid change while you look: refresh every 20 seconds while
  // the page is in view, and as soon as you come back to it.
  useEffect(() => {
    let alive = true;
    const load = () =>
      void supabase.rpc("my_lots").then(({ data, error }) => {
        if (!alive) return;
        setError(error ? errorMessage(error) : null);
        if (!error) setRows((data as MyLot[] | null) ?? []);
        setLoading(false);
      });
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 20_000);
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  const active = rows.filter((r) => r.status === "open" || r.status === "pending");
  const won = rows.filter((r) => r.status === "sold" && r.is_leader);
  const lost = rows.filter((r) => !(r.status === "open" || r.status === "pending") && !(r.status === "sold" && r.is_leader));
  const lists: Record<Tab, MyLot[]> = { active, won, lost, watching: [] };
  const spent = won.reduce((n, r) => n + Number(r.current_bid), 0);
  const winningNow = active.filter((r) => r.is_leader).length;

  return (
    <div className="space-y-6">
      <Masthead eyebrow={t("Your paddle")} title={t("My bids & wins")} sub={t("Everything you've bid on, what you're winning, and what you've won.")}>
        <div className="grid max-w-3xl grid-cols-3 gap-3">
          <Stat label={t("Winning now")} value={`${winningNow} / ${active.length}`} accent />
          <Stat label={t("Won")} value={String(won.length)} />
          <Stat label={t("Won total")} value={won.length ? money(spent, { currency: won[0].currency }) : "-"} />
        </div>
      </Masthead>

      <div className="glass segmented scrollbar-none sticky top-[4.75rem] z-20 max-w-full overflow-x-auto">
        {(["active", "won", "lost", "watching"] as Tab[]).map((t) => (
          <button key={t} className={`tab ${tab === t ? "tab-active" : ""}`} onClick={() => setTab(t)}>
            {tr(t === "active" ? "Active" : t === "won" ? "Won" : t === "lost" ? "Not won" : "Watching")}
            {t !== "watching" && <span className="ml-1.5 text-xs text-stone-500">{lists[t].length}</span>}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && <div className="h-40 skeleton rounded-2xl" />}

      <div key={tab} className="animate-tab space-y-6">
      {tab === "watching" && session && <WatchingList userId={session.user.id} />}

      {tab !== "watching" && !loading && lists[tab].length === 0 && (
        <EmptyState
          icon={tab === "won" ? TrophyIcon : GavelIcon}
          title={t(tab === "won" ? "No wins yet" : tab === "active" ? "No active bids" : "Nothing here")}
          action={
            <Link viewTransition to="/" className="btn-primary">
              {t("Find an auction")}
            </Link>
          }
        />
      )}

      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3 3xl:grid-cols-4">
        {lists[tab].map((r) => {
          const cur = { currency: r.currency };
          return (
            <div key={r.lot_id} className="card animate-rise p-4 card-hover">
              <Link viewTransition to={`/a/${r.auction_id}?lot=${r.lot_id}`} className="block">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-xs text-stone-500">{r.auction_title}</p>
                  <p className="truncate font-semibold">{r.title}</p>
                </div>
                {r.status === "open" ? (
                  <span className={`chip ${r.is_leader ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
                    {t(r.is_leader ? "Winning" : "Outbid")}
                  </span>
                ) : r.status === "sold" && r.is_leader ? (
                  <span className="chip bg-brand-400 text-ink">{t("You won")}</span>
                ) : (
                  <LotBadge status={r.status} />
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <p className="text-[11px] text-stone-500 uppercase">{t(r.status === "sold" ? "Final" : "Current")}</p>
                  <p className="font-bold tabular-nums">{money(r.current_bid, cur)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-stone-500 uppercase">{t("Your top bid")}</p>
                  <p className="font-medium tabular-nums">{money(r.my_top_bid, cur)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-stone-500 uppercase">{t(r.status === "open" ? "Ends in" : "Auto-bid max")}</p>
                  <p className="font-medium tabular-nums">
                    {r.status === "open" && r.auction_status === "live" ? <Countdown endsAt={r.ends_at} /> : r.my_max ? money(r.my_max, cur) : "-"}
                  </p>
                </div>
              </div>
              {r.status === "open" && r.auction_status === "live" && !r.is_leader && (
                <p className="mt-3 text-sm font-semibold text-red-600">{t("Bid again")} &rarr;</p>
              )}
              </Link>
              {r.status === "sold" && r.is_leader && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-700">
                  <span className="min-w-0 flex-1">
                    Arrange payment and delivery with {hosts.get(r.host_id) ?? "the host"}.
                    {(r.host_email || r.host_phone) && (
                      <span className="block font-medium">{[r.host_email, r.host_phone, r.host_note].filter(Boolean).join(" · ")}</span>
                    )}
                  </span>
                  <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => setDeal(r)}>
                    Message host
                  </button>
                </div>
              )}
              {r.status === "sold" && r.is_leader && session && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <RateTrade lotId={r.lot_id} userId={session.user.id} label="seller" />
                  <button
                    className="btn-ghost px-3 py-1.5 text-xs"
                    onClick={() => void shareCard({ eyebrow: "I won", headline: r.title, big: money(r.current_bid, cur), footer: r.auction_title }, "auctionhub-win.png")}
                  >
                    <ShareNetworkIcon size={14} weight="bold" aria-hidden="true" /> {t("Share")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      </div>
      {deal && session && (
        <DealChat lotId={deal.lot_id} lotTitle={deal.title} userId={session.user.id} otherName={hosts.get(deal.host_id) ?? "the host"} onClose={() => setDeal(null)} />
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${accent ? "bg-stone-900 text-white" : "card"}`}>
      <p className={`text-[11px] font-semibold tracking-wider uppercase ${accent ? "text-stone-400" : "text-stone-500"}`}>{label}</p>
      <p className="mt-1 truncate font-display text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
    </div>
  );
}
