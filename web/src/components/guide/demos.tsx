import { useEffect, useRef, useState } from "react";
import { money } from "../../lib/format";
import { minNextBid } from "../../lib/bidding";
import { dutchPrice, nextDropIn, SALE_TYPES, type SaleType } from "../../lib/saleTypes";
import { CSV_TEMPLATE, LEAGUE_CSV_TEMPLATE, parseCsv, toLots } from "../../lib/csv";
import { serverNow, useServerNow } from "../../lib/clock";
import { LEAGUE_DEFAULTS } from "../../lib/useLeagueTeams";
import type { Lot } from "../../lib/types";
import { LotCard } from "../LotCard";
import { HammerCount } from "../live/HammerCount";
import { EMOJI, ReactionsView, useReactionRoom } from "../live/Reactions";
import { MySquad } from "../league/MySquad";
import { LevelBar, LevelChip } from "../Progress";
import { ThemeSegmented } from "../ThemeToggle";
import { DemoStage, useLater, useScript, type Beat } from "./DemoStage";
import { fromNow, RIVAL, sampleAuction, sampleLot, sampleTeam } from "./samples";
import type { DemoId } from "./demoIds";
import { CreateDemo, GamesDemo, JoinLeagueDemo, LeagueBidDemo, PhotosDemo, PracticeDemo, RulesDemo, RunRoomDemo, SeasonDemo } from "./moreDemos";

/*
 * Live demos for the user guide, one per topic that has one. Each is the
 * app's own component (LotCard, MySquad, HammerCount, the reactions dock,
 * LevelBar, the theme switch) or its own logic (minNextBid, dutchPrice,
 * parseCsv/toLots, levels) on sample data, so a change to the app shows up
 * here by itself. Everything runs in the browser: no data is sent anywhere.
 */

type Step = (step: number | null) => void;

// ---------------------------------------------------------------------------
// Place a bid: the real lot card; the next bid comes from the real increments.

const BID_BEATS: Beat[] = [
  { ms: 2200, say: "A live lot: its price, its clock and the next bid.", point: '[data-demo="price"]', step: 0 },
  { ms: 2200, say: "Tap Bid to bid the next step.", point: '[data-demo="bid"]', tap: true, step: 1 },
  { ms: 2200, say: "You lead at once, and the card says so.", point: '[data-demo="winning"]', step: 2 },
  { ms: 2600, say: `${RIVAL} outbids you. The price goes up and Bid comes back.`, point: '[data-demo="status"]', step: 2 },
  { ms: 2400, say: "Bid again to take the lead back.", point: '[data-demo="bid"]', tap: true, step: 1 },
];

function BidDemo({ onStep }: { onStep: Step }) {
  const auction = sampleAuction();
  return (
    <DemoStage beats={BID_BEATS} onStep={onStep}>
      {(acted) => <BidScene acted={acted} auction={auction} rivalStops={4000} />}
    </DemoStage>
  );
}

