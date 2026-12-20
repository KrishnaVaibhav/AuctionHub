import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { FAQ, FIXES, GLOSSARY, GOALS, ROLES, TUTORIALS, WHATS_NEW, type Fix, type Topic, type Tutorial } from "./guideContent";
import { ArrowRightIcon, ArrowSquareOutIcon, BookOpenTextIcon, CaretDownIcon, CheckCircleIcon, CircleIcon, ClockIcon, MagnifyingGlassIcon, PathIcon, PlayIcon, QuestionIcon, SparkleIcon, WrenchIcon, type Icon } from "@phosphor-icons/react";
import { Masthead } from "../components/Masthead";
import { EmptyState } from "../components/EmptyState";
import { Skeleton } from "../components/Skeleton";
import { hasDemo, WIDE_DEMOS, type DemoId } from "../components/guide/demoIds";

// The live demos load only when a topic with one is opened.
const TopicDemo = lazy(() => import("../components/guide/demos"));
import { usePageTitle } from "../lib/usePageTitle";
import { t } from "../lib/i18n";

/** Plain text of a topic, for the search box. */
const text = (n: ReactNode): string => (typeof n === "string" ? n : Array.isArray(n) ? n.map(text).join(" ") : n && typeof n === "object" && "props" in n ? text((n.props as { children?: ReactNode }).children) : "");

