import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowRightIcon, ChatCircleIcon, GavelIcon, LightningIcon, MagnifyingGlassIcon, TimerIcon } from "@phosphor-icons/react";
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
  const floor = useFloor();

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

  function browse() {
    setTab(counts.live === 0 && counts.upcoming > 0 ? "upcoming" : "live");
    document.getElementById("browse")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-12">
      {/* The floor: a full-bleed sale room. Dark in both themes. */}
      <section className="floor relative isolate mx-[calc(50%-50vw)] -mt-[calc(4.25rem+1.5rem)] overflow-hidden bg-ink text-snow sm:-mt-[calc(4.25rem+2rem)] 2xl:-mt-[calc(4.25rem+2.5rem)]">
        <HeroBackdrop covers={covers} />
        {/* The header floats over the top of the floor; this pads the content clear of it. */}
        <div className="mx-auto max-w-page px-4 pt-[4.25rem] sm:px-6 2xl:px-8">
          {/* Sale-room meta strip, like the header of a printed catalogue. */}
          <div className="flex items-center justify-between gap-4 border-b border-snow/10 py-3 font-mono text-[11px] tracking-[0.18em] text-snow/55 uppercase">
            <span>{t("AuctionHub sale room")}</span>
            <span className="flex items-center gap-2">
              {counts.live > 0 && <span className="live-dot" aria-hidden="true" />}
              {t("{n} live", { n: counts.live })} · {t("{n} upcoming", { n: counts.upcoming })}
            </span>
          </div>

          <div className={`grid items-end gap-12 lg:grid-cols-12 ${session ? "py-12 lg:py-16" : "py-14 lg:py-24"}`}>
            <div className="lg:col-span-7">
              <h1 className="font-display text-[clamp(3.6rem,10.5vw,10.5rem)] leading-[0.86] font-extrabold tracking-[-0.045em]">
                <span className="enter block" style={{ ["--i" as string]: 0 }}>{t("Going,")}</span>{" "}
                <span className="enter outline-word block" style={{ ["--i" as string]: 1 }}>{t("going,")}</span>{" "}
                <span className="enter gone-word block text-brand-400" style={{ ["--i" as string]: 2 }}>{t("gone.")}</span>
              </h1>
              <p className="enter mt-8 max-w-lg text-base leading-relaxed text-snow/70 sm:text-lg" style={{ ["--i" as string]: 3 }}>
                {t("Real-time auctions with auto-bidding, anti-sniping and live streams. Join one, or host your own in minutes.")}
              </p>
              <div className="enter mt-9 flex flex-wrap gap-3" style={{ ["--i" as string]: 4 }}>
                <button className="btn-accent px-7 py-3.5 text-base" onClick={browse}>
                  {t("Browse auctions")}
                  <ArrowRightIcon size={18} weight="bold" aria-hidden="true" />
                </button>
                <Link viewTransition to="/host" className="btn border-[1.5px] border-snow/40 px-7 py-3.5 text-base text-snow hover:border-snow hover:bg-snow hover:text-ink">
                  {t("Host an auction")}
                </Link>
              </div>
            </div>
            <div className="lg:col-span-5">
              {floor === null ? (
                <div className="aspect-[4/5] animate-pulse rounded-[28px] bg-snow/5" />
              ) : floor.length > 0 ? (
                <LotOnTheBlock l={floor[0]} />
              ) : (
                <HowItWorks />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bid ticker: the room's open lots running past like a trading board. */}
      <Ticker lots={floor ?? []} />

      {activeEvent && <EventBanner ev={activeEvent} active={eventTag === activeEvent.tag} onToggle={() => setEventTag((t) => (t ? null : activeEvent.tag))} />}

      <div className="grid gap-5 empty:hidden [grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))]">
        <MysteryDrop />
        <TopGuessers />
      </div>

      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4 border-b-2 border-stone-900 pb-4">
          <h2 id="browse" className="scroll-mt-24 font-display text-[clamp(2.6rem,6vw,5.5rem)] leading-[0.9] font-extrabold tracking-[-0.04em]">
            {t("The catalogue")}
          </h2>
          <span className="pb-1 font-mono text-xs tracking-[0.18em] text-stone-500 uppercase tabular-nums">
            {t(counts[tab] === 1 ? "{n} sale" : "{n} sales", { n: counts[tab] })}
          </span>
        </div>

        {/* One control bar for status, search and category; it pins under the nav on wide screens. */}
        <div className="glass space-y-2 rounded-[22px] p-2 md:sticky md:top-[4.75rem] md:z-20">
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
        ) : (
          <ol className="catalogue">
            {ordered.map((a, i) => (
              <CatalogueRow
                key={a.id}
                a={a}
                i={i}
                tier={tiers.get(a.host_id)}
                remind={session && a.status === "scheduled" ? { on: reminders.has(a.id), set: (on) => setReminders((s) => { const n = new Set(s); if (on) n.add(a.id); else n.delete(a.id); return n; }) } : undefined}
              />
            ))}
            {loading && Array.from({ length: 3 }).map((_, i) => <li key={i} className="h-24 animate-pulse border-b border-[var(--line)] bg-stone-200/40 md:h-28" />)}
          </ol>
        )}

        {hasMore && !loading && (
          <div className="text-center">
            <button className="btn-ghost" onClick={() => void load(false)}>
              {t("Load more")}
            </button>
          </div>
        )}
      </section>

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
 * One sale in the catalogue index: a numbered line like a printed auction
 * catalogue. Hovering inverts the line to ink and floats the cover beside it.
 */
function CatalogueRow({ a, i, tier, remind }: { a: Row; i: number; tier?: Tier; remind?: { on: boolean; set: (on: boolean) => void } }) {
  const lots = a.lots[0]?.count ?? 0;
  return (
    <li className="reveal relative" style={{ ["--i" as string]: i % 4 }}>
      {remind && <RemindButton auctionId={a.id} on={remind.on} onChange={remind.set} />}
      <Link viewTransition to={`/a/${a.id}`} className="catalogue-row group">
        {/* Phones get the photo; wide screens get the lot number and a floating cover on hover. */}
        <Cover a={a} sizes="80px" className="h-20 w-20 rounded-2xl md:hidden" />
        <span className="lot-no hidden text-7xl md:block" aria-hidden="true">
          {String(i + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0">
          <div className="row-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <AuctionBadge status={a.status} />
            {a.mode === "league" && <span className="chip bg-stone-900 text-white">{t("League")}</span>}
            {tier && <span className={`chip ${TIER_STYLE[tier].cls}`}>{t(TIER_STYLE[tier].label)}</span>}
            {a.category && (
              <span className="flex items-center gap-1">
                <CategoryIcon name={a.category} className="h-3.5 w-3.5" /> {categoryLabel(a.category)}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 line-clamp-2 font-display text-xl leading-tight font-extrabold tracking-tight sm:text-2xl lg:text-[2.1rem]">{a.title}</h3>
          <p className="row-muted mt-1.5 text-xs md:hidden">
            <When a={a} /> · {t("{n} lots", { n: lots })}
          </p>
        </div>
        <div className="hidden items-center gap-6 md:flex">
          <div className="row-muted text-right text-sm">
            <p>
              <When a={a} />
            </p>
            <p className="mt-0.5 font-mono text-xs tracking-wider uppercase">{t("{n} lots", { n: lots })}</p>
          </div>
          <span className="row-arrow">
            <ArrowRightIcon size={20} weight="bold" aria-hidden="true" />
          </span>
        </div>
        <span className="catalogue-peek" aria-hidden="true">
          <Cover a={a} sizes="320px" className="h-full w-full" />
        </span>
      </Link>
    </li>
  );
}

type FloorLot = {
  id: string;
  title: string;
  current_bid: number | null;
  start_price: number;
  bid_count: number;
  ends_at: string | null;
  auction_id: string;
  auctions: { settings: AuctionSettings; cover_url: string | null; cover_thumb_url: string | null; title: string };
};

/** The busiest open lots in public live auctions. Refreshes every 20 seconds; null while loading. */
function useFloor(): FloorLot[] | null {
  const [lots, setLots] = useState<FloorLot[] | null>(null);
  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("lots")
        .select("id, title, current_bid, start_price, bid_count, ends_at, auction_id, auctions!inner(settings, cover_url, cover_thumb_url, title, visibility, status)")
        .eq("status", "open")
        .eq("auctions.visibility", "public")
        .eq("auctions.status", "live")
        .order("bid_count", { ascending: false })
        .limit(12);
      setLots((data as unknown as FloorLot[] | null) ?? []);
    };
    void load();
    const t = setInterval(() => void load(), 20_000);
    return () => clearInterval(t);
  }, []);
  return lots;
}

/** The hottest lot, on the block in the hero: its photo, the bid to beat and the clock. */
function LotOnTheBlock({ l }: { l: FloorLot }) {
  const price = l.current_bid ?? l.start_price;
  return (
    <Link viewTransition to={`/a/${l.auction_id}`} className="block-lot enter group" style={{ ["--i" as string]: 3 }}>
      <span className="lot-tag">{t("Lot 01")}</span>
      <div className="relative overflow-hidden rounded-[18px]">
        <Cover a={l.auctions} sizes="(min-width: 1024px) 36vw, 100vw" className="aspect-[4/3] w-full transition duration-700 group-hover:scale-[1.04]" />
        <span className="chip absolute top-3 left-3 gap-1.5 bg-ink/80 text-snow">
          <span className="live-dot" aria-hidden="true" /> {t("On the block")}
        </span>
      </div>
      <div className="px-2 pt-5 pb-2">
        <p className="truncate font-mono text-[11px] tracking-[0.18em] text-snow/50 uppercase">{l.auctions.title}</p>
        <p className="mt-1 truncate font-display text-2xl font-extrabold tracking-tight">{l.title}</p>
        <div className="mt-5 flex items-end justify-between gap-4 border-t border-snow/10 pt-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-wider text-snow/50 uppercase">{t("Bid to beat")}</p>
            <p key={String(price)} className="animate-bump truncate rounded-lg font-display text-[clamp(2.2rem,4vw,3.4rem)] leading-none font-extrabold tracking-tight text-brand-400 tabular-nums">
              {money(price, l.auctions.settings)}
            </p>
          </div>
          <div className="shrink-0 text-right text-sm text-snow/70">
            <p>{t(l.bid_count === 1 ? "{n} bid" : "{n} bids", { n: l.bid_count })}</p>
            {l.ends_at && <Countdown endsAt={l.ends_at} className="text-base font-semibold text-snow" />}
          </div>
        </div>
        <span className="btn-accent mt-5 w-full justify-center py-3.5 text-base">
          <GavelIcon size={18} weight="bold" aria-hidden="true" /> {t("Raise the paddle")}
        </span>
      </div>
    </Link>
  );
}

/** Hero panel when nothing is live: the three things that make the room work. */
function HowItWorks() {
  return (
    <ol className="space-y-px overflow-hidden rounded-[28px] ring-1 ring-snow/10">
      {(
        [
          [LightningIcon, "Auto-bid", "Set a ceiling and AuctionHub bids for you."],
          [TimerIcon, "Anti-snipe", "Late bids extend the clock, so nobody wins by a second."],
          [ChatCircleIcon, "Live room", "Chat, watch the stream and see every bid as it lands."],
        ] as const
      ).map(([Glyph, name, text], i) => (
        <li key={name} className="enter flex items-start gap-4 bg-snow/[0.04] p-6" style={{ ["--i" as string]: i + 3 }}>
          <span className="pt-1 font-mono text-xs text-brand-400">{String(i + 1).padStart(2, "0")}</span>
          <Glyph size={22} weight="bold" className="shrink-0 text-brand-400" aria-hidden="true" />
          <span>
            <span className="block font-display text-lg font-extrabold">{t(name)}</span>
            <span className="text-sm text-snow/65">{t(text)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Full-bleed gold strip of live prices; the room's features when nothing is open. */
function Ticker({ lots }: { lots: FloorLot[] }) {
  const items: { key: string; to?: string; label: string; value?: string; note?: string }[] = lots.length
    ? lots.map((l) => ({
        key: l.id,
        to: `/a/${l.auction_id}`,
        label: l.title,
        value: money(l.current_bid ?? l.start_price, l.auctions.settings),
        note: t(l.bid_count === 1 ? "{n} bid" : "{n} bids", { n: l.bid_count }),
      }))
    : ["Auto-bid", "Anti-snipe", "Live streams", "Team leagues", "Instant results"].map((x) => ({ key: x, label: t(x) }));
  // Enough copies to overfill wide screens; the strip loops by half its width, so the count is even.
  const reps = Math.max(1, Math.ceil(8 / items.length)) * 2;
  const strip = Array.from({ length: reps }, (_, r) => items.map((it) => ({ ...it, key: `${it.key}-${r}` }))).flat();
  return (
    <div className="mx-[calc(50%-50vw)] -mt-12 overflow-hidden bg-brand-400 text-ink" role="marquee" aria-label={t("Live prices")}>
      <div className="marquee flex w-max items-center py-3.5">
        {strip.map((it, i) => {
          const copy = i >= items.length;
          const body = (
            <>
              <GavelIcon size={16} weight="fill" className="opacity-50" aria-hidden="true" />
              <span className="font-display font-extrabold tracking-tight">{it.label}</span>
              {it.value && <span className="font-mono font-semibold tabular-nums">{it.value}</span>}
              {it.note && <span className="text-ink/60">{it.note}</span>}
            </>
          );
          const cls = "flex shrink-0 items-center gap-2.5 px-6 text-sm whitespace-nowrap";
          return it.to ? (
            <Link key={it.key} viewTransition to={it.to} className={`${cls} hover:underline`} tabIndex={copy ? -1 : undefined} aria-hidden={copy || undefined}>
              {body}
            </Link>
          ) : (
            <span key={it.key} className={cls} aria-hidden={copy || undefined}>
              {body}
            </span>
          );
        })}
      </div>
    </div>
  );
}
