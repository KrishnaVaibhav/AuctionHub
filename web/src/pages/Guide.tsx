import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import {
  ArrowsLeftRightIcon,
  BellIcon,
  BroadcastIcon,
  CalendarDotsIcon,
  CaretDownIcon,
  ChartBarIcon,
  ChatsCircleIcon,
  CodeIcon,
  CrownSimpleIcon,
  DownloadSimpleIcon,
  EyeIcon,
  GavelIcon,
  HandCoinsIcon,
  HandshakeIcon,
  ImagesIcon,
  LightningIcon,
  LockIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PlusCircleIcon,
  QuestionIcon,
  ShareNetworkIcon,
  ShieldCheckIcon,
  SmileyIcon,
  StarIcon,
  StorefrontIcon,
  TagIcon,
  TimerIcon,
  TrophyIcon,
  UserCircleIcon,
  UsersThreeIcon,
  WebhooksLogoIcon,
  PlayIcon,
  type Icon,
} from "@phosphor-icons/react";
import { Masthead } from "../components/Masthead";
import { EmptyState } from "../components/EmptyState";
import { Skeleton } from "../components/Skeleton";
import { hasDemo, WIDE_DEMOS, type DemoId } from "../components/guide/demoIds";

// The live demos load only when a topic with one is opened.
const TopicDemo = lazy(() => import("../components/guide/demos"));
import { usePageTitle } from "../lib/usePageTitle";
import { t } from "../lib/i18n";

/** One how-to: a title, what it is for, and the steps. `id` is its link (/guide#id). */
type Topic = { id: string; icon: Icon; title: string; what: string; steps?: ReactNode[]; tip?: string };
type Role = { id: string; icon: Icon; title: string; who: string; topics: Topic[] };