export function Guide() {
  usePageTitle(t("User guide"));
  const { hash } = useLocation();
  const [q, setQ] = useState("");
  const target = hash.slice(1);
  const navigate = useNavigate();
  const [progress, mark] = useTutorialProgress();
  // The tutorial being followed: its chapters get a "done, next" bar.
  const [active, setActive] = useState<string | null>(null);
  const tut = TUTORIALS.find((x) => x.id === active) ?? null;
  const trailFor = (id: string): Trail | undefined => {
    const i = tut ? tut.chapters.findIndex((c) => c.topic === id) : -1;
    if (!tut || i < 0) return undefined;
    const next = tut.chapters[i + 1];
    return {
      tut,
      index: i,
      done: (progress[tut.id] ?? []).includes(id),
      next: next?.topic,
      onDone: () => {
        mark(tut.id, id, true);
        navigate({ hash: next ? next.topic : `tut-${tut.id}` });
      },
    };
  };

  const words = useMemo(() => q.trim().toLowerCase().split(/\s+/).filter(Boolean), [q]);
  const hit = useCallback((hay: string) => words.every((w) => hay.toLowerCase().includes(w)), [words]);
  const fixes = useMemo(() => (words.length ? FIXES.filter((f) => hit(`${f.problem} ${f.shows ?? ""} ${f.why} ${f.fix}`)) : FIXES), [words, hit]);
  const terms = useMemo(() => (words.length ? GLOSSARY.filter((g) => hit(`${g.term} ${g.means}`)) : GLOSSARY), [words, hit]);
  const shown = useMemo(() => {
    if (!words.length) return ROLES;
    return ROLES.map((r) => ({
      ...r,
      topics: r.topics.filter((tp) => {
        const hay = `${r.title} ${tp.title} ${tp.what} ${tp.tip ?? ""} ${(tp.steps ?? []).map(text).join(" ")} ${(tp.cases ?? []).map((c) => `${c.who} ${text(c.story)}`).join(" ")}`.toLowerCase();
        return hit(hay);
      }),
    })).filter((r) => r.topics.length);
  }, [words, hit]);
  const found = shown.reduce((n, r) => n + r.topics.length, 0) + fixes.length + terms.length;

  // "/" jumps to the search box from anywhere on the page.
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || el.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      search.current?.focus();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  // A link like /guide#autobid scrolls to that topic (it is opened by default).
  useEffect(() => {
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [target]);

  const sections = [
    ...(q ? [] : [{ id: "start", label: t("Start here"), icon: SparkleIcon }, { id: "tutorials", label: t("Tutorials"), icon: PathIcon }]),
    ...shown.map((r) => ({ id: r.id, label: r.title, icon: r.icon })),
    ...(fixes.length ? [{ id: "fixes", label: t("Fix a problem"), icon: WrenchIcon }] : []),
    ...(terms.length ? [{ id: "words", label: t("Words you'll see"), icon: BookOpenTextIcon }] : []),
    ...(q ? [] : [{ id: "faq", label: t("Common questions"), icon: QuestionIcon }]),
  ];

  return (
    <>
      <Masthead
        eyebrow={t("Help")}
        title={t("How AuctionHub works")}
        sub={t("Pick what you want to do, follow a tutorial, or fix a problem. Live demos show you how with the app's real parts.")}
      >
        <div className="mt-6 flex flex-wrap gap-2">
          <a href="#tutorials" className="btn-primary gap-2 px-4 py-2">
            <PathIcon size={16} weight="bold" aria-hidden="true" />
            {t("Tutorials")}
          </a>
          <a href="#fixes" className="btn-ghost gap-2 px-4 py-2">
            <WrenchIcon size={16} weight="bold" aria-hidden="true" />
            {t("Fix a problem")}
          </a>
          {ROLES.map((r) => (
            <a key={r.id} href={`#${r.id}`} className="btn-ghost gap-2 px-4 py-2">
              <r.icon size={16} weight="bold" aria-hidden="true" />
              {r.title}
            </a>
          ))}
        </div>
      </Masthead>

      <div className="mx-auto mt-10 grid max-w-6xl gap-10 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <GuideNav sections={sections} />

        <div className="min-w-0 space-y-14">
          <div className="space-y-2">
            <div className="relative">
              <MagnifyingGlassIcon size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-stone-500" aria-hidden="true" />
              <label htmlFor="guide-search" className="sr-only">
                {t("Search the guide")}
              </label>
              <input
                ref={search}
                id="guide-search"
                type="search"
                className="input pr-12 pl-11"
                placeholder={t("Search the guide, e.g. auto-bid, CSV, reserve")}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-describedby="guide-search-hint"
              />
              {!q && (
                <kbd className="pointer-events-none absolute top-1/2 right-4 hidden -translate-y-1/2 rounded-md border border-[var(--line)] px-1.5 text-xs text-stone-500 sm:block" aria-hidden="true">
                  /
                </kbd>
              )}
            </div>
            <p id="guide-search-hint" className="text-sm text-stone-500" aria-live="polite">
              {q ? (found === 1 ? t("1 result") : t("{n} results", { n: found })) : t("Searches topics, steps, examples, problems and words. Press / to jump here.")}
            </p>
          </div>

          {found === 0 && (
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

          {!q && (
            <section id="start" className="scroll-mt-24" aria-labelledby="start-h">
              <h2 id="start-h" className="font-display text-3xl font-extrabold tracking-tight">
                {t("I want to…")}
              </h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {GOALS.map((g) => {
                  const tp = topicById.get(g.topic)!;
                  return (
                    <a key={g.label} href={`#${g.topic}`} className="group inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold transition hover:border-brand-400 hover:bg-brand-400/10 active:scale-[0.98]">
                      <tp.icon size={16} weight="duotone" className="text-brand-600" aria-hidden="true" />
                      {g.label}
                      <ArrowRightIcon size={12} weight="bold" className="text-stone-400 transition group-hover:translate-x-0.5" aria-hidden="true" />
                    </a>
                  );
                })}
              </div>
              <WhatsNew />
            </section>
          )}

          {!q && (
            <section id="tutorials" className="scroll-mt-24" aria-labelledby="tutorials-h">
              <h2 id="tutorials-h" className="font-display text-3xl font-extrabold tracking-tight">
                {t("Tutorials")}
              </h2>
              <p className="mt-1 text-stone-600">{t("Real situations, start to finish. Each chapter opens the topic with its demo; mark it done to go to the next.")}</p>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {TUTORIALS.map((x) => (
                  <TutorialCard key={x.id} tut={x} done={progress[x.id] ?? []} active={active === x.id} onStart={() => setActive(x.id)} onMark={(topic, on) => mark(x.id, topic, on)} />
                ))}
              </div>
            </section>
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
                  <TopicCard key={tp.id} tp={tp} words={words} open={Boolean(q) || target === tp.id} trail={trailFor(tp.id)} />
                ))}
              </div>
            </section>
          ))}

          {fixes.length > 0 && (
            <section id="fixes" className="scroll-mt-24" aria-labelledby="fixes-h">
              <h2 id="fixes-h" className="font-display text-3xl font-extrabold tracking-tight">
                {t("Fix a problem")}
              </h2>
              <p className="mt-1 text-stone-600">{t("Find the message you saw. Each one is quoted exactly as the app shows it.")}</p>
              <div className="mt-5 space-y-2">
                {fixes.map((f) => (
                  <FixCard key={f.id} fix={f} words={words} open={Boolean(q) || target === `fix-${f.id}`} />
                ))}
              </div>
            </section>
          )}

          {terms.length > 0 && (
            <section id="words" className="scroll-mt-24" aria-labelledby="words-h">
              <h2 id="words-h" className="font-display text-3xl font-extrabold tracking-tight">
                {t("Words you'll see")}
              </h2>
              <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {terms.map((g) => (
                  <div key={g.term} id={`word-${g.term.toLowerCase().replace(/\s+/g, "-")}`} className="scroll-mt-24 border-l-2 border-brand-400 pl-3">
                    <dt className="font-semibold">
                      <Hl text={g.term} words={words} />
                    </dt>
                    <dd className="text-sm text-stone-600">
                      {g.means}{" "}
                      <a href={`#${g.topic}`} className="font-semibold whitespace-nowrap text-brand-700 hover:underline">
                        {topicById.get(g.topic)?.title}
                      </a>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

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
      </div>
    </>
  );
}

type Section = { id: string; label: string; icon: Icon };

/** Contents down the side on wide screens; the section you are reading is marked. */
function GuideNav({ sections }: { sections: Section[] }) {
  const [on, setOn] = useState<string | null>(null);
  const ids = sections.map((x) => x.id).join(",");
  useEffect(() => {
    const els = ids.split(",").map((id) => document.getElementById(id)).filter((x): x is HTMLElement => Boolean(x));
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setOn(top.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids]);
  return (
    <nav aria-label={t("Guide contents")} className="hidden lg:block">
      <ol className="sticky top-24 space-y-0.5 text-sm">
        {sections.map((x) => (
          <li key={x.id}>
            <a
              href={`#${x.id}`}
              aria-current={on === x.id ? "location" : undefined}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 transition ${on === x.id ? "bg-brand-400/15 font-semibold text-stone-900" : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"}`}
            >
              <x.icon size={16} weight={on === x.id ? "fill" : "regular"} className="shrink-0 text-brand-600" aria-hidden="true" />
              <span className="truncate">{x.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

const DAY = 86_400_000;
const isNew = (date?: string) => Boolean(date) && Date.now() - Date.parse(date!) < 30 * DAY;
const day = (date: string) => new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function WhatsNew() {
  return (
    <div className="mt-8">
      <h3 className="font-display text-lg font-extrabold tracking-tight">{t("What's new")}</h3>
      <ol className="mt-3 space-y-2.5">
        {WHATS_NEW.slice(0, 5).map((x) => (
          <li key={x.what} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 text-sm">
            <time dateTime={x.date} className="pt-px text-stone-500 tabular-nums">
              {day(x.date)}
            </time>
            <span>
              {x.what}{" "}
              <a href={`#${x.topic}`} className="font-semibold whitespace-nowrap text-brand-700 hover:underline">
                {t("How it works")}
              </a>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A problem: the exact message, why it happens, what to do, and the topic that explains more. */
function FixCard({ fix, words, open }: { fix: Fix; words: string[]; open: boolean }) {
  const tp = topicById.get(fix.topic);
  return (
    <details id={`fix-${fix.id}`} open={open || undefined} className="card group scroll-mt-24 p-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <WrenchIcon size={18} weight="duotone" className="shrink-0 text-brand-600" aria-hidden="true" />
        <span className="min-w-0 flex-1 font-semibold">
          <Hl text={fix.problem} words={words} />
        </span>
        <CaretDownIcon size={16} weight="bold" className="shrink-0 text-stone-400 transition group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-2 border-t border-[var(--line)] px-4 pt-3 pb-4 text-[15px] text-stone-700 sm:pl-[2.75rem]">
        {fix.shows && (
          <p className="text-sm">
            <span className="text-stone-500">{t("You see")}: </span>
            <q className="rounded-lg bg-stone-100 px-2 py-0.5 font-medium text-stone-900 [quotes:none]">{fix.shows}</q>
          </p>
        )}
        <p>
          <span className="font-semibold">{t("Why")}: </span>
          {fix.why}
        </p>
        <p>
          <span className="font-semibold">{t("What to do")}: </span>
          {fix.fix}
        </p>
        {tp && (
          <a href={`#${tp.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
            {t("More in")} {tp.title} <ArrowRightIcon size={12} weight="bold" aria-hidden="true" />
          </a>
        )}
      </div>
    </details>
  );
}

/** Marks the searched words in a line of text. */
function Hl({ text: s, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{s}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return (
    <>
      {s.split(re).map((part, i) =>
        i % 2 ? (
          <mark key={i} className="rounded bg-brand-400/40 px-0.5 text-inherit">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

/**
 * One topic.
 Closed: icon, title and what it is for. Open: the steps, and for
 * topics with a live demo, the demo beside them; the step the demo is acting
 * out lights up so reading and watching stay together.
 */
function TopicCard({ tp, words, open: startOpen, trail }: { tp: Topic; words: string[]; open: boolean; trail?: Trail }) {
  const [open, setOpen] = useState(startOpen);
  const [step, setStep] = useState<number | null>(null);
  const onStep = useCallback((s: number | null) => setStep(s), []);
  const demo: DemoId | null = hasDemo(tp.id) ? tp.id : null;
  const side = demo != null && !WIDE_DEMOS.includes(demo);
  const related = FIXES.filter((f) => f.topic === tp.id);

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
            <Hl text={tp.title} words={words} />
            {isNew(tp.added) && <span className="chip bg-ink py-0 text-[10px] text-white">{t("New")}</span>}
            {demo && (
              <span className="chip gap-1 bg-brand-400/15 py-0 text-[10px] text-brand-700">
                <PlayIcon size={10} weight="fill" aria-hidden="true" /> {t("Live demo")}
              </span>
            )}
          </span>
          <span className="block text-sm text-stone-500 group-open:hidden">
            <Hl text={tp.what} words={words} />
          </span>
        </span>
        <CaretDownIcon size={16} weight="bold" className="shrink-0 text-stone-400 transition group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className={`grid gap-5 border-t border-[var(--line)] px-4 pt-4 pb-5 ${side ? "lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start" : ""}`}>
        {trail && (
          <div className={side ? "lg:col-span-2" : ""}>
            <TrailBar trail={trail} />
          </div>
        )}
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
          {tp.cases && tp.cases.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-stone-500">{t("When it helps")}</p>
              <ul className="mt-1.5 space-y-2">
                {tp.cases.map((c) => (
                  <li key={c.who} className="border-l-2 border-brand-400 pl-3 text-sm">
                    <span className="font-semibold text-stone-900">{c.who}:</span> {c.story}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {related.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-stone-500">{t("If something goes wrong")}</p>
              <ul className="mt-1 space-y-1 text-sm">
                {related.map((f) => (
                  <li key={f.id} className="flex items-center gap-2">
                    <WrenchIcon size={14} className="shrink-0 text-stone-400" aria-hidden="true" />
                    <a href={`#fix-${f.id}`}>{f.problem}</a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
            {tp.go && (
              <Link to={tp.go.to} className="btn-primary gap-2 px-3.5 py-1.5 text-sm !text-white !no-underline">
                {tp.go.label} <ArrowSquareOutIcon size={14} weight="bold" aria-hidden="true" />
              </Link>
            )}
            <a href={`#${tp.id}`} className="text-xs !font-normal !text-stone-500">
              {t("Link to this")}
            </a>
          </div>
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

/** A tutorial chapter's place in its tutorial, for the topic it opens. */
type Trail = { tut: Tutorial; index: number; done: boolean; next?: string; onDone: () => void };

function TrailBar({ trail }: { trail: Trail }) {
  const { tut, index } = trail;
  const next = tut.chapters[index + 1];
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-sm text-white">
      <PathIcon size={16} weight="bold" className="text-brand-400" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{tut.title}</span>{" "}
        <span className="text-white/70 tabular-nums">
          {t("chapter")} {index + 1} / {tut.chapters.length}: {tut.chapters[index].doing}
        </span>
      </span>
      <button type="button" className="btn-accent gap-1.5 px-3 py-1.5 text-xs" onClick={trail.onDone}>
        {next ? (
          <>
            {t("Done, next")} <ArrowRightIcon size={12} weight="bold" aria-hidden="true" />
          </>
        ) : (
          t("Finish tutorial")
        )}
      </button>
    </div>
  );
}

/** Which chapters of each tutorial the reader marked done, kept on this device. */
function useTutorialProgress(): [Record<string, string[]>, (tut: string, topic: string, on: boolean) => void] {
  const KEY = "guide.tutorials";
  const [done, setDone] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string[]>;
    } catch {
      return {};
    }
  });
  const mark = useCallback((tut: string, topic: string, on: boolean) => {
    setDone((d) => {
      const list = new Set(d[tut] ?? []);
      if (on) list.add(topic);
      else list.delete(topic);
      const out = { ...d, [tut]: [...list] };
      try {
        localStorage.setItem(KEY, JSON.stringify(out));
      } catch {
        /* private mode: progress lasts for this visit */
      }
      return out;
    });
  }, []);
  return [done, mark];
}

const topicById = new Map(ROLES.flatMap((r) => r.topics.map((tp) => [tp.id, tp] as const)));

function TutorialCard({ tut, done, active, onStart, onMark }: { tut: Tutorial; done: string[]; active: boolean; onStart: () => void; onMark: (topic: string, on: boolean) => void }) {
  const count = tut.chapters.filter((c) => done.includes(c.topic)).length;
  const next = tut.chapters.find((c) => !done.includes(c.topic));
  const pct = Math.round((count / tut.chapters.length) * 100);
  return (
    <article id={`tut-${tut.id}`} className={`card scroll-mt-24 p-4 ${active ? "ring-2 ring-brand-400" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="empty-icon h-10 w-10 shrink-0" aria-hidden="true">
          <tut.icon size={20} weight="duotone" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-extrabold tracking-tight">{tut.title}</h3>
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-stone-500">
            <span>{tut.who}</span>
            <span className="inline-flex items-center gap-1">
              <ClockIcon size={12} aria-hidden="true" /> {tut.minutes} min
            </span>
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm text-stone-600">{tut.story}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${tut.title}: ${count} of ${tut.chapters.length} done`}>
        <div className="h-full rounded-full bg-brand-400 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-3 space-y-1">
        {tut.chapters.map((c, i) => {
          const on = done.includes(c.topic);
          return (
            <li key={c.topic} className="flex items-center gap-2 text-sm">
              <button type="button" className="shrink-0 text-brand-600" onClick={() => onMark(c.topic, !on)} aria-pressed={on} aria-label={`${c.doing}: ${on ? "done" : "not done"}`}>
                {on ? <CheckCircleIcon size={20} weight="fill" aria-hidden="true" /> : <CircleIcon size={20} aria-hidden="true" />}
              </button>
              <a href={`#${c.topic}`} onClick={onStart} className={`min-w-0 flex-1 rounded-lg px-1.5 py-1 hover:bg-stone-50 ${on ? "text-stone-400 line-through" : "text-stone-800"}`}>
                <span className="tabular-nums text-stone-400">{i + 1}.</span> {c.doing} <span className="text-xs text-stone-400">({topicById.get(c.topic)?.title})</span>
              </a>
            </li>
          );
        })}
      </ol>
      <div className="mt-3">
        {next ? (
          <a href={`#${next.topic}`} onClick={onStart} className="btn-primary gap-2 px-4 py-2 text-sm">
            {count ? t("Continue") : t("Start")}: {next.doing} <ArrowRightIcon size={14} weight="bold" aria-hidden="true" />
          </a>
        ) : (
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <CheckCircleIcon size={18} weight="fill" aria-hidden="true" /> {t("Done. Nice work.")}
          </p>
        )}
      </div>
    </article>
  );
}
