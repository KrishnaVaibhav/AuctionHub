import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import { prefersReducedMotion } from "../../lib/fun";
import { t } from "../../lib/i18n";

export const EMOJI = ["🔥", "👏", "😮", "😂", "💸", "❤️"];
const BUCKET_MS = 15_000;
const BUCKETS = 20; // 5 minutes
const COMBO_MS = 1500;

interface Floater {
  id: number;
  emoji: string;
  /** Horizontal start, % of the lane. */
  left: number;
  /** Sway amplitude in px; the sign sets the first direction. */
  sway: number;
  size: number;
  ms: number;
  mine: boolean;
}

/**
 * Room reactions: a floating dock at the bottom of the screen. Taps rise up
 * a lane above it for everyone in the room, swaying and popping like
 * bubbles, with a combo counter when the room piles on.
 *
 * Sent over Realtime broadcast, nothing stored. The topic is the same for
 * every viewer of the auction (no random suffix), so each tap reaches the
 * others; render this once per page. Hosts also get a heat strip of the
 * last five minutes.
 */
export function Reactions({ auctionId, showHeat }: { auctionId: string; showHeat: boolean }) {
  const room = useReactionRoom();
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const { spawn, tick } = room;

  useEffect(() => {
    const ch = supabase
      .channel(`reactions:${auctionId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "react" }, ({ payload }) => {
        const e = String((payload as { e?: string }).e ?? "");
        if (EMOJI.includes(e)) spawn(e, false);
      })
      .subscribe();
    channel.current = ch;
    // Shift the heat strip every bucket.
    const id = setInterval(tick, BUCKET_MS);
    return () => {
      clearInterval(id);
      channel.current = null;
      void supabase.removeChannel(ch);
    };
  }, [auctionId, spawn, tick]);

  return (
    <ReactionsView
      {...room}
      showHeat={showHeat}
      onSend={(e) => {
        if (room.press(e)) void channel.current?.send({ type: "broadcast", event: "react", payload: { e } });
      }}
    />
  );
}

/**
 * The room's reaction state, with no network: floaters, the heat strip, the
 * combo counter and the pressed button. `press` throttles your own taps and
 * returns whether the tap counted. The user guide's demo uses it as is.
 */
export function useReactionRoom() {
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [heat, setHeat] = useState<number[]>(() => Array(BUCKETS).fill(0));
  const [combo, setCombo] = useState<{ emoji: string; n: number; key: number } | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const last = useRef(0);
  const nextId = useRef(0);
  const comboRef = useRef<{ emoji: string; n: number; at: number }>({ emoji: "", n: 0, at: 0 });
  const comboTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const spawn = useCallback((emoji: string, mine: boolean) => {
    setHeat((h) => {
      const next = h.slice();
      next[next.length - 1] += 1;
      return next;
    });

    // Same emoji again within the window, from anyone: the combo grows.
    const now = Date.now();
    const c = comboRef.current;
    comboRef.current = c.emoji === emoji && now - c.at < COMBO_MS ? { emoji, n: c.n + 1, at: now } : { emoji, n: 1, at: now };
    if (comboRef.current.n >= 3) setCombo({ emoji, n: comboRef.current.n, key: now });
    clearTimeout(comboTimer.current);
    comboTimer.current = setTimeout(() => setCombo(null), COMBO_MS + 300);

    if (prefersReducedMotion()) return;
    const id = nextId.current++;
    const ms = 2600 + Math.round(Math.random() * 1200);
    const f: Floater = {
      id,
      emoji,
      left: 10 + Math.round(Math.random() * 80),
      sway: Math.round((Math.random() * 18 + 10) * (Math.random() < 0.5 ? -1 : 1)),
      size: mine ? 2.6 : 1.7 + Math.random() * 0.9,
      ms,
      mine,
    };
    setFloaters((all) => [...all.slice(-40), f]);
    setTimeout(() => setFloaters((all) => all.filter((x) => x.id !== id)), ms);
  }, []);

  useEffect(() => () => clearTimeout(comboTimer.current), []);

  const tick = useCallback(() => setHeat((h) => [...h.slice(1), 0]), []);

  /** Your own tap: throttled to one every 250 ms; true when it counted. */
  const press = useCallback(
    (emoji: string) => {
      const now = Date.now();
      if (now - last.current < 250) return false;
      last.current = now;
      setPressed(emoji);
      setTimeout(() => setPressed((p) => (p === emoji ? null : p)), 400);
      spawn(emoji, true);
      return true;
    },
    [spawn],
  );

  return { floaters, heat, combo, pressed, spawn, press, tick };
}

/** The lane of rising reactions and the dock. Fixed to the screen (or to a containing stage in the guide). */
export function ReactionsView({
  floaters,
  heat,
  combo,
  pressed,
  showHeat,
  onSend,
}: {
  floaters: Floater[];
  heat: number[];
  combo: { emoji: string; n: number; key: number } | null;
  pressed: string | null;
  showHeat: boolean;
  onSend: (emoji: string) => void;
}) {
  const peak = Math.max(1, ...heat);

  return (
    <>
      {/* The lane: reactions rise from the dock up the right side of the screen. */}
      <div className="pointer-events-none fixed right-0 bottom-40 z-40 h-[60vh] w-48 sm:w-64 lg:bottom-24" aria-hidden="true">
        {floaters.map((f) => (
          <span
            key={f.id}
            className={`react-float absolute bottom-0 ${f.mine ? "drop-shadow-[0_0_12px_rgb(251_191_36/0.7)]" : ""}`}
            style={{
              left: `${f.left}%`,
              fontSize: `${f.size}rem`,
              animationDuration: `${f.ms}ms`,
              ["--sway" as string]: `${f.sway}px`,
              ["--tilt" as string]: `${f.sway}deg`,
            }}
          >
            {f.emoji}
          </span>
        ))}
      </div>

      {/* The dock: pinned to the bottom of the screen, above the phone bid bar. */}
      <div className="fixed right-3 bottom-24 z-40 flex flex-col items-end gap-2 sm:right-6 lg:bottom-6">
        {combo && (
          <span key={combo.key} className="react-combo ink-scope rounded-full px-3.5 py-1.5 font-display text-lg font-extrabold text-brand-400 ring-1 ring-brand-400/40 tabular-nums">
            {combo.emoji} ×{combo.n}
          </span>
        )}
        <div className="ink-scope flex items-center gap-0.5 rounded-full p-1.5 shadow-[0_24px_48px_-20px_rgb(0_0_0/0.75)] ring-1 ring-white/10" role="group" aria-label={t("React")}>
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              data-emoji={e}
              className={`react-btn relative flex h-10 w-10 items-center justify-center rounded-full text-xl sm:h-11 sm:w-11 sm:text-2xl ${pressed === e ? "react-pressed" : ""}`}
              onClick={() => onSend(e)}
              aria-label={t("React {emoji}", { emoji: e })}
            >
              {e}
            </button>
          ))}
          {showHeat && (
            <span className="ml-1 flex h-8 items-end gap-0.5 border-l border-white/10 pr-1.5 pl-2" role="img" aria-label={t("Reactions over the last 5 minutes")} title={t("Reactions over the last 5 minutes")}>
              {heat.slice(-12).map((n, i) => (
                <span key={i} className="w-1 rounded-full bg-brand-400 transition-[height] duration-500" style={{ height: `${Math.max(10, (n / peak) * 100)}%`, opacity: n ? 1 : 0.25 }} />
              ))}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