export const ROLES: Role[] = [
  {
    id: "bidders",
    icon: HandCoinsIcon,
    title: "Bidders",
    who: "You want to buy something in an auction.",
    topics: [
      {
        id: "find",
        icon: MagnifyingGlassIcon,
        title: "Find an auction",
        what: "Browse what is live now, coming up, or ended.",
        steps: [
          <>Open <Link to="/">Auctions</Link>. Switch between Live now, Upcoming and Ended.</>,
          "Pick a category or search by name.",
          "Open a private auction with the invite link or code the host gave you.",
        ],
      },
      {
        id: "bid",
        icon: GavelIcon,
        title: "Place a bid",
        what: "Bids go up in steps the host sets. The highest bid when the clock ends wins.",
        steps: [
          "Sign in, open the auction, then open a lot.",
          "Tap the bid button to bid the next step, or type your own amount.",
          "You see at once if you are winning or outbid. A bid is a promise to buy at that price.",
        ],
        tip: "From the lot grid, the gold Bid button on each card places the next step without opening the lot.",
      },
      {
        id: "autobid",
        icon: LightningIcon,
        title: "Auto-bid",
        what: "Set the most you will pay. AuctionHub bids the smallest step for you, only when someone outbids you.",
        steps: [
          "On a lot, set your maximum in the auto-bid box.",
          "Your maximum stays secret. Raise it any time.",
          "If someone else's maximum is higher, you are told right away.",
        ],
      },
      {
        id: "sale-types",
        icon: TagIcon,
        title: "Sale types",
        what: "Hosts can choose how each lot sells.",
        steps: [
          <><strong>Standard bidding:</strong> bids go up; auto-bid and anti-snipe apply.</>,
          <><strong>Dutch:</strong> the price falls on a timer; the first person to accept buys.</>,
          <><strong>Sealed bid:</strong> bids stay hidden until the lot closes; the highest wins.</>,
          <><strong>Make an offer:</strong> send an offer; the host accepts or declines it.</>,
          <><strong>Buy now:</strong> when a lot shows a buy-now price, you can end it at that price.</>,
        ],
      },
      {
        id: "snipe",
        icon: TimerIcon,
        title: "Anti-snipe and the last seconds",
        what: "A late bid adds time, so nobody wins by a second. The room counts down \"Going once, going twice\" at the end.",
        tip: "A reserve price is a hidden minimum. Below it, the lot shows \"Reserve not met\" and may not sell.",
      },
      {
        id: "watch",
        icon: StarIcon,
        title: "Watch lots and get alerts",
        what: "Keep an eye on lots without bidding.",
        steps: [
          "Tap the star on a lot to watch it. It appears under My bids, then Watching.",
          "Tap the bell in the top bar and allow notifications to hear when you are outbid, a lot is closing, or you won.",
          "Follow a host on their profile to hear when they open their next public auction.",
        ],
      },
      {
        id: "my-bids",
        icon: TrophyIcon,
        title: "My bids, wins and paying",
        what: "Everything you bid on, in one place.",
        steps: [
          <>Open <Link to="/me">My bids</Link>: Active, Won, Not won and Watching.</>,
          "When you win, open the lot to message the host privately and agree payment and delivery.",
          "AuctionHub does not take payments. Pay the host the way you both agree.",
          "After the sale, rate the trade so others know who to trust.",
        ],
      },
      {
        id: "room-fun",
        icon: SmileyIcon,
        title: "Chat, reactions and games",
        what: "When the host turns them on: chat, floating emoji reactions, guess the price, bingo cards, pick'em and private watch parties with friends.",
        tip: "Points, XP and badges are for fun. They have no cash value.",
      },
    ],
  },
  {
    id: "team-owners",
    icon: CrownSimpleIcon,
    title: "Team owners (leagues)",
    who: "You run a team in a player auction: a purse, a squad to fill.",
    topics: [
      {
        id: "join-league",
        icon: UsersThreeIcon,
        title: "Join a league",
        what: "Create your team before the auction starts.",
        steps: [
          "Open the league link from your host and sign in.",
          "Enter a team name and a short code, pick a free colour, then Join.",
          "Your team shows in Teams. The host may set retained players before bidding.",
        ],
      },
      {
        id: "league-bid",
        icon: GavelIcon,
        title: "Bid for players",
        what: "One player at a time goes on the block. Bid from your purse until the timer runs out.",
        steps: [
          "Tap one of the amount buttons, or type your own amount when custom bids are on.",
          "Your max bid keeps enough money back to fill your minimum squad. The app explains when a bid is not allowed.",
          "A red banner tells you when another team outbids you. The last seconds tick and your phone vibrates.",
        ],
        tip: "On a phone, a bid bar sticks to the bottom of the screen while you scroll.",
      },
      {
        id: "my-squad",
        icon: UserCircleIcon,
        title: "My squad",
        what: "See your players, purse left, spent, and the budget per player you still need.",
        steps: ["Open the My squad tab. Tap any player for every photo and detail.", "Tap the player on the block to see their full profile before bidding."],
      },
      {
        id: "rtm",
        icon: HandshakeIcon,
        title: "Retentions and right to match",
        what: "When the host allows them, keep players from a past season, or match the winning bid for a player who was yours.",
      },
      {
        id: "trades",
        icon: ArrowsLeftRightIcon,
        title: "Trades",
        what: "Swap players with another team while the league is paused or after the auction.",
        steps: ["Open the league extras, pick the other team, choose what you give and get, then send the offer."],
      },
      {
        id: "practice",
        icon: LightningIcon,
        title: "Practice draft",
        what: "Try a quick mock auction against bots with the same purse and a short timer. Nothing is saved.",
      },
    ],
  },
  {
    id: "hosts",
    icon: StorefrontIcon,
    title: "Hosts",
    who: "You run an auction: items, a fundraiser, or a league.",
    topics: [
      {
        id: "create",
        icon: PlusCircleIcon,
        title: "Create an auction",
        what: "Start from a template, then fill in the details.",
        steps: [
          <>Open <Link to="/host">Host</Link>, then New auction. Pick a template (for example items, charity, or team league).</>,
          "Name it, add a cover picture and a description with your payment and delivery terms.",
          "Nothing goes live until you say so.",
        ],
      },
      {
        id: "lots",
        icon: ImagesIcon,
        title: "Add lots and photos",
        what: "Each lot has a title, start price, photos or video, and optional details.",
        steps: [
          "In the Lots tab, add lots one by one.",
          "Or import many from a CSV file, then drop in all the photos at once: they match lots by file name.",
          "Use Edit all prices to change start or buy-now prices together.",
        ],
        tip: "Photos are compressed in your browser before upload, so even large phone photos upload fast.",
      },
      {
        id: "rules",
        icon: TimerIcon,
        title: "Rules: timing, steps and sale types",
        what: "In Details & rules: how long each lot takes bids, bid steps, anti-snipe, reserve and buy-now prices, sale type, and whether lots close one after another.",
      },
      {
        id: "visibility",
        icon: LockIcon,
        title: "Public or private",
        what: "Choose who can see the auction in Sharing & team. A private auction needs an invite code, which you can change any time.",
      },
      {
        id: "go-live",
        icon: BroadcastIcon,
        title: "Go live or schedule",
        what: "Press Go live to start now, or Schedule a start time so it opens by itself.",
        steps: [
          "Use Preview as bidder to see what everyone sees.",
          "Paste a YouTube or Twitch link to show your live stream next to the bidding.",
        ],
      },
      {
        id: "run-room",
        icon: MegaphoneIcon,
        title: "Run the room",
        what: "Room controls while live.",
        steps: [
          "Pin an announcement for every viewer.",
          "Spotlight a lot to open it on every screen.",
          "Add time to the open lot, or close it with a 3-2-1 countdown.",
          "Reopen an unsold lot, or pause the auction.",
          "Turn room features on or off: reactions, hype meter, celebrations, sounds, games and watch parties.",
        ],
      },
      {
        id: "results",
        icon: DownloadSimpleIcon,
        title: "Results and after the sale",
        what: "See who won what in Results, download them, and replay the night. Message each winner privately to settle up.",
      },
      {
        id: "share",
        icon: ShareNetworkIcon,
        title: "Share and grow",
        what: "Share the auction link on WhatsApp or anywhere; it shows a preview card. Followers of your profile hear about your next auction.",
      },
    ],
  },
  {
    id: "league-hosts",
    icon: TrophyIcon,
    title: "League hosts",
    who: "You run a player auction for teams (cricket, football, office or college leagues).",
    topics: [
      {
        id: "league-setup",
        icon: UsersThreeIcon,
        title: "Set up the league",
        what: "Pick the team league template, then set the rules.",
        steps: [
          "Purse per team, squad minimum and maximum, max teams, and money kept back per empty slot.",
          "Timer per player, timer after a bid, and the break between players.",
          "Category limits per team, retentions and right-to-match cards.",
          "Add players by hand or from a CSV file, with photos and any details (role, age, stats).",
        ],
      },
      {
        id: "league-run",
        icon: GavelIcon,
        title: "Run the auction",
        what: "Players come up one at a time. From the host strip: add 15 or 30 seconds, close with 3-2-1, or mark sold or skip.",
      },
      {
        id: "season",
        icon: CalendarDotsIcon,
        title: "Fixtures, matches and the season table",
        what: "After the auction, create fixtures, record match results and share the season table link.",
      },
    ],
  },
  {
    id: "team",
    icon: ShieldCheckIcon,
    title: "Co-hosts and moderators",
    who: "You help a host run an auction.",
    topics: [
      {
        id: "cohost",
        icon: UsersThreeIcon,
        title: "Co-hosts",
        what: "The host adds you in Sharing & team. Co-hosts can edit lots and run the room, so one person can edit while another runs the clock.",
      },
      {
        id: "moderate",
        icon: ChatsCircleIcon,
        title: "Moderators",
        what: "Moderators keep chat friendly: remove messages and mute people who break the rules.",
      },
    ],
  },
  {
    id: "power",
    icon: ChartBarIcon,
    title: "Power tools",
    who: "For hosts who run auctions often.",
    topics: [
      { id: "analytics", icon: ChartBarIcon, title: "Analytics", what: "Bids per minute, the busiest lots and how the room behaved, in the auction's Results." },
      { id: "embed", icon: CodeIcon, title: "Embed on your website", what: "A live widget with the lots, prices and countdowns. Visitors click through to bid." },
      { id: "webhooks", icon: WebhooksLogoIcon, title: "Webhooks", what: "Send each sale, and each lot that goes unsold, to your own systems as it happens." },
      { id: "duplicate", icon: PlusCircleIcon, title: "Duplicate", what: "Copy a past auction, with its lots and rules, to run it again." },
    ],
  },
  {
    id: "account",
    icon: UserCircleIcon,
    title: "Your account",
    who: "Everyone.",
    topics: [
      {
        id: "profile",
        icon: UserCircleIcon,
        title: "Profile and contact details",
        what: "Set your display name, username and picture in Account. Your email and phone stay private unless you turn on sharing after a sale.",
      },
      { id: "alerts", icon: BellIcon, title: "Notifications", what: "The bell shows alerts. Allow browser notifications to get them when the app is closed." },
      { id: "look", icon: EyeIcon, title: "Language and theme", what: "Use the language button for Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi or Bengali. The theme button cycles light, dark and your system setting." },
      { id: "progress", icon: TrophyIcon, title: "Levels and badges", what: "Earn XP by watching, chatting, guessing and rating trades, and badges for moments like your first win. Spending never earns XP." },
      {
        id: "data",
        icon: DownloadSimpleIcon,
        title: "Your data",
        what: "In Account: Download my data, or Delete my account.",
        tip: "Install AuctionHub like an app: in your browser menu choose Install app or Add to Home screen.",
      },
    ],
  },
];

