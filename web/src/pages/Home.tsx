import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowRightIcon, CalendarBlankIcon, ChatCircleIcon, GavelIcon, LightningIcon, MagnifyingGlassIcon, TimerIcon } from "@phosphor-icons/react";
import { supabase, errorMessage } from "../lib/supabase";
import type { Auction, AuctionSettings, AuctionStatus } from "../lib/types";
import { AuctionBadge } from "../components/StatusBadge";
import { Countdown } from "../components/Countdown";
import { dateTime, money } from "../lib/format";
import { CATEGORIES, categoryLabel } from "../lib/categories";
import { CategoryIcon } from "../components/CategoryIcon";
import { t } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { TIER_STYLE, tierRank, useHostTiers, type Tier } from "../lib/hostTiers";
import { EventBanner, MysteryDrop, RemindButton, TopGuessers, useActiveEvent, useMyReminders } from "../components/HomeExtras";
import { photoSrcSet } from "../lib/media";

const tr = t;

// The story chapters only load for signed-out visitors (they bring GSAP).
const Landing = lazy(() => import("../components/landing/Landing"));

/** Cover photos of public auctions, live ones first, for the hero and the story. */
function useShowcase(): string[] {
  const [covers, setCovers] = useState<string[]>([]);
  useEffect(() => {
    void supabase
      .from("auctions")
      .select("cover_url, status")
      .eq("visibility", "public")
      .not("cover_url", "is", null)
      .in("status", ["live", "paused", "scheduled", "ended"])
      .order("starts_at", { ascending: false, nullsFirst: false })
      .limit(12)
      .then(({ data }) => {
        const rank = (st: string) => (st === "live" ? 0 : st === "scheduled" ? 1 : 2);
        const rows = ((data as { cover_url: string; status: string }[] | null) ?? []).sort((a, b) => rank(a.status) - rank(b.status));
        setCovers([...new Set(rows.map((r) => r.cover_url))]);
      });
  }, []);
  return covers;
}

/** Hero backdrop: a slow-drifting mosaic of real covers under a dark radial wash; ink with amber stripes when there are none. */
function HeroBackdrop({ covers }: { covers: string[] }) {
  const tiles = covers.slice(0, 6);
  return (
    <div className="absolute inset-0 -z-10" aria-hidden="true">
      {tiles.length ? (
        <div className="hero-drift grid h-full w-full grid-cols-3 gap-1 opacity-60">
          {tiles.map((src, i) => (
            <div key={src + i} className="bg-cover bg-center grayscale-[30%] contrast-125" style={{ backgroundImage: `url("${src}")` }} />
          ))}
        </div>
      ) : (
        <div className="hero-fallback h-full w-full" />
      )}
      <div
        className={`absolute inset-0 ${
          tiles.length
            ? "bg-[linear-gradient(100deg,rgb(11_12_15/0.96)_20%,rgb(11_12_15/0.8)_55%,rgb(11_12_15/0.62))]"
            : "bg-[radial-gradient(ellipse_70%_65%_at_50%_45%,rgb(11_12_15/0.1),rgb(11_12_15/0.6))]"
        }`}
      />
    </div>
  );
}

type Row = Auction & { lots: { count: number }[] };
type Tab = "live" | "upcoming" | "ended";

const PAGE = 24;
const tabStatuses: Record<Tab, AuctionStatus[]> = {
  live: ["live", "paused"],
  upcoming: ["scheduled"],
  ended: ["ended"],
};

