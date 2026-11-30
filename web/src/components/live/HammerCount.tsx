import { useSecondsLeft } from "../../lib/clock";
import { t } from "../../lib/i18n";

const WORDS = ["Last call", "Going twice", "Going once"];

/**
 * "3, 2, 1" over the lot on stage in its last three seconds: when the host
 * counts it down early, or when its clock runs out on its own. Everyone sees
 * it, because it follows the lot's end time. A late bid pushes the end back
 * and the count disappears until the clock runs low again.
 *
 * Place inside a positioned container; it covers it.
 */
export function HammerCount({ endsAt, active }: { endsAt: string | null | undefined; active: boolean }) {
  const left = useSecondsLeft(active ? endsAt : null);
  if (left == null || left < 1 || left > 3) return null;
  return (
    <div className="hammer-count" role="status" aria-live="assertive">
      <span key={left} className="hammer-num">
        {left}
      </span>
      <span key={`w${left}`} className="hammer-word">
        {t(WORDS[left - 1])}
      </span>
    </div>
  );
}
