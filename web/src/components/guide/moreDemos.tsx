import { useMemo, useRef, useState } from "react";
import { CheckCircleIcon, FileImageIcon, MegaphoneIcon, PushPinIcon } from "@phosphor-icons/react";
import { money } from "../../lib/format";
import { bidIncrement, minNextBid } from "../../lib/bidding";
import { durationLabel, INCREMENT_PRESETS, SNIPE_WINDOWS, TEMPLATES, type TemplateKey } from "../../lib/templates";
import { planPhotos, titleFromGroup } from "../../lib/bulkPhotos";
import { freeColors, LEAGUE_DEFAULTS, LEAGUE_INCREMENTS, leagueMaxBid, maxBidReason, teamCode } from "../../lib/useLeagueTeams";
import { BINGO_EVENTS, bingoCard, bingoHits, bingoLine, type PulseEvent } from "../../lib/fun";
import { formatScoring, parseScoring, teamTotals, type TeamScore } from "../../lib/leagueMatches";
import { serverNow } from "../../lib/clock";
import type { Lot } from "../../lib/types";
import { LotCard } from "../LotCard";
import { HammerCount } from "../live/HammerCount";
import { TeamChip } from "../league/TeamChip";
import { MockDraft } from "../league/MockDraft";
import { DemoStage, useLater, useScript, type Beat } from "./DemoStage";
import { fromNow, RIVAL, sampleAuction, sampleLot, sampleTeam } from "./samples";

/*
 * More guide demos, built the same way as demos.tsx: the app's own templates,
 * bid steps, photo matching, team colours, league purse rules, bingo, scoring
 * and practice draft, on sample data. Nothing here talks to the server.
 */

type Step = (step: number | null) => void;

/** Types `text` into a field one character at a time. */
function useTyper() {
  const later = useLater();
  return (text: string, set: (v: string) => void, every = 90) => text.split("").forEach((_, i) => later(() => set(text.slice(0, i + 1)), every * i));
}

// ---------------------------------------------------------------------------
// Create an auction: the real templates and what each one sets up.

const CREATE_BEATS: Beat[] = [
  { ms: 3000, say: "Selling online over a few days? Timed: every lot closes at the end.", point: '[data-tpl="timed"]', tap: true, step: 0 },
  { ms: 3000, say: "Running a live show? Lot by lot: each closes a minute after the last.", point: '[data-tpl="rolling"]', tap: true, step: 0 },
  { ms: 3000, say: "First-time bidders, like a school fundraiser? One-tap bidding.", point: '[data-tpl="simple"]', tap: true, step: 0 },
  { ms: 3200, say: "Each template only fills in the rules. You can change every one later.", point: '[data-demo="tpl-rules"]', step: 1 },
];

export function CreateDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={CREATE_BEATS} onStep={onStep}>{(acted) => <CreateScene acted={acted} />}</DemoStage>;
}