export function Home() {
  const [tab, setTab] = useState<Tab>("live");
  const [rows, setRows] = useState<Row[]>([]);
  const [counts, setCounts] = useState<Record<Tab, number>>({ live: 0, upcoming: 0, ended: 0 });
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [eventTag, setEventTag] = useState<string | null>(null);
  const activeEvent = useActiveEvent();
  const { session } = useAuth();
  const [reminders, setReminders] = useMyReminders(Boolean(session));
  const covers = useShowcase();

  // Tab counts (cheap HEAD requests).
  useEffect(() => {
    void Promise.all(
      (Object.keys(tabStatuses) as Tab[]).map(async (t) => {
        const { count } = await supabase.from("auctions").select("id", { count: "exact", head: true }).eq("visibility", "public").in("status", tabStatuses[t]);
        return [t, count ?? 0] as const;
      }),
    ).then((pairs) => {
      const next = Object.fromEntries(pairs) as Record<Tab, number>;
      setCounts(next);
      if (next.live === 0 && next.upcoming > 0) setTab("upcoming");
    });
  }, []);

  // Only the latest search, tab or filter may fill the list: a slower, older answer is dropped.
  const loadSeq = useRef(0);
  async function load(reset: boolean) {
    const seq = ++loadSeq.current;
    setLoading(true);
    const from = reset ? 0 : rows.length;
    let q = supabase
      .from("auctions")
      .select("*, lots(count)")
      .eq("visibility", "public")
      .in("status", tabStatuses[tab])
      .order(tab === "upcoming" ? "starts_at" : "ends_at", { ascending: tab !== "ended", nullsFirst: false })
      .range(from, from + PAGE - 1);
    if (query.trim()) q = q.ilike("title", `%${query.trim().replace(/[%_]/g, "")}%`);
    if (cat === "league") q = q.eq("mode", "league");
    else if (cat) q = q.eq("category", cat);
    if (eventTag) q = q.contains("tags", [eventTag]);
    const { data, error } = await q;
    if (seq !== loadSeq.current) return;
    setError(error ? errorMessage(error) : null);
    const page = (data as Row[] | null) ?? [];
    setRows((prev) => (reset ? page : [...prev, ...page]));
    setHasMore(page.length === PAGE);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(() => void load(true), query ? 250 : 0);
    return () => clearTimeout(t);
  }, [tab, query, cat, eventTag]);

  // Better-rated, busier hosts float up among live auctions.
  const tiers = useHostTiers(rows.map((r) => r.host_id));
  const ordered = useMemo(
    () => (tab === "live" ? [...rows].sort((a, b) => tierRank(tiers.get(b.host_id)) - tierRank(tiers.get(a.host_id))) : rows),
    [rows, tiers, tab],
  );
  const featured = useMemo(() => (tab === "live" && !query && !cat && !eventTag ? ordered[0] : undefined), [ordered, tab, query, cat, eventTag]);
  const rest = featured ? ordered.slice(1) : ordered;

  function browse() {
    setTab(counts.live === 0 && counts.upcoming > 0 ? "upcoming" : "live");
    document.getElementById("browse")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-10">
      {/* Hero: a catalogue cover over a wash of real auction photos. Dark in both themes. */}
      <section className="aurora band relative isolate overflow-hidden rounded-[28px] bg-ink text-snow">
        <HeroBackdrop covers={covers} />
        {/* Split on wide screens: the pitch on the left, the auction on the block hanging on the right. */}
        <div
          className={`relative grid items-center gap-12 px-6 sm:px-10 lg:px-14 ${featured ? "md:grid-cols-[1.1fr_1fr]" : ""} ${
            session ? "min-h-[min(52svh,32rem)] py-14 sm:py-16" : "min-h-[min(78svh,50rem)] py-16 sm:py-24"
          }`}
        >
          <div className="max-w-3xl">
          <h1 className="hero-title enter font-display text-[clamp(2.4rem,4.6vw,4.9rem)] leading-[1.04] font-extrabold tracking-tight text-balance" style={{ ["--i" as string]: 0 }}>
            {t("Bid live. Chat with the room.")}{" "}
            {covers[0] && (
              <span
                aria-hidden="true"
                className="mx-1 inline-block h-[0.78em] w-[1.9em] rounded-full bg-cover bg-center align-[-0.06em] ring-2 ring-snow/20"
                style={{ backgroundImage: `url("${covers[0]}")` }}
              />
            )}{" "}
            <span className="text-brand-400">{t("Win the lot.")}</span>
          </h1>
          <p className="enter mt-6 max-w-xl text-base leading-relaxed text-snow/75 sm:text-lg" style={{ ["--i" as string]: 1 }}>
            {t("Real-time auctions with auto-bidding, anti-sniping and live streams. Join one, or host your own in minutes.")}
          </p>
          <div className="enter mt-10 flex flex-wrap gap-3" style={{ ["--i" as string]: 2 }}>
            <button className="btn-accent px-7 py-3.5 text-base" onClick={browse}>
              {t("Browse auctions")}
              <ArrowRightIcon size={18} weight="bold" aria-hidden="true" />
            </button>
            <Link viewTransition to="/host" className="btn border-[1.5px] border-snow/70 px-7 py-3.5 text-base text-snow hover:bg-snow hover:text-ink">
              {t("Host an auction")}
            </Link>
          </div>
          </div>
          {featured && <OnTheBlock a={featured} />}
        </div>
      </section>

      {activeEvent && <EventBanner ev={activeEvent} active={eventTag === activeEvent.tag} onToggle={() => setEventTag((t) => (t ? null : activeEvent.tag))} />}

      {/* Auto-fit: cards share the row evenly, whichever of them have something to show. */}
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))]">
        <HeroBoard />
        <MysteryDrop />
        <TopGuessers />
      </div>

      <h2 id="browse" className="scroll-mt-24 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{t("The catalogue")}</h2>

      {/* One control bar for status, search and category; it pins under the nav on wide screens. */}
      <div className="glass -mt-6 space-y-2 rounded-[22px] p-2 md:sticky md:top-[4.75rem] md:z-20">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="segmented scrollbar-none overflow-x-auto" role="tablist" aria-label={t("Auction status")}>
          {(["live", "upcoming", "ended"] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? "tab-active" : ""}`} onClick={() => setTab(t)}>
              {tr(t === "live" ? "Live now" : t === "upcoming" ? "Upcoming" : "Ended")}
              <span className="ml-1.5 text-xs text-stone-500 tabular-nums">{counts[t]}</span>
            </button>
          ))}
        </div>
        <label className="relative sm:w-72">
          <MagnifyingGlassIcon size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-stone-500" aria-hidden="true" />
          <input
            className="input rounded-full border-transparent bg-stone-900/[0.05] pl-10 shadow-none dark:bg-snow/[0.05]"
            type="search"
            aria-label={t("Search auctions")}
            placeholder={t("Search auctions")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <div className="scrollbar-none flex gap-1.5 overflow-x-auto px-0.5 py-0.5">
        {[["", "All"] as const, ["league", "Team leagues"] as const, ...CATEGORIES].map(([k, label]) => (
          <button
            key={k || "all"}
            onClick={() => setCat(k)}
            aria-pressed={cat === k}
            className={`chip min-h-11 shrink-0 border px-4 py-1.5 transition duration-300 sm:min-h-9 ${
              cat === k
                ? "border-stone-900 bg-stone-900 text-white shadow-sm"
                : "border-transparent text-stone-600 hover:bg-stone-900/[0.05] hover:text-stone-900 dark:hover:bg-snow/[0.06]"
            }`}
          >
            <CategoryIcon name={k || "all"} className="h-3.5 w-3.5" /> {t(label)}
          </button>
        ))}
      </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {rows.length === 0 && !loading ? (
        <EmptyState tab={tab} counts={counts} onShow={setTab} />
      ) : featured && rest.length === 0 && !loading ? (
        <p className="card px-6 py-8 text-center text-sm text-stone-500">
          {t("The featured sale above is the only auction live right now.")}{" "}
          {counts.upcoming > 0 && (
            <button className="font-semibold text-stone-900 underline underline-offset-4" onClick={() => setTab("upcoming")}>
              {t("See {n} upcoming", { n: counts.upcoming })}
            </button>
          )}
        </p>
      ) : (
        <div className="grid grid-flow-dense gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 4xl:grid-cols-7">
          {rest.map((a, i) => (
            <AuctionCard
              key={a.id}
              a={a}
              i={i}
              lead={i === 0 && rest.length >= 5}
              tier={tiers.get(a.host_id)}
              remind={session && a.status === "scheduled" ? { on: reminders.has(a.id), set: (on) => setReminders((s) => { const n = new Set(s); if (on) n.add(a.id); else n.delete(a.id); return n; }) } : undefined}
            />
          ))}
          {loading && Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-[20px] bg-stone-200/60" />)}
        </div>
      )}

      {hasMore && !loading && (
        <div className="text-center">
          <button className="btn-ghost" onClick={() => void load(false)}>
            {t("Load more")}
          </button>
        </div>
      )}

      {!session && (
        <Suspense fallback={null}>
          <Landing covers={covers} />
        </Suspense>
      )}
    </div>
  );
}

function EmptyState({ tab, counts, onShow }: { tab: Tab; counts: Record<Tab, number>; onShow: (t: Tab) => void }) {
  const text = t(tab === "live" ? "No auctions are live right now." : tab === "upcoming" ? "Nothing is scheduled yet." : "No finished auctions yet.");
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
        <GavelIcon size={26} weight="bold" aria-hidden="true" />
      </span>
      <p className="font-display text-lg font-extrabold">{text}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {tab !== "upcoming" && counts.upcoming > 0 && (
          <button className="btn-ghost" onClick={() => onShow("upcoming")}>
            {t("See {n} upcoming", { n: counts.upcoming })}
          </button>
        )}
        <Link viewTransition to="/host" className="btn-accent">
          {t("Host an auction")}
        </Link>
      </div>
    </div>
  );
}

function When({ a }: { a: Row }) {
  if (a.status === "live")
    return (
      <>
        {t("Ends in")} <Countdown endsAt={a.ends_at} className="font-semibold text-stone-900" />
      </>
    );
  if (a.status === "paused") return <>{t("Paused by host")}</>;
  if (a.status === "scheduled") return <>{t("Starts {date}", { date: dateTime(a.starts_at) })}</>;
  return <>{t("Ended {date}", { date: dateTime(a.ends_at) })}</>;
}

function Cover({ a, className, sizes = "(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw" }: { a: Pick<Row, "cover_url" | "cover_thumb_url" | "title">; className: string; sizes?: string }) {
  return a.cover_url ? (
    <img src={a.cover_thumb_url ?? a.cover_url} srcSet={photoSrcSet(a.cover_url, a.cover_thumb_url, 960, 2400)} sizes={sizes} alt="" decoding="async" className={`${className} object-cover`} loading="lazy" />
  ) : (
    <div className={`${className} plate flex items-center justify-center`}>
      <span className="font-display text-5xl font-extrabold">{a.title.slice(0, 1).toUpperCase()}</span>
    </div>
  );
}

/**
 * The featured live auction, hung on the hero like a work in a sale room: a
 * paper mount, tilted a little, with a gold lot tag. It straightens on hover.
 */
function OnTheBlock({ a }: { a: Row }) {
  return (
    <Link viewTransition to={`/a/${a.id}`} className="on-block enter group relative mx-auto w-full max-w-md md:mr-0" style={{ ["--i" as string]: 2 }}>
      <span className="lot-tag">{t("{n} lots", { n: a.lots[0]?.count ?? 0 })}</span>
      <div className="mount">
        <div className="overflow-hidden rounded-[10px]">
          <Cover a={a} sizes="(min-width: 768px) 40vw, 100vw" className="aspect-[5/4] w-full transition duration-700 group-hover:scale-[1.03]" />
        </div>
        <div className="flex items-end justify-between gap-3 px-1 pt-3.5 pb-1">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-wider text-ink/55 uppercase">{t("Featured sale")}</p>
            <p className="truncate font-display text-lg font-extrabold tracking-tight text-ink">{a.title}</p>
          </div>
          <span className="shrink-0 text-xs text-ink/60">
            <When a={a} />
          </span>
        </div>
      </div>
    </Link>
  );
}

function AuctionCard({ a, i, lead, tier, remind }: { a: Row; i: number; lead?: boolean; tier?: Tier; remind?: { on: boolean; set: (on: boolean) => void } }) {
  // Reveal lives on the wrapper so the hover lift on the card is not overridden by the animation.
  return (
    <div className={`reveal relative ${lead ? "sm:col-span-2 sm:row-span-2" : ""}`} style={{ ["--i" as string]: i % 4 }}>
    {remind && <RemindButton auctionId={a.id} on={remind.on} onChange={remind.set} />}
    <Link viewTransition
      to={`/a/${a.id}`}
      className="card card-hover group h-full flex flex-col overflow-hidden"
    >
      <div className={`overflow-hidden ${lead ? "min-h-0 flex-1" : ""}`}>
        <Cover a={a} className={`w-full transition duration-700 group-hover:scale-[1.04] ${lead ? "aspect-[4/3] sm:aspect-auto sm:h-full" : "aspect-[4/3]"}`} />
      </div>
      {/* Ticket stub: the card tears off below the photo, like a lot tag. */}
      <div className="perf mt-3" aria-hidden="true" />
      <div className={`flex gap-4 p-4 ${lead ? "" : "flex-1"}`}>
        {/* Catalogue lot number: outlined, filled with gold on hover. */}
        <span className={`lot-no ${lead ? "text-6xl" : "text-4xl"}`} aria-hidden="true">
          {String(i + 1).padStart(2, "0")}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <AuctionBadge status={a.status} />
          {a.mode === "league" && <span className="chip bg-stone-900 text-white">{t("League")}</span>}
          {tier && <span className={`chip ${TIER_STYLE[tier].cls}`}>{t(TIER_STYLE[tier].label)}</span>}
          {a.category && (
            <span className="flex items-center gap-1 text-xs text-stone-500">
              <CategoryIcon name={a.category} className="h-3.5 w-3.5" /> {categoryLabel(a.category)}
            </span>
          )}
        </div>
        <h3 className={`line-clamp-2 leading-snug font-semibold ${lead ? "font-display text-2xl font-extrabold tracking-tight" : ""}`}>{a.title}</h3>
        <p className="mt-auto flex items-center justify-between pt-2 text-xs text-stone-500">
          <span>
            <When a={a} />
          </span>
          <span>{t("{n} lots", { n: a.lots[0]?.count ?? 0 })}</span>
        </p>
        </div>
      </div>
    </Link>
    </div>
  );
}

type BoardLot = {
  id: string;
  title: string;
  current_bid: number | null;
  start_price: number;
  bid_count: number;
  ends_at: string | null;
  auction_id: string;
  auctions: { settings: AuctionSettings; cover_url: string | null; title: string };
};
type BoardAuction = Pick<Auction, "id" | "title" | "cover_url" | "starts_at">;

/** Hero board on glass: the hottest open lots, or the next auctions to start. Refreshes every 20 seconds. */
function HeroBoard() {
  const [lots, setLots] = useState<BoardLot[] | null>(null);
  const [upcoming, setUpcoming] = useState<BoardAuction[]>([]);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("lots")
        .select("id, title, current_bid, start_price, bid_count, ends_at, auction_id, auctions!inner(settings, cover_url, title, visibility, status)")
        .eq("status", "open")
        .eq("auctions.visibility", "public")
        .eq("auctions.status", "live")
        .order("bid_count", { ascending: false })
        .limit(4);
      const live = (data as unknown as BoardLot[] | null) ?? [];
      setLots(live);
      if (live.length === 0) {
        const { data: next } = await supabase
          .from("auctions")
          .select("id, title, cover_url, starts_at")
          .eq("visibility", "public")
          .eq("status", "scheduled")
          .order("starts_at", { ascending: true, nullsFirst: false })
          .limit(4);
        setUpcoming((next as BoardAuction[] | null) ?? []);
      }
    };
    void load();
    const t = setInterval(() => void load(), 20_000);
    return () => clearInterval(t);
  }, []);

  if (lots === null) return <div className="glass h-72 animate-pulse rounded-[28px]" />;

  const title = t(lots.length ? "On the block now" : upcoming.length ? "Starting soon" : "How it works");
  return (
    <div className="glass h-full rounded-[28px] p-2">
      <div className="flex items-center justify-between px-3 pt-2 pb-1">
        <p className="text-sm font-semibold text-stone-700">{title}</p>
        {lots.length > 0 && <span className="chip bg-red-600 text-snow">{t("Live")}</span>}
      </div>
      <ul>
        {lots.map((l, i) => (
          <li key={l.id} className="enter" style={{ ["--i" as string]: i + 5 }}>
            <Link viewTransition to={`/a/${l.auction_id}`} className="flex items-center gap-3 rounded-[20px] px-3 py-2.5 transition hover:bg-white/60 dark:hover:bg-snow/5">
              <Cover a={l.auctions} sizes="48px" className="h-12 w-12 shrink-0 rounded-2xl" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-stone-900">{l.title}</span>
                <span className="text-xs text-stone-600">
                  {t(l.bid_count === 1 ? "{n} bid" : "{n} bids", { n: l.bid_count })}
                  {l.ends_at && (
                    <>
                      {" · "}
                      <Countdown endsAt={l.ends_at} />
                    </>
                  )}
                </span>
              </span>
              <span
                key={String(l.current_bid)}
                className="animate-bump rounded-lg px-1 font-display text-lg font-extrabold text-stone-900 tabular-nums"
              >
                {money(l.current_bid ?? l.start_price, l.auctions.settings)}
              </span>
            </Link>
          </li>
        ))}
        {lots.length === 0 &&
          upcoming.map((a, i) => (
            <li key={a.id} className="enter" style={{ ["--i" as string]: i + 5 }}>
              <Link viewTransition to={`/a/${a.id}`} className="flex items-center gap-3 rounded-[20px] px-3 py-2.5 transition hover:bg-white/60 dark:hover:bg-snow/5">
                <Cover a={a} className="h-12 w-12 shrink-0 rounded-2xl" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-stone-900">{a.title}</span>
                  <span className="flex items-center gap-1 text-xs text-stone-600">
                    <CalendarBlankIcon size={12} weight="bold" aria-hidden="true" /> {dateTime(a.starts_at)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        {lots.length === 0 &&
          upcoming.length === 0 &&
          (
            [
              [LightningIcon, "Auto-bid", "Set a ceiling and AuctionHub bids for you."],
              [TimerIcon, "Anti-snipe", "Late bids extend the clock, so nobody wins by a second."],
              [ChatCircleIcon, "Live room", "Chat, watch the stream and see every bid as it lands."],
            ] as const
          ).map(([Glyph, name, text], i) => (
            <li key={name} className="enter flex items-start gap-3 px-3 py-3" style={{ ["--i" as string]: i + 5 }}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
                <Glyph size={20} weight="bold" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-stone-900">{t(name)}</span>
                <span className="text-sm text-stone-600">{t(text)}</span>
              </span>
            </li>
          ))}
      </ul>
    </div>
  );
}
