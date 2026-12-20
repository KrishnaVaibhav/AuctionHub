import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowCounterClockwiseIcon, CursorIcon, PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { prefersReducedMotion } from "../../lib/fun";

/**
 * One beat of a guide demo: what the caption says, how long it holds, which
 * part the pointer moves to (a CSS selector inside the stage), whether it taps
 * it, and which numbered step of the topic it acts out.
 */
export interface Beat {
  ms: number;
  say: string;
  point?: string;
  tap?: boolean;
  step?: number;
}

/** Time the pointer takes to reach its target; a tap's action fires as it lands. */
const TRAVEL_MS = 560;

/**
 * A live demo in the user guide: the real components, on sample data, acting
 * out a short script while a pointer shows where to tap. It starts when the
 * reader opens the topic and scrolls it into view, pauses off screen, and
 * stops the moment the reader takes over (every demo stays usable by hand).
 * Under reduced motion nothing plays by itself: the reader steps through.
 *
 * `children(acted, run)`: `acted` is the last beat whose action has happened
 * (-1 before the first); `run` changes on replay, so key demo state on it.
 */
export function DemoStage({
  beats,
  onStep,
  children,
  label = "Live demo",
  className = "",
}: {
  beats: Beat[];
  onStep?: (step: number | null) => void;
  children: (acted: number, run: number) => ReactNode;
  label?: string;
  className?: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [reduce] = useState(prefersReducedMotion);
  const [run, setRun] = useState(0);
  const [beat, setBeat] = useState(-1);
  const [acted, setActed] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const [started, setStarted] = useState(false);
  const [pointer, setPointer] = useState<{ x: number; y: number; tap: number } | null>(null);
  const scripted = beats.length > 0;
  const done = scripted && beat >= beats.length - 1 && acted >= beats.length - 1 && !playing;

  // Start once the stage is mostly on screen; pause whenever it is not.
  useEffect(() => {
    const el = stage.current;
    if (!el || !scripted) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.45 });
    io.observe(el);
    return () => io.disconnect();
  }, [scripted]);

  useEffect(() => {
    if (!visible || started || !scripted) return;
    setStarted(true);
    setBeat(0);
    if (reduce) setActed(0);
    else setPlaying(true);
  }, [visible, started, scripted, reduce]);

  // The beat's action: as the pointer lands for a tap, at once otherwise.
  useEffect(() => {
    if (beat < 0 || acted >= beat) return;
    const id = setTimeout(() => setActed(beat), beats[beat]?.tap && !reduce ? TRAVEL_MS : 0);
    return () => clearTimeout(id);
  }, [beat, acted, beats, reduce]);

  // Next beat when this one has been held long enough.
  useEffect(() => {
    if (!playing || !visible || beat < 0) return;
    const id = setTimeout(() => {
      if (beat >= beats.length - 1) setPlaying(false);
      else setBeat(beat + 1);
    }, beats[beat].ms);
    return () => clearTimeout(id);
  }, [playing, visible, beat, beats]);

  useEffect(() => onStep?.(beat >= 0 ? (beats[beat]?.step ?? null) : null), [beat, beats, onStep]);

  // Move the pointer to this beat's target once the page has drawn it.
  useLayoutEffect(() => {
    if (reduce || !playing || beat < 0) return setPointer(null);
    const sel = beats[beat]?.point;
    const frame = requestAnimationFrame(() => {
      const box = stage.current;
      const el = sel ? box?.querySelector<HTMLElement>(sel) : null;
      if (!box || !el) return setPointer((p) => (p ? { ...p, tap: 0 } : null));
      const b = box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      setPointer({ x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, tap: beats[beat].tap ? beat + 1 : 0 });
    });
    return () => cancelAnimationFrame(frame);
  }, [beat, acted, playing, beats, reduce]);

  const replay = useCallback(() => {
    setRun((r) => r + 1);
    setActed(-1);
    setBeat(0);
    setStarted(true);
    if (reduce) setActed(0);
    else setPlaying(true);
  }, [reduce]);

  const jump = (i: number) => {
    // Rebuild from the start, then apply every action up to the chosen beat at once.
    setPlaying(false);
    setRun((r) => r + 1);
    setBeat(i);
    setActed(i);
  };

  return (
    <figure className={`demo ${className}`}>
      <div
        ref={stage}
        className="demo-stage"
        // The reader takes over: the script stops, the demo stays as it is and keeps working.
        onPointerDown={() => playing && setPlaying(false)}
      >
        <span className="demo-label">
          <span className="live-dot" aria-hidden="true" /> {label}
        </span>
        <div key={run} className="relative">
          {children(acted, run)}
        </div>
        {pointer && (
          <span className="demo-pointer" style={{ transform: `translate(${pointer.x}px, ${pointer.y}px)` }} aria-hidden="true">
            {pointer.tap > 0 && <span key={pointer.tap} className="demo-tap" />}
            <CursorIcon size={24} weight="fill" />
          </span>
        )}
      </div>

      <figcaption className="demo-bar">
        <p className="min-w-0 flex-1 text-sm text-stone-700" aria-live="polite">
          {!scripted ? "Try it: this is the real control." : beat < 0 ? "Plays when you scroll here." : beats[beat].say}
          {done && <span className="text-stone-500"> Now try it yourself.</span>}
        </p>
        {scripted && (
          <div className="flex shrink-0 items-center gap-1">
            <div className="mr-1 hidden items-center gap-1 sm:flex" role="group" aria-label="Demo steps">
              {beats.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => jump(i)}
                  className={`demo-dot ${i === beat ? "demo-dot-on" : i < beat ? "demo-dot-past" : ""}`}
                  aria-label={`Step ${i + 1}: ${b.say}`}
                  aria-current={i === beat ? "step" : undefined}
                />
              ))}
            </div>
            {reduce ? (
              <button type="button" className="btn-ghost px-3 py-1.5 text-xs" disabled={beat >= beats.length - 1} onClick={() => jump(Math.min(beats.length - 1, beat + 1))}>
                Next
              </button>
            ) : playing ? (
              <button type="button" className="btn-icon h-9 w-9" onClick={() => setPlaying(false)} aria-label="Pause demo">
                <PauseIcon size={16} weight="bold" aria-hidden="true" />
              </button>
            ) : started && !done ? (
              <button type="button" className="btn-icon h-9 w-9" onClick={() => setPlaying(true)} aria-label="Play demo">
                <PlayIcon size={16} weight="fill" aria-hidden="true" />
              </button>
            ) : null}
            <button type="button" className="btn-icon h-9 w-9" onClick={replay} aria-label="Replay demo">
              <ArrowCounterClockwiseIcon size={16} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * Runs a demo's scripted actions in order as beats are acted, including every
 * skipped one after a jump. Actions are keyed by beat index.
 */
export function useScript(acted: number, actions: Record<number, () => void>): void {
  const done = useRef(-1);
  useEffect(() => {
    while (done.current < acted) {
      done.current += 1;
      actions[done.current]?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- actions are rebuilt each render; only progress matters
  }, [acted]);
}

/** setTimeout that is cleared when the demo unmounts (replay, closed topic). */
export function useLater(): (fn: () => void, ms: number) => void {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
}