function CreateScene({ acted }: { acted: number }) {
  const [key, setKey] = useState<TemplateKey>("timed");
  useScript(acted, { 0: () => setKey("timed"), 1: () => setKey("rolling"), 2: () => setKey("simple") });
  const tpl = TEMPLATES.find((x) => x.key === key)!;
  const s = tpl.settings;
  const snipe = SNIPE_WINDOWS.find((w) => w.seconds === (s.anti_snipe_seconds ?? 0))?.label ?? `${s.anti_snipe_seconds}s`;
  const rules: [string, string][] =
    tpl.mode === "league"
      ? [
          ["Purse per team", money(s.league?.purse, { ...s, compact: true })],
          ["Squad size", `up to ${s.league?.squad_max} players`],
          ["Timer per player", `${s.league?.lot_seconds}s, ${s.league?.bid_seconds}s after each bid`],
          ["Bid steps", "lakhs and crores"],
        ]
      : [
          ["Each lot takes bids for", durationLabel(s.lot_duration_minutes ?? 0)],
          ["Lots close", s.lot_stagger_seconds ? `one after another, ${s.lot_stagger_seconds}s apart` : "all together"],
          ["A late bid adds", snipe === "Off" ? "no time (anti-snipe off)" : snipe],
          ["Bidders can", s.custom_bids === false ? "only tap to bid the next step" : "tap, type an amount or set an auto-bid"],
          ["Chat", s.chat?.enabled === false ? "off" : "on"],
        ];
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Templates">
        {TEMPLATES.map((x) => (
          <button
            key={x.key}
            type="button"
            data-tpl={x.key}
            onClick={() => setKey(x.key)}
            aria-pressed={key === x.key}
            className={`rounded-xl p-3 text-left text-sm ring-1 transition ${key === x.key ? "bg-brand-400/15 ring-brand-500" : "bg-white ring-[var(--line)] hover:ring-brand-300"}`}
          >
            <span className="block font-semibold">{x.title}</span>
            <span className="mt-0.5 block text-xs text-stone-500">{x.bestFor}</span>
          </button>
        ))}
      </div>
      <div key={key} data-demo="tpl-rules" className="animate-rise card space-y-2 p-4 text-sm">
        <p className="font-display text-lg font-extrabold">{tpl.title}</p>
        <p className="text-stone-600">{tpl.blurb}</p>
        <dl className="space-y-1.5 pt-1">
          {rules.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-stone-500">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rules: the real bid-step tables and anti-snipe choices.

const RULES_BEATS: Beat[] = [
  { ms: 2800, say: "Bid steps: how much each new bid must add. They grow with the price.", point: '[data-demo="ladder"]', step: 0 },
  { ms: 3000, say: "At ₹950 the next bid is ₹960. Past ₹1,000 the step grows to ₹50.", point: "#demo-price", step: 0 },
  { ms: 3000, say: "Cheap lots? Small steps keep bidding gentle.", point: '[data-preset="fine"]', tap: true, step: 0 },
  { ms: 3200, say: "Anti-snipe: a bid in the last seconds adds this much time.", point: '[data-snipe="30"]', tap: true, step: 1 },
];

export function RulesDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={RULES_BEATS} onStep={onStep}>{(acted) => <RulesScene acted={acted} />}</DemoStage>;
}

function RulesScene({ acted }: { acted: number }) {
  const [preset, setPreset] = useState("standard");
  const [price, setPrice] = useState("950");
  const [snipe, setSnipe] = useState(0);
  const type = useTyper();
  useScript(acted, { 1: () => type("1200", setPrice, 160), 2: () => setPreset("fine"), 3: () => setSnipe(30) });
  const table = INCREMENT_PRESETS.find((p) => p.key === preset)!.table;
  const settings = { currency: "INR", increments: table };
  // The next five bids from the typed price, each from the real increment table.
  const ladder = useMemo(() => {
    const out: number[] = [];
    let at = Number(price) || 0;
    for (let i = 0; i < 5; i++) {
      at = minNextBid({ current_bid: at, start_price: 0 }, settings);
      out.push(at);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settings is derived from preset
  }, [price, preset]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Bid steps">
          {INCREMENT_PRESETS.filter((p) => p.key !== "league").map((p) => (
            <button key={p.key} type="button" data-preset={p.key} className={`tab ${preset === p.key ? "tab-active" : ""}`} aria-pressed={preset === p.key} onClick={() => setPreset(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="demo-price" className="label">
            Current bid
          </label>
          <input id="demo-price" className="input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
        </div>
        <div>
          <p className="label">Anti-snipe</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Anti-snipe">
            {SNIPE_WINDOWS.map((w) => (
              <button key={w.seconds} type="button" data-snipe={w.seconds} className={`tab ${snipe === w.seconds ? "tab-active" : ""}`} aria-pressed={snipe === w.seconds} onClick={() => setSnipe(w.seconds)}>
                {w.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-600">
            {snipe ? `A bid in the last ${w(snipe)} resets the clock to ${w(snipe)}, so nobody wins by a last-second bid.` : "Off: the lot closes exactly on time, even right after a bid."}
          </p>
        </div>
      </div>
      <div data-demo="ladder" className="card p-4">
        <p className="text-sm text-stone-500">
          Step now: <strong className="text-stone-900">{money(bidIncrement(Number(price) || 0, settings), settings)}</strong>. The next bids:
        </p>
        <ol className="mt-2 space-y-1">
          {ladder.map((a, i) => (
            <li key={`${preset}-${price}-${i}`} className="animate-rise flex items-center justify-between rounded-lg bg-stone-50 px-3 py-1.5 text-sm" style={{ animationDelay: `${i * 60}ms` }}>
              <span className="text-stone-500">Bid {i + 1}</span>
              <span className="font-display font-extrabold tabular-nums">{money(a, settings)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
const w = (s: number) => (s >= 60 ? `${s / 60} min` : `${s} seconds`);

// ---------------------------------------------------------------------------
// Photos: drop a folder of pictures; each file finds its lot by number or name.

const PHOTO_LOTS = [
  { id: "p1", position: 0, title: "Brass lamp" },
  { id: "p2", position: 1, title: "Kalighat scroll" },
  { id: "p3", position: 2, title: "Silver rupee" },
];
const PHOTO_FILES = ["1.jpg", "1-2.jpg", "kalighat-scroll_back.jpg", "3 front.png", "tea set.jpg", "tea set 2.jpg"];

const PHOTO_BEATS: Beat[] = [
  { ms: 2800, say: "Name your photos by lot number or lot title, then drop them all at once.", point: '[data-demo="files"]', step: 0 },
  { ms: 3000, say: "Drop.", point: '[data-demo="drop"]', tap: true, step: 0 },
  { ms: 3400, say: "\"1.jpg\" and \"1-2.jpg\" go to lot 1. \"kalighat-scroll_back\" finds its lot by title.", point: '[data-lot="p1"]', step: 1 },
  { ms: 3000, say: "Photos that match nothing become a new lot, named from the file.", point: '[data-lot="new"]', step: 2 },
];

export function PhotosDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={PHOTO_BEATS} onStep={onStep}>{(acted) => <PhotosScene acted={acted} />}</DemoStage>;
}

function PhotosScene({ acted }: { acted: number }) {
  const [dropped, setDropped] = useState(false);
  useScript(acted, { 1: () => setDropped(true) });
  const plan = useMemo(() => planPhotos(PHOTO_FILES.map((n) => new File([""], n, { type: n.endsWith(".png") ? "image/png" : "image/jpeg" })), PHOTO_LOTS), []);
  const into = (id: string) => plan.filter((p) => p.target.kind === "lot" && p.target.lotId === id);
  const fresh = plan.filter((p) => p.target.kind === "new");
  const group = fresh[0]?.target.kind === "new" ? fresh[0].target.group : "";
  const why = { number: "by number", title: "by title", none: "" } as const;

  const chip = (name: string, reason?: keyof typeof why, i = 0) => (
    <span key={name} className={`chip gap-1 bg-white font-mono text-[11px] text-stone-700 ring-1 ring-[var(--line)] ${dropped ? "animate-rise" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
      <FileImageIcon size={12} aria-hidden="true" /> {name}
      {reason && why[reason] && <span className="font-sans text-[10px] text-brand-700">{why[reason]}</span>}
    </span>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
      <button
        type="button"
        data-demo="drop"
        onClick={() => setDropped(true)}
        className={`rounded-2xl border-2 border-dashed p-4 text-left transition ${dropped ? "border-[var(--line)] opacity-60" : "border-brand-400 bg-brand-400/5"}`}
      >
        <span className="block text-sm font-semibold">{dropped ? "Dropped" : "Drop photos here"}</span>
        <span data-demo="files" className="mt-2 flex flex-wrap gap-1.5">
          {!dropped && PHOTO_FILES.map((n) => chip(n))}
        </span>
      </button>
      <ul className="space-y-2">
        {PHOTO_LOTS.map((l) => (
          <li key={l.id} data-lot={l.id} className="card p-3">
            <p className="text-sm font-semibold">
              <span className="text-stone-500 tabular-nums">#{l.position + 1}</span> {l.title}
            </p>
            <p className="mt-1.5 flex min-h-6 flex-wrap gap-1.5">{dropped ? into(l.id).map((p, i) => chip(p.file.name, p.reason, i)) : <span className="text-xs text-stone-400">No photos yet</span>}</p>
          </li>
        ))}
        {dropped && fresh.length > 0 && (
          <li data-lot="new" className="animate-rise card p-3 ring-2 ring-brand-400/50">
            <p className="text-sm font-semibold">
              <span className="chip mr-1 bg-brand-400/15 py-0 text-[10px] text-brand-700">New lot</span> {titleFromGroup(group)}
            </p>
            <p className="mt-1.5 flex flex-wrap gap-1.5">{fresh.map((p, i) => chip(p.file.name, undefined, i))}</p>
          </li>
        )}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Join a league: name, the automatic short code, and a colour nobody has taken.

const TAKEN = [
  { name: "Harbour Hawks", short_name: "HH", color: "#ef4444" },
  { name: "Desert Foxes", short_name: "DF", color: "#3b82f6" },
];

const JOIN_BEATS: Beat[] = [
  { ms: 2600, say: "Type your team name. The short code fills itself in.", point: "#demo-team", step: 1 },
  { ms: 2400, say: "Pick a colour. Colours other teams took are not offered.", point: '[data-swatch="2"]', tap: true, step: 1 },
  { ms: 2800, say: "Join, and your team appears with the others.", point: '[data-demo="join"]', tap: true, step: 2 },
];

export function JoinLeagueDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={JOIN_BEATS} onStep={onStep}>{(acted) => <JoinScene acted={acted} />}</DemoStage>;
}

function JoinScene({ acted }: { acted: number }) {
  const [name, setName] = useState("");
  const free = freeColors(8, TAKEN.map((x) => x.color));
  const [color, setColor] = useState(free[0]);
  const [joined, setJoined] = useState(false);
  const type = useTyper();
  useScript(acted, { 0: () => type("Coastal Kites", setName), 1: () => setColor(free[2]), 2: () => setJoined(true) });
  const me = { name: name || "Your team", short_name: teamCode(name) || "YT", color };
  const teams = joined ? [...TAKEN, me] : TAKEN;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center gap-3">
        <TeamChip team={me} size="lg" />
        <div className="min-w-0 flex-1">
          <label htmlFor="demo-team" className="label">
            Team name
          </label>
          <input id="demo-team" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Coastal Kites" disabled={joined} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Team colour">
        {free.map((c, i) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={color === c}
            aria-label={`Colour ${i + 1}`}
            data-swatch={i}
            disabled={joined}
            onClick={() => setColor(c)}
            className={`h-8 w-8 rounded-full ring-offset-2 transition ${color === c ? "ring-2 ring-stone-900" : ""}`}
            style={{ background: c }}
          />
        ))}
      </div>
      {!joined ? (
        <button type="button" data-demo="join" className="btn-primary w-full" onClick={() => setJoined(true)}>
          Join league
        </button>
      ) : (
        <ul className="space-y-1.5" aria-label="Teams">
          {teams.map((x, i) => (
            <li key={x.short_name + i} className={`flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-[var(--line)] ${x === me ? "animate-rise ring-brand-400" : ""}`}>
              <TeamChip team={x} /> {x.name} {x === me && <span className="ml-auto text-xs font-semibold text-brand-700">You</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bid for players: the league's bid buttons, purse and max-bid rule.

const LEAGUE_BEATS: Beat[] = [
  { ms: 2800, say: "A player on the block. Each button bids a different amount.", point: '[data-demo="options"]', step: 0 },
  { ms: 2400, say: "Tap one to bid.", point: '[data-opt="0"]', tap: true, step: 0 },
  { ms: 2600, say: `${RIVAL}'s team bids more. A red banner tells you straight away.`, point: '[data-demo="outbid"]', step: 2 },
  { ms: 3400, say: "Now the price is above your max bid: part of your purse is kept to fill your squad.", point: '[data-demo="limit"]', step: 1 },
];

export function LeagueBidDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={LEAGUE_BEATS} onStep={onStep}>{(acted) => <LeagueBidScene acted={acted} />}</DemoStage>;
}

function LeagueBidScene({ acted }: { acted: number }) {
  const settings = { currency: "INR", compact: true, increments: LEAGUE_INCREMENTS };
  const league = { ...LEAGUE_DEFAULTS, squad_min: 5, min_base: 2_000_000 };
  const team = sampleTeam({ purse_left: 22_000_000 });
  const squad = 1;
  const [lot, setLot] = useState(() => sampleLot({ title: "Arjun Rao", start_price: 2_000_000, current_bid: 9_000_000, custom_fields: { Role: "Batter" } }));
  const [lead, setLead] = useState<"you" | "rival" | null>("rival");
  const later = useLater();
  const limit = leagueMaxBid(team.purse_left, squad, league);
  const min = minNextBid(lot, settings);
  const step = bidIncrement(Number(lot.current_bid ?? lot.start_price), settings);
  const options = [min, min + step, min + step * 3];
  const bid = (amount: number, who: "you" | "rival") => {
    setLot((l) => ({ ...l, current_bid: amount, bid_count: l.bid_count + 1 }));
    setLead(who);
  };
  useScript(acted, {
    1: () => bid(options[0], "you"),
    2: () => bid(minNextBid({ current_bid: options[0], start_price: 0 }, settings) + step * 2, "rival"),
    3: () => bid(16_500_000, "rival"),
  });
  // By hand: the rival answers once, then stops.
  const answered = useRef(false);
  const cur = useRef(lot);
  cur.current = lot;
  const tap = (amount: number) => {
    bid(amount, "you");
    if (answered.current) return;
    answered.current = true;
    later(() => {
      if (Number(cur.current.current_bid) === amount) bid(minNextBid(cur.current, settings), "rival");
    }, 1200);
  };
  const blocked = min > limit.max;

  return (
    <div className="mx-auto max-w-md space-y-3">
      {lead === "rival" && acted >= 2 && (
        <p data-demo="outbid" className="animate-rise rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white">
          Outbid: Harbour Hawks bid {money(lot.current_bid, settings)}
        </p>
      )}
      <div className="card p-4">
        <p className="text-xs text-stone-500">On the block</p>
        <p className="font-display text-xl font-extrabold">
          {lot.title} <span className="text-sm font-normal text-stone-500">Batter</span>
        </p>
        <p key={lot.current_bid} className="animate-bump font-display text-3xl font-extrabold tabular-nums">
          {money(lot.current_bid, settings)}
        </p>
        <p className="text-xs text-stone-500">{lead === "you" ? "You lead" : "Harbour Hawks lead"}</p>
        <div data-demo="options" className="mt-3 grid grid-cols-3 gap-2">
          {options.map((a, i) => (
            <button key={a} type="button" data-opt={i} className="btn-accent px-2 py-2 text-sm tabular-nums" disabled={blocked || a > limit.max || lead === "you"} onClick={() => tap(a)}>
              {money(a, settings)}
            </button>
          ))}
        </div>
      </div>
      <div data-demo="limit" className={`rounded-xl px-3 py-2 text-sm ring-1 ${blocked ? "bg-amber-50 text-amber-900 ring-amber-300" : "bg-white text-stone-600 ring-[var(--line)]"}`}>
        <p className="flex justify-between">
          <span>Purse left</span> <strong className="tabular-nums">{money(team.purse_left, settings)}</strong>
        </p>
        <p className="flex justify-between">
          <span>
            Squad {squad} of at least {league.squad_min}
          </span>
          <span className="tabular-nums">Max bid {money(limit.max, settings)}</span>
        </p>
        {blocked && <p className="animate-rise mt-1.5 font-medium">{maxBidReason(limit, team.purse_left, settings)}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Practice draft: the real one, against bots, with sample players.

export function PracticeDemo({ onStep }: { onStep: Step }) {
  const auction = sampleAuction({ mode: "league", settings: { currency: "INR", compact: true, league: { ...LEAGUE_DEFAULTS, purse: 100_000_000, squad_max: 4 } } });
  const [lots] = useState<Lot[]>(() =>
    [
      ["Arjun Rao", 2_000_000],
      ["Kabir Shah", 1_500_000],
      ["Leo Mendes", 3_000_000],
      ["Dev Iyer", 1_000_000],
      ["Sam Okafor", 2_500_000],
      ["Ravi Nair", 500_000],
    ].map(([title, start], i) => sampleLot({ title: String(title), start_price: Number(start), position: i, status: "pending" })),
  );
  return (
    <DemoStage beats={[]} onStep={onStep} label="Try it">
      {() => (
        <div className="space-y-3 text-center">
          <p className="text-sm text-stone-600">Six sample players, three bot teams, a ₹10 crore purse. Nothing is saved.</p>
          <MockDraft auction={auction} lots={lots} />
        </div>
      )}
    </DemoStage>
  );
}

// ---------------------------------------------------------------------------
// Run the room: pin, spotlight, add time, close with 3-2-1.

const ROOM_BEATS: Beat[] = [
  { ms: 2800, say: "Pin an announcement. Every viewer sees it at the top of the room.", point: '[data-host="pin"]', tap: true, step: 0 },
  { ms: 2800, say: "Spotlight a lot to open it on every screen.", point: '[data-host="spot"]', tap: true, step: 1 },
  { ms: 2600, say: "Bidding is hot? Add 30 seconds.", point: '[data-host="add"]', tap: true, step: 2 },
  { ms: 5200, say: "Ready to sell? Close it with a 3-2-1 that everyone sees.", point: '[data-host="close"]', tap: true, step: 2 },
];

export function RunRoomDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={ROOM_BEATS} onStep={onStep}>{(acted) => <RoomScene acted={acted} />}</DemoStage>;
}

function RoomScene({ acted }: { acted: number }) {
  const auction = sampleAuction();
  const [lot, setLot] = useState(() => sampleLot({ title: "Signed cricket bat", start_price: 5000, current_bid: 8200, bid_count: 9, ends_at: fromNow(45_000) }));
  const [pinned, setPinned] = useState(false);
  const [spot, setSpot] = useState(false);
  const later = useLater();
  const add = () => setLot((l) => ({ ...l, ends_at: new Date(Math.max(serverNow(), new Date(l.ends_at ?? 0).getTime()) + 30_000).toISOString() }));
  const close = () => {
    setLot((l) => ({ ...l, ends_at: new Date(serverNow() + 3_400).toISOString() }));
    later(() => setLot((l) => ({ ...l, status: "sold" })), 3_500);
  };
  useScript(acted, { 0: () => setPinned(true), 1: () => setSpot(true), 2: add, 3: close });
  const open = lot.status === "open";

  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
      <div className="space-y-2">
        {pinned && (
          <p className="animate-rise flex items-center gap-2 rounded-xl bg-ink px-3 py-2 text-sm text-white">
            <PushPinIcon size={14} weight="fill" className="text-brand-400" aria-hidden="true" /> The bat was signed by the whole 2011 team.
          </p>
        )}
        <div className={`relative rounded-[18px] transition ${spot ? "ring-4 ring-brand-400/70" : ""}`}>
          <LotCard lot={lot} auction={auction} leader="Meera" mine={false} biddable={false} busy={false} onOpen={() => {}} onBid={() => {}} />
          {spot && <span className="chip animate-rise absolute -top-3 right-3 bg-brand-400 text-ink">Spotlight: open on every screen</span>}
          <div className="pointer-events-none absolute -inset-3">
            <HammerCount endsAt={lot.ends_at} active={open} />
          </div>
        </div>
      </div>
      <div className="flex flex-row flex-wrap gap-2 sm:w-40 sm:flex-col" role="group" aria-label="Host controls">
        <button type="button" data-host="pin" className="btn-ghost justify-start gap-2 px-3 py-2 text-sm" onClick={() => setPinned((p) => !p)}>
          <MegaphoneIcon size={14} aria-hidden="true" /> {pinned ? "Unpin" : "Pin message"}
        </button>
        <button type="button" data-host="spot" className="btn-ghost justify-start px-3 py-2 text-sm" onClick={() => setSpot((p) => !p)}>
          Spotlight
        </button>
        <button type="button" data-host="add" className="btn-ghost justify-start px-3 py-2 text-sm" disabled={!open} onClick={add}>
          +30 seconds
        </button>
        <button type="button" data-host="close" className="btn-primary justify-start px-3 py-2 text-sm" disabled={!open} onClick={close}>
          Close 3-2-1
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Games: the real bingo card, hits and winning line.

/** A bingo card (from the real card maker) with a line this demo can complete. */
const EASY = ["first_bid", "double", "unsold", "ten_bids", "extend"];
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function demoCard() {
  for (let i = 0; i < 500; i++) {
    const card = bingoCard(`guide-${i}`);
    const line = LINES.find((l) => l.every((k) => EASY.includes(card[k])));
    if (line) return { card, need: line.map((k) => card[k]) };
  }
  return { card: bingoCard("guide"), need: [] as string[] };
}

const BINGO_BEATS: Beat[] = [
  { ms: 3000, say: "Your bingo card: nine things that might happen tonight.", point: '[data-demo="bingo"]', step: 0 },
  { ms: 2600, say: "Something happens in the room, and its square lights up by itself.", point: '[data-hit="0"]', step: 1 },
  { ms: 2400, say: "Another one...", point: '[data-hit="1"]', step: 1 },
  { ms: 3200, say: "Three in a row: bingo. Claim it before anyone else.", point: '[data-demo="claim"]', step: 2 },
];

export function GamesDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={BINGO_BEATS} onStep={onStep}>{(acted) => <BingoScene acted={acted} />}</DemoStage>;
}

/** Lots and live events that make one bingo square happen. */
function happen(key: string, lots: Lot[], events: PulseEvent[]): [Lot[], PulseEvent[]] {
  const at = serverNow();
  const id = `bingo-${key}`;
  switch (key) {
    case "first_bid":
      return [[...lots, sampleLot({ id, bid_count: 1, current_bid: 2000 })], [...events, { lotId: id, at, kind: "bid", amount: 2000 }]];
    case "double":
      return [[...lots, sampleLot({ id, start_price: 1000, current_bid: 2400, bid_count: 6, status: "sold" })], events];
    case "unsold":
      return [[...lots, sampleLot({ id, status: "unsold" })], events];
    case "ten_bids":
      return [[...lots, sampleLot({ id, bid_count: 11, current_bid: 4000 })], events];
    default:
      return [lots, [...events, { lotId: id, at, kind: "extend" }]];
  }
}

function BingoScene({ acted }: { acted: number }) {
  const [{ card, need }] = useState(demoCard);
  const [state, setState] = useState<[Lot[], PulseEvent[]]>([[], []]);
  const [claimed, setClaimed] = useState(false);
  const push = (key: string) => setState(([l, e]) => happen(key, l, e));
  useScript(acted, { 1: () => push(need[0]), 2: () => push(need[1]), 3: () => push(need[2]) });
  const hits = bingoHits(...state);
  const line = bingoLine(card, hits);
  const label = (k: string) => BINGO_EVENTS.find((e) => e.key === k)?.label ?? k;
  const next = need.find((k) => !hits.has(k));

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div data-demo="bingo" className="grid grid-cols-3 gap-1.5">
        {card.map((k, i) => {
          const on = hits.has(k);
          const win = line?.includes(i);
          return (
            <div
              key={k}
              data-hit={need.indexOf(k) >= 0 ? need.indexOf(k) : undefined}
              className={`flex min-h-16 items-center justify-center rounded-xl p-2 text-center text-[11px] leading-tight font-medium transition ${win ? "bg-brand-400 text-ink" : on ? "bg-brand-400/25 text-stone-900" : "bg-white text-stone-600 ring-1 ring-[var(--line)]"}`}
            >
              {on && !win && <CheckCircleIcon size={12} weight="fill" className="mr-1 shrink-0 text-brand-700" aria-hidden="true" />}
              {label(k)}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" data-demo="claim" className="btn-primary flex-1" disabled={!line || claimed} onClick={() => setClaimed(true)}>
          {claimed ? "Claimed: first in the room" : "Bingo!"}
        </button>
        {!line && next && (
          <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => push(next)}>
            Make something happen
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Season table: the real scoring rules and team totals.

const SEASON_TEAMS = [
  { id: "t1", name: "Coastal Kites", short_name: "CK", color: "#f59e0b" },
  { id: "t2", name: "Harbour Hawks", short_name: "HH", color: "#ef4444" },
  { id: "t3", name: "Desert Foxes", short_name: "DF", color: "#3b82f6" },
];
/** What each team's players did in each match. */
const MATCH_STATS: Record<string, { runs: number; wickets: number; catches: number }>[] = [
  { t1: { runs: 164, wickets: 3, catches: 2 }, t2: { runs: 151, wickets: 6, catches: 4 }, t3: { runs: 120, wickets: 2, catches: 1 } },
  { t1: { runs: 188, wickets: 5, catches: 3 }, t2: { runs: 97, wickets: 2, catches: 2 }, t3: { runs: 176, wickets: 7, catches: 5 } },
];

const SEASON_BEATS: Beat[] = [
  { ms: 3200, say: "Set how many points each thing is worth.", point: "#demo-scoring", step: 1 },
  { ms: 3000, say: "Record match 1: each team's points come from its players' stats.", point: '[data-demo="record"]', tap: true, step: 1 },
  { ms: 3400, say: "Record match 2. The table re-sorts by total points.", point: '[data-demo="record"]', tap: true, step: 1 },
  { ms: 2600, say: "Share the table's link: it updates after every match.", point: '[data-demo="table"]', step: 2 },
];

export function SeasonDemo({ onStep }: { onStep: Step }) {
  return <DemoStage beats={SEASON_BEATS} onStep={onStep}>{(acted) => <SeasonScene acted={acted} />}</DemoStage>;
}

function SeasonScene({ acted }: { acted: number }) {
  const [rules, setRules] = useState("");
  const [played, setPlayed] = useState(0);
  const type = useTyper();
  useScript(acted, { 0: () => type("runs: 1, wickets: 25, catches: 10", setRules, 45), 1: () => setPlayed(1), 2: () => setPlayed(2) });
  const scoring = parseScoring(rules || "runs: 1, wickets: 25, catches: 10");
  const scores: TeamScore[] = MATCH_STATS.slice(0, played).flatMap((m, i) =>
    Object.entries(m).map(([team_id, st]) => ({
      match_id: `m${i + 1}`,
      team_id,
      points: Object.entries(st).reduce((sum, [k, v]) => sum + v * (scoring[k] ?? 0), 0),
      captain_lot_id: null,
      vice_lot_id: null,
    })),
  );
  const totals = teamTotals(scores);
  const table = [...SEASON_TEAMS].sort((a, b) => (totals.get(b.id)?.points ?? 0) - (totals.get(a.id)?.points ?? 0));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div>
          <label htmlFor="demo-scoring" className="label">
            Scoring
          </label>
          <input id="demo-scoring" className="input font-mono text-sm" value={rules} onChange={(e) => setRules(e.target.value)} placeholder="runs: 1, wickets: 25" />
          <p className="mt-1 text-xs text-stone-500">Read as: {formatScoring(scoring) || "nothing yet"}</p>
        </div>
        <button type="button" data-demo="record" className="btn-ghost w-full py-2 text-sm" disabled={played >= MATCH_STATS.length} onClick={() => setPlayed((p) => p + 1)}>
          {played >= MATCH_STATS.length ? "All sample matches recorded" : `Record match ${played + 1}`}
        </button>
      </div>
      <div data-demo="table" className="card p-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-stone-500">
              <th className="py-1 font-medium">#</th>
              <th className="py-1 font-medium">Team</th>
              <th className="py-1 text-right font-medium">Played</th>
              <th className="py-1 text-right font-medium">Points</th>
            </tr>
          </thead>
          <tbody>
            {table.map((tm, i) => (
              <tr key={`${tm.id}-${played}`} className="animate-rise border-t border-[var(--line)]" style={{ animationDelay: `${i * 70}ms` }}>
                <td className="py-1.5 tabular-nums">{i + 1}</td>
                <td className="py-1.5">
                  <span className="flex items-center gap-2">
                    <TeamChip team={tm} /> {tm.name}
                  </span>
                </td>
                <td className="py-1.5 text-right tabular-nums">{totals.get(tm.id)?.matches ?? 0}</td>
                <td className="py-1.5 text-right font-display font-extrabold tabular-nums">{totals.get(tm.id)?.points ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