function BidScene({ acted, auction, rivalStops }: { acted: number; auction: ReturnType<typeof sampleAuction>; rivalStops: number }) {
  const [lot, setLot] = useState(() => sampleLot());
  const [mine, setMine] = useState(false);
  const [leader, setLeader] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const later = useLater();
  const cur = useRef(lot);
  cur.current = lot;
  const raise = () => setLot((l) => ({ ...l, current_bid: minNextBid(l, auction.settings), bid_count: l.bid_count + 1 }));
  const you = () => {
    raise();
    setMine(true);
    setLeader("You");
    setNote(null);
  };
  const rival = () => {
    raise();
    setMine(false);
    setLeader(RIVAL);
  };
  useScript(acted, { 1: you, 3: rival, 4: you });

  // By hand: the rival answers until their limit, then lets you have it.
  const tap = () => {
    you();
    later(() => {
      if (minNextBid(cur.current, auction.settings) > rivalStops) {
        setNote({ ok: true, text: `${RIVAL} stopped. If nobody bids before the clock ends, it's yours.` });
        return;
      }
      rival();
    }, 1300);
  };

  return (
    <div className="mx-auto max-w-sm">
      <LotCard lot={lot} auction={auction} leader={leader} mine={mine} biddable busy={false} note={note} onOpen={() => {}} onBid={tap} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Auto-bid: your maximum answers each rival bid with the smallest step.

const AUTO_BEATS: Beat[] = [
  { ms: 2600, say: "Type the most you will pay. Only you can see it.", point: "#demo-max", step: 0 },
  { ms: 2800, say: `${RIVAL} bids. Your auto-bid answers with the smallest step.`, point: '[data-demo="price"]', step: 1 },
  { ms: 2800, say: "Again: it bids only as much as it needs to, never your full maximum.", point: "#demo-log", step: 1 },
  { ms: 3000, say: `${RIVAL} goes above your maximum. You are told straight away.`, point: '[data-demo="status"]', step: 2 },
];

function AutoBidDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={AUTO_BEATS} onStep={onStep}>{(acted) => <AutoScene acted={acted} />}</DemoStage>;
}

function AutoScene({ acted }: { acted: number }) {
  const auction = sampleAuction();
  const [lot, setLot] = useState(() => sampleLot({ title: "Hand-painted Kalighat scroll", start_price: 3000 }));
  const [max, setMax] = useState("");
  const [log, setLog] = useState<{ who: string; amount: number; auto: boolean }[]>([]);
  const [lead, setLead] = useState<"you" | "rival" | null>(null);
  const later = useLater();
  const ceiling = Number(max) || 0;
  const cur = useRef(lot);
  cur.current = lot;

  const bid = (who: "you" | "rival", amount: number, auto = false) => {
    setLot((l) => ({ ...l, current_bid: amount, bid_count: l.bid_count + 1 }));
    setLog((g) => [{ who: who === "you" ? "You" : RIVAL, amount, auto }, ...g].slice(0, 4));
    setLead(who);
  };
  // A rival bid, then your auto-bid's answer if your maximum covers the next step.
  const rivalBids = (amount: number, cap: number) => {
    bid("rival", amount);
    later(() => {
      const next = minNextBid(cur.current, auction.settings);
      if (next <= cap) bid("you", next, true);
    }, 800);
  };
  const type = (text: string) => text.split("").forEach((_, i) => later(() => setMax(text.slice(0, i + 1)), 120 * i));

  useScript(acted, {
    0: () => type("6000"),
    1: () => rivalBids(3500, 6000),
    2: () => rivalBids(5000, 6000),
    3: () => rivalBids(6500, 6000),
  });

  return (
    <div className="mx-auto grid max-w-2xl gap-4 sm:grid-cols-[1fr_1.1fr]">
      <div className="space-y-3">
        <div>
          <label htmlFor="demo-max" className="label">
            Auto-bid up to
          </label>
          <input id="demo-max" className={`input ${max && max.length < 4 ? "demo-typing" : ""}`} inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} placeholder="Your maximum" />
        </div>
        <button type="button" className="btn-ghost w-full py-2 text-sm" onClick={() => rivalBids(minNextBid(lot, auction.settings), ceiling)}>
          {RIVAL} bids {money(minNextBid(lot, auction.settings), auction.settings)}
        </button>
      </div>
      <div className="space-y-2">
        <LotCard
          lot={lot}
          auction={auction}
          leader={lead === "you" ? "You" : lead === "rival" ? RIVAL : null}
          mine={lead === "you"}
          biddable={false}
          busy={false}
          note={lead === "rival" && ceiling > 0 && Number(lot.current_bid) > ceiling ? { ok: false, text: "Outbid: this is above your maximum. Raise it or let it go." } : null}
          onOpen={() => {}}
          onBid={() => {}}
        />
        <ol id="demo-log" className="space-y-1 text-sm" aria-label="Bids">
          {log.map((b, i) => (
            <li key={`${b.amount}-${i}`} className="animate-rise flex items-center justify-between rounded-xl bg-white px-3 py-1.5 ring-1 ring-[var(--line)]">
              <span className="font-medium">
                {b.who} {b.auto && <span className="chip ml-1 bg-brand-400/15 py-0 text-[10px] text-brand-700">Auto</span>}
              </span>
              <span className="font-display font-extrabold tabular-nums">{money(b.amount, auction.settings)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Anti-snipe and the last seconds: the real countdown and hammer count.

const SNIPE_BEATS: Beat[] = [
  { ms: 2800, say: "The clock runs down. In the last 30 seconds it turns red.", point: '[data-demo="status"]', step: 0 },
  { ms: 3000, say: "A bid lands with seconds left, so the clock goes back up.", point: '[data-demo="price"]', step: 1 },
  { ms: 1600, say: "A little later, nobody else bids...", point: '[data-demo="status"]', step: 1 },
  { ms: 4300, say: "Going once, going twice, last call.", step: 2 },
  { ms: 3000, say: "Sold: the highest bid when the clock ends wins.", point: '[data-demo="status"]', step: 3 },
];

function SnipeDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={SNIPE_BEATS} onStep={onStep}>{(acted) => <SnipeScene acted={acted} />}</DemoStage>;
}

function SnipeScene({ acted }: { acted: number }) {
  const auction = sampleAuction();
  const anti = (auction.settings.anti_snipe_seconds ?? 30) * 1000;
  const [lot, setLot] = useState(() => sampleLot({ title: "1947 silver rupee", start_price: 1500, current_bid: 2600, bid_count: 6, ends_at: fromNow(9_000) }));
  const [leader, setLeader] = useState<string | null>("You");
  useScript(acted, {
    1: () => {
      setLot((l) => ({ ...l, current_bid: minNextBid(l, auction.settings), bid_count: l.bid_count + 1, extensions: (l.extensions ?? 0) + 1, ends_at: new Date(serverNow() + anti).toISOString() }));
      setLeader(RIVAL);
    },
    2: () => setLot((l) => ({ ...l, ends_at: fromNow(4_100) })),
    4: () => setLot((l) => ({ ...l, status: "sold" })),
  });
  return (
    <div className="relative mx-auto max-w-sm">
      <LotCard lot={lot} auction={auction} leader={leader} mine={false} biddable={false} busy={false} onOpen={() => {}} onBid={() => {}} />
      {(lot.extensions ?? 0) > 0 && lot.status === "open" && (
        <p className="animate-rise mt-2 text-center text-xs font-semibold text-brand-700">+{anti / 1000}s: a late bid extended the clock</p>
      )}
      <div className="pointer-events-none absolute -inset-4">
        <HammerCount endsAt={lot.ends_at} active={lot.status === "open"} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sale types: the real list and help text; Dutch runs on the real price formula.

const SALE_BEATS: Beat[] = [
  { ms: 2400, say: "Standard bidding: bids go up, the highest wins.", point: '[data-sale="english"]', tap: true, step: 0 },
  { ms: 2400, say: "Sealed bid: nobody sees the bids until the end.", point: '[data-sale="sealed"]', tap: true, step: 2 },
  { ms: 6200, say: "Dutch: the price falls on a timer. Watch it drop.", point: '[data-sale="dutch"]', tap: true, step: 1 },
  { ms: 2600, say: "The first person to accept buys at that price.", point: '[data-demo="buy"]', tap: true, step: 1 },
];

function SaleTypesDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={SALE_BEATS} onStep={onStep}>{(acted) => <SaleScene acted={acted} />}</DemoStage>;
}

function SaleScene({ acted }: { acted: number }) {
  const [type, setType] = useState<SaleType>("english");
  const [dutch, setDutch] = useState<Lot | null>(null);
  const [bought, setBought] = useState<number | null>(null);
  const startDutch = () => {
    setType("dutch");
    setBought(null);
    setDutch(sampleLot({ sale_type: "dutch", start_price: 5000, opens_at: new Date(serverNow()).toISOString(), sale_settings: { step: 250, floor: 3000, interval_s: 5 } }));
  };
  const choose = (v: SaleType) => (v === "dutch" ? startDutch() : setType(v));
  useScript(acted, { 0: () => choose("english"), 1: () => choose("sealed"), 2: startDutch, 3: () => setBought(-1) });

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sale type">
        {SALE_TYPES.map((s) => (
          <button key={s.value} type="button" data-sale={s.value} className={`tab ${type === s.value ? "tab-active" : ""}`} aria-pressed={type === s.value} onClick={() => choose(s.value)}>
            {s.label}
          </button>
        ))}
      </div>
      {type === "dutch" && dutch ? (
        <DutchClock lot={dutch} bought={bought} onBuy={setBought} />
      ) : (
        <p key={type} className="animate-rise card p-4 text-sm text-stone-700">
          {SALE_TYPES.find((s) => s.value === type)?.help}
        </p>
      )}
    </div>
  );
}

function DutchClock({ lot, bought, onBuy }: { lot: Lot; bought: number | null; onBuy: (price: number) => void }) {
  const now = useServerNow(250);
  const settings = sampleAuction().settings;
  const price = dutchPrice(lot, now);
  const final = bought != null && bought >= 0 ? bought : null;
  // The script's "accept" arrives as -1: buy at whatever the clock shows then.
  useEffect(() => {
    if (bought === -1) onBuy(price);
  }, [bought, price, onBuy]);
  const drop = Math.ceil(nextDropIn(lot, now) / 1000);
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
      <div>
        <p className="text-xs text-stone-500">{final != null ? "Sold to you at" : "Price now"}</p>
        <p key={final ?? price} className="animate-bump font-display text-3xl font-extrabold tabular-nums">
          {money(final ?? price, settings)}
        </p>
        {final == null && <p className="text-xs text-stone-500 tabular-nums">{drop > 0 ? `Drops in ${drop}s, never below ${money(3000, settings)}` : "At its lowest price"}</p>}
      </div>
      {final == null ? (
        <button type="button" data-demo="buy" className="btn-accent" onClick={() => onBuy(price)}>
          Buy at {money(price, settings)}
        </button>
      ) : (
        <span className="chip bg-emerald-100 text-emerald-800">Yours</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reactions: the real dock and floaters (no network: taps stay on this page).

const REACT_BEATS: Beat[] = [
  { ms: 1800, say: "Tap an emoji: it floats up for everyone in the room.", point: '[data-emoji="🔥"]', tap: true, step: 0 },
  { ms: 1200, say: "The room piles on...", point: '[data-emoji="🔥"]', tap: true, step: 1 },
  { ms: 2600, say: "...and three of the same in a row start a combo.", point: '[data-emoji="🔥"]', tap: true, step: 1 },
  { ms: 2400, say: "Each one is short and light. Try the others.", point: '[data-emoji="👏"]', tap: true, step: 0 },
];

function ReactionsDemo({ onStep }: { onStep: Step }) {
  return (
    <DemoStage beats={REACT_BEATS} onStep={onStep} className="[&_.demo-stage]:min-h-[19rem]">
      {(acted) => <ReactScene acted={acted} />}
    </DemoStage>
  );
}

function ReactScene({ acted }: { acted: number }) {
  const room = useReactionRoom();
  const later = useLater();
  const tap = (e: string) => room.press(e);
  useScript(acted, {
    0: () => tap(EMOJI[0]),
    1: () => {
      tap(EMOJI[0]);
      later(() => room.spawn(EMOJI[0], false), 300);
    },
    2: () => {
      later(() => room.spawn(EMOJI[0], false), 200);
      later(() => room.spawn(EMOJI[2], false), 700);
    },
    3: () => tap(EMOJI[1]),
  });
  return (
    <div className="h-[15rem]">
      <ReactionsView {...room} showHeat={false} onSend={tap} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// My squad: the real squad tab with a sample team.

const SQUAD_BEATS: Beat[] = [
  { ms: 2600, say: "Your team at a glance: purse left, spent, players and budget per player.", point: '[data-demo="squad-stats"]', step: 0 },
  { ms: 2600, say: "Every player you bought, highest price first.", point: '[data-demo="player"]', step: 1 },
  { ms: 2400, say: "Tap a player to open every photo and detail. Try it.", point: '[data-demo="player"] h3, [data-demo="player"]', step: 1 },
];

function SquadDemo({ onStep }: { onStep: Step }) {
  const auction = sampleAuction({ mode: "league", settings: { currency: "INR", compact: true } });
  const team = sampleTeam();
  const [lots] = useState<Lot[]>(() => [
    sampleLot({ title: "Arjun Rao", start_price: 2_000_000, current_bid: 8_500_000, status: "sold", winner_team_id: team.id, custom_fields: { Role: "Batter", Country: "India" }, points: 42 }),
    sampleLot({ title: "Kabir Shah", start_price: 1_500_000, current_bid: 6_000_000, status: "sold", winner_team_id: team.id, custom_fields: { Role: "Bowler", Country: "India" }, points: 31 }),
    sampleLot({ title: "Leo Mendes", start_price: 3_000_000, current_bid: 4_000_000, status: "sold", winner_team_id: team.id, custom_fields: { Role: "All-rounder", Country: "Sri Lanka" }, points: 18 }),
  ]);
  const [media] = useState(() => new Map());
  const league = { ...LEAGUE_DEFAULTS, purse: 60_000_000, squad_min: 5, squad_max: 8 };
  return (
    <DemoStage beats={SQUAD_BEATS} onStep={onStep}>
      {() => <MySquad auction={auction} lots={lots} media={media} team={team} league={league} />}
    </DemoStage>
  );
}

// ---------------------------------------------------------------------------
// Import from a sheet: the real CSV template, parser and lot card.

const CSV_BEATS: Beat[] = [
  { ms: 4200, say: "A sheet saved as CSV: one row per lot, the first row names the columns.", point: "#demo-csv", step: 0 },
  { ms: 2400, say: "Import it.", point: '[data-demo="import"]', tap: true, step: 1 },
  { ms: 2800, say: "Every row is now a lot. Extra columns become its details.", point: '[data-demo="imported"]', step: 2 },
];

// In the league topic the sheet steps come after the three rule steps.
const LEAGUE_CSV_BEATS: Beat[] = CSV_BEATS.map((b) => ({ ...b, step: (b.step ?? 0) + 3 }));

function CsvDemo({ onStep, league = false }: { onStep: Step; league?: boolean }) {
  return <DemoStage beats={league ? LEAGUE_CSV_BEATS : CSV_BEATS} onStep={onStep}>{(acted) => <CsvScene acted={acted} league={league} />}</DemoStage>;
}

function CsvScene({ acted, league }: { acted: number; league: boolean }) {
  const template = league ? LEAGUE_CSV_TEMPLATE : CSV_TEMPLATE;
  const auction = sampleAuction({ status: "draft", mode: league ? "league" : "standard", settings: { currency: "INR", compact: league } });
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof toLots> | null>(null);
  const later = useLater();
  const importIt = () => setResult(toLots(parseCsv(text || template)));
  useScript(acted, {
    0: () => {
      setTyping(true);
      const lines = template.split("\n");
      lines.forEach((_, i) => later(() => setText(lines.slice(0, i + 1).join("\n")), 600 * i));
      later(() => setTyping(false), 600 * lines.length);
    },
    1: () => setResult(toLots(parseCsv(template))),
  });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        <label htmlFor="demo-csv" className="label">
          {league ? "players.csv" : "lots.csv"}
        </label>
        <textarea id="demo-csv" rows={5} spellCheck={false} className={`input font-mono text-xs leading-relaxed ${typing ? "demo-typing" : ""}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={template} />
        <button type="button" data-demo="import" className="btn-primary px-4 py-2 text-sm" onClick={importIt}>
          Import
        </button>
        {result?.errors.map((e) => (
          <p key={e} className="text-xs font-medium text-red-600">
            {e}
          </p>
        ))}
      </div>
      <div data-demo="imported" className="space-y-2">
        {result?.lots.map((l, i) => (
          <div key={`${l.title}-${i}`}>
            <LotCard
              index={i}
              lot={sampleLot({ position: i, title: l.title, start_price: l.start_price, buy_now_price: l.buy_now_price, description: l.description, custom_fields: l.custom_fields, status: "pending" })}
              auction={auction}
              leader={null}
              mine={false}
              biddable={false}
              busy={false}
              onOpen={() => {}}
              onBid={() => {}}
            />
            {Object.keys(l.custom_fields).length > 0 && (
              <p className="mt-1 flex flex-wrap gap-1 px-1">
                {Object.entries(l.custom_fields).map(([k, v]) => (
                  <span key={k} className="chip animate-rise bg-stone-100 text-stone-700">
                    {k}: {v}
                  </span>
                ))}
              </p>
            )}
          </div>
        ))}
        {!result && <p className="pt-8 text-center text-sm text-stone-500">Imported lots appear here.</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Progress: the real level bar and the chip that appears from level 3.

const XP_BEATS: Beat[] = [
  { ms: 2400, say: "You start at level 1.", step: 0 },
  { ms: 2400, say: "Watching live rooms, chatting and guessing prices add XP.", point: '[data-demo="xp"]', step: 1 },
  { ms: 2600, say: "From level 3, a level chip shows next to your name in chat.", point: '[data-demo="chip"]', step: 2 },
  { ms: 2400, say: "Each level needs a little more XP than the last. Spending never earns XP.", step: 1 },
];

function ProgressDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={XP_BEATS} onStep={onStep}>{(acted) => <XpScene acted={acted} />}</DemoStage>;
}

function XpScene({ acted }: { acted: number }) {
  const [xp, setXp] = useState(0);
  useScript(acted, { 1: () => setXp(120), 2: () => setXp(230), 3: () => setXp(470) });
  return (
    <div className="mx-auto max-w-md space-y-4">
      <p className="flex items-center gap-2 font-semibold">
        Ananya <span data-demo="chip">{xp >= 200 ? <LevelChip xp={xp} /> : <span className="text-xs font-normal text-stone-400">(no chip yet)</span>}</span>
      </p>
      <div data-demo="xp">
        <LevelBar xp={xp} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ThemeDemo({ onStep }: { onStep: Step }) {
  return (
    <DemoStage beats={[]} onStep={onStep} label="Try it">
      {() => (
        <div className="flex justify-center">
          <ThemeSegmented />
        </div>
      )}
    </DemoStage>
  );
}

const DEMOS: Record<DemoId, (p: { onStep: Step }) => React.JSX.Element> = {
  bid: BidDemo,
  autobid: AutoBidDemo,
  snipe: SnipeDemo,
  "sale-types": SaleTypesDemo,
  "room-fun": ReactionsDemo,
  "my-squad": SquadDemo,
  lots: (p) => <CsvDemo {...p} />,
  "league-setup": (p) => <CsvDemo {...p} league />,
  progress: ProgressDemo,
  look: ThemeDemo,
  create: CreateDemo,
  rules: RulesDemo,
  photos: PhotosDemo,
  "join-league": JoinLeagueDemo,
  "league-bid": LeagueBidDemo,
  practice: PracticeDemo,
  "run-room": RunRoomDemo,
  games: GamesDemo,
  season: SeasonDemo,
};

export default function TopicDemo({ id, onStep }: { id: DemoId; onStep: Step }) {
  const Demo = DEMOS[id];
  return <Demo onStep={onStep} />;
}