const FAQ: [string, ReactNode][] = [
  ["Does AuctionHub take payment?", "No. Buyer and host agree payment and delivery between themselves, in the private deal chat."],
  ["Can I cancel a bid?", "No. A bid is a promise to buy. Bid only what you are ready to pay."],
  ["Why can't I bid in a league?", "Your squad may be full, bidding may not have opened yet, or the amount is above your max bid (money kept back to fill your squad). The room tells you which."],
  ["Is it free?", "Yes, hosting and bidding are free."],
  [
    "Something went wrong. Who do I tell?",
    <>
      Use <Link to="/support">the support form</Link>. For complaints about content or accounts, see the Grievance Officer in the{" "}
      <Link to="/terms">Terms</Link>.
    </>,
  ],
];

/** Plain text of a topic, for the search box. */
const text = (n: ReactNode): string => (typeof n === "string" ? n : Array.isArray(n) ? n.map(text).join(" ") : n && typeof n === "object" && "props" in n ? text((n.props as { children?: ReactNode }).children) : "");

export function Guide() {
  usePageTitle(t("User guide"));
  const { hash } = useLocation();
  const [q, setQ] = useState("");
  const target = hash.slice(1);

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return ROLES;
    return ROLES.map((r) => ({
      ...r,
      topics: r.topics.filter((tp) => {
        const hay = `${r.title} ${tp.title} ${tp.what} ${tp.tip ?? ""} ${(tp.steps ?? []).map(text).join(" ")}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      }),
    })).filter((r) => r.topics.length);
  }, [q]);

  // A link like /guide#autobid scrolls to that topic (it is opened by default).
  useEffect(() => {
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [target]);

  return (
    <>
      <Masthead
        eyebrow={t("Help")}
        title={t("How AuctionHub works")}
        sub={t("Pick your role, or search. Every section has the steps.")}
      >
        <div className="mt-6 flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <a key={r.id} href={`#${r.id}`} className="btn-ghost gap-2 px-4 py-2">
              <r.icon size={16} weight="bold" aria-hidden="true" />
              {r.title}
            </a>
          ))}
          <a href="#faq" className="btn-ghost gap-2 px-4 py-2">
            <QuestionIcon size={16} weight="bold" aria-hidden="true" />
            FAQ
          </a>
        </div>
      </Masthead>

      <div className="mx-auto mt-10 max-w-4xl space-y-14">
        <div className="relative">
          <MagnifyingGlassIcon size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-stone-500" aria-hidden="true" />
          <label htmlFor="guide-search" className="sr-only">
            {t("Search the guide")}
          </label>
          <input
            id="guide-search"
            type="search"
            className="input pl-11"
            placeholder={t("Search the guide, e.g. auto-bid, CSV, private")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {shown.length === 0 && (
          <EmptyState
            icon={MagnifyingGlassIcon}
            title={`Nothing matches "${q}"`}
            body="Try another word, or ask us."
            action={
              <Link to="/support" className="btn-primary">
                {t("Support")}
              </Link>
            }
          />
        )}

        {shown.map((r) => (
          <section key={r.id} id={r.id} className="scroll-mt-24" aria-labelledby={`${r.id}-h`}>
            <div className="flex items-start gap-4">
              <span className="empty-icon h-12 w-12 shrink-0" aria-hidden="true">
                <r.icon size={24} weight="duotone" />
              </span>
              <div>
                <h2 id={`${r.id}-h`} className="font-display text-3xl font-extrabold tracking-tight">
                  {r.title}
                </h2>
                <p className="mt-1 text-stone-600">{r.who}</p>
              </div>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {r.topics.map((tp) => (
                <TopicCard key={tp.id} tp={tp} open={Boolean(q) || target === tp.id} />
              ))}
            </div>
          </section>
        ))}

        {!q && (
          <section id="faq" className="scroll-mt-24" aria-labelledby="faq-h">
            <h2 id="faq-h" className="font-display text-3xl font-extrabold tracking-tight">
              {t("Common questions")}
            </h2>
            <dl className="mt-5 divide-y divide-[var(--line)] rounded-[18px] border border-[var(--line)] [&_a]:font-semibold [&_a]:text-brand-700">
              {FAQ.map(([qn, a]) => (
                <div key={qn} className="p-4">
                  <dt className="font-semibold">{qn}</dt>
                  <dd className="mt-1 text-stone-600">{a}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 text-sm text-stone-500">
              {t("Still stuck?")}{" "}
              <Link to="/support" className="font-semibold text-brand-700 hover:underline">
                {t("Ask us")}
              </Link>
              .
            </p>
          </section>
        )}
      </div>
    </>
  );
}

/**
 * One topic. Closed: icon, title and what it is for. Open: the steps, and for
 * topics with a live demo, the demo beside them; the step the demo is acting
 * out lights up so reading and watching stay together.
 */
function TopicCard({ tp, open: startOpen }: { tp: Topic; open: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [step, setStep] = useState<number | null>(null);
  const onStep = useCallback((s: number | null) => setStep(s), []);
  const demo: DemoId | null = hasDemo(tp.id) ? tp.id : null;
  const side = demo != null && !WIDE_DEMOS.includes(demo);

  return (
    <details
      id={tp.id}
      open={startOpen || undefined}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={`card group scroll-mt-24 p-0 open:md:col-span-2 [&_a]:font-semibold [&_a]:text-brand-700 hover:[&_a]:underline`}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <tp.icon size={22} weight="duotone" className="shrink-0 text-brand-600" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {tp.title}
            {demo && (
              <span className="chip gap-1 bg-brand-400/15 py-0 text-[10px] text-brand-700">
                <PlayIcon size={10} weight="fill" aria-hidden="true" /> {t("Live demo")}
              </span>
            )}
          </span>
          <span className="block text-sm text-stone-500 group-open:hidden">{tp.what}</span>
        </span>
        <CaretDownIcon size={16} weight="bold" className="shrink-0 text-stone-400 transition group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className={`grid gap-5 border-t border-[var(--line)] px-4 pt-4 pb-5 ${side ? "lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start" : ""}`}>
        <div className={`space-y-3 text-[15px] leading-relaxed text-stone-700 ${demo ? "" : "sm:pl-[2.25rem]"}`}>
          <p>{tp.what}</p>
          {tp.steps && (
            <ol className="space-y-1.5">
              {tp.steps.map((s, i) => (
                <li key={i} className={`guide-step flex gap-3 px-1 py-1 ${step === i ? "guide-step-on" : ""}`} aria-current={step === i ? "step" : undefined}>
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-400 text-xs font-bold text-ink tabular-nums">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          )}
          {tp.tip && <p className="rounded-xl bg-brand-400/10 px-3.5 py-2.5 text-sm text-stone-700 ring-1 ring-brand-400/30">{tp.tip}</p>}
          <a href={`#${tp.id}`} className="inline-block text-xs text-stone-500">
            {t("Link to this")}
          </a>
        </div>
        {demo && open && (
          <div className={side ? "order-first lg:order-none" : ""}>
            <Suspense fallback={<Skeleton className="h-64 rounded-[18px]" />}>
              <TopicDemo id={demo} onStep={onStep} />
            </Suspense>
          </div>
        )}
      </div>
    </details>
  );
}
