import { money } from "../../lib/format";
import type { LEAGUE_DEFAULTS } from "../../lib/useLeagueTeams";
import type { Auction, LeagueTeam, Lot, LotMedia } from "../../lib/types";
import { MediaThumb } from "../MediaThumb";
import { textOn } from "./TeamChip";

/**
 * The team owner's own squad: every player they bought, with everything the
 * host recorded about them (photo, details, base and paid price, points),
 * plus the purse and squad numbers that decide what they can still buy.
 */
export function MySquad({
  auction,
  lots,
  media,
  team,
  league,
}: {
  auction: Auction;
  lots: Lot[];
  media: Map<string, LotMedia[]>;
  team: LeagueTeam;
  league: typeof LEAGUE_DEFAULTS;
}) {
  const s = auction.settings;
  const roster = lots.filter((l) => l.winner_team_id === team.id && l.status === "sold").sort((a, b) => Number(b.current_bid) - Number(a.current_bid));
  const spent = roster.reduce((n, l) => n + Number(l.current_bid), 0);
  const points = roster.reduce((n, l) => n + Number(l.points ?? 0), 0);
  const hasPoints = roster.some((l) => l.points != null);
  const needed = Math.max(league.squad_min - roster.length, 0);
  const fg = textOn(team.color);

  const stats: [string, string][] = [
    ["Purse left", money(team.purse_left, s)],
    ["Spent", money(spent, s)],
    ["Players", `${roster.length} / ${league.squad_max}`],
    [needed > 0 ? "Still need" : "Average price", needed > 0 ? `${needed} more` : roster.length ? money(spent / roster.length, s) : "-"],
    ...(needed > 0 ? ([["Budget each", money(Number(team.purse_left) / needed, s)]] as [string, string][]) : []),
    ...(hasPoints ? ([["Points", String(points)]] as [string, string][]) : []),
  ];

  return (
    <div className="animate-rise space-y-5">
      {/* Team header in the team's own colour. */}
      <section className="overflow-hidden rounded-[28px] shadow-[0_30px_60px_-30px_rgb(11_12_15/0.6)]" style={{ background: team.color, color: fg }}>
        <div className="flex flex-wrap items-end justify-between gap-4 p-5 sm:p-7">
          <div className="min-w-0">
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase opacity-70">My squad</p>
            <p className="mt-1 font-display text-4xl leading-none font-extrabold tracking-tight sm:text-5xl">{team.name}</p>
          </div>
          <span className="font-display text-6xl leading-none font-extrabold tracking-tighter opacity-30">{team.short_name}</span>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-black/10 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map(([label, value]) => (
            <div key={label} className="px-5 py-4" style={{ background: team.color }}>
              <dt className="text-[11px] font-semibold tracking-wider uppercase opacity-70">{label}</dt>
              <dd className="mt-0.5 font-display text-xl font-extrabold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {roster.length === 0 ? (
        <p className="card px-6 py-14 text-center text-sm text-stone-500">No players yet. Win a bid on the Auction tab and they show up here.</p>
      ) : (
        <ol className="grid gap-4 md:grid-cols-2">
          {roster.map((l, i) => {
            const photos = media.get(l.id) ?? [];
            const paid = Number(l.current_bid);
            const base = Number(l.start_price);
            const over = base > 0 ? Math.round(((paid - base) / base) * 100) : 0;
            const fields = Object.entries(l.custom_fields ?? {});
            return (
              <li key={l.id} className="card flex flex-col overflow-hidden">
                <div className="flex gap-4 p-4">
                  <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-stone-100 sm:h-32 sm:w-32">
                    {photos[0] ? (
                      <MediaThumb media={photos[0]} sizes="128px" className="h-full w-full" />
                    ) : (
                      <div className="plate flex h-full w-full items-center justify-center font-display text-4xl font-extrabold">{l.title.slice(0, 1).toUpperCase()}</div>
                    )}
                    {photos.length > 1 && <span className="chip absolute right-1.5 bottom-1.5 bg-ink/80 py-0.5 text-[11px] text-snow">+{photos.length - 1}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] tracking-[0.16em] text-stone-500 uppercase">
                      #{String(i + 1).padStart(2, "0")} · Lot {l.position + 1}
                    </p>
                    <h3 className="mt-0.5 font-display text-xl leading-tight font-extrabold tracking-tight">{l.title}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {l.retained && <span className="chip bg-sky-100 text-sky-800">Retained</span>}
                      {l.rtm_team_id === team.id && <span className="chip bg-violet-100 text-violet-800">Right to match</span>}
                      {l.points != null && <span className="chip bg-brand-100 text-brand-800">{l.points} pts</span>}
                    </div>
                    <div className="mt-3 flex items-end gap-4">
                      <div>
                        <p className="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">Bought for</p>
                        <p className="font-display text-2xl leading-none font-extrabold tabular-nums">{money(paid, s)}</p>
                      </div>
                      <div className="pb-0.5 text-xs text-stone-500">
                        Base {money(base, s)}
                        {over > 0 && <span className="ml-1 font-semibold text-brand-700">+{over}%</span>}
                      </div>
                    </div>
                  </div>
                </div>
                {(fields.length > 0 || l.description) && (
                  <div className="mt-auto space-y-3 border-t border-[var(--line)] p-4">
                    {fields.length > 0 && (
                      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                        {fields.map(([k, v]) => (
                          <div key={k} className="rounded-xl bg-stone-900/[0.04] px-3 py-2 dark:bg-snow/[0.05]">
                            <dt className="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">{k}</dt>
                            <dd className="font-medium break-words">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {l.description && <p className="text-sm whitespace-pre-line text-stone-600">{l.description}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
