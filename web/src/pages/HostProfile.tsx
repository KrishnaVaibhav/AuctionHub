import { StarIcon, GavelIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { supabase } from "../lib/supabase";
import { dateTime } from "../lib/format";
import { categoryLabel } from "../lib/categories";
import { CategoryIcon } from "../components/CategoryIcon";
import type { Auction } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { AuctionBadge } from "../components/StatusBadge";
import { FollowButton } from "../components/FollowButton";
import { NotFound } from "./NotFound";
import { TrophyShelf } from "../components/TrophyShelf";
import { BadgeGrid } from "../components/Progress";
import { useBadges, useEventTitles } from "../lib/progress";
import { TIER_STYLE, useHostTiers } from "../lib/hostTiers";
import { usePageTitle } from "../lib/usePageTitle";
import { t } from "../lib/i18n";
import { photoSrcSet } from "../lib/media";
import { Masthead } from "../components/Masthead";
import { EmptyState } from "../components/EmptyState";

interface PublicProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  joined: string;
  followers: number;
  following: number;
  auctions_hosted: number;
  lots_sold: number;
  seller_rating: { avg: number | null; count: number };
  buyer_rating: { avg: number | null; count: number };
}

interface Review {
  id: number;
  stars: number;
  comment: string | null;
  role: string;
  created_at: string;
}

function StarRow({ avg, count, label }: { avg: number | null; count: number; label: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">{label}</p>
      <p className="mt-1 font-display text-xl font-bold">
        {count ? (
          <>
            <StarIcon className="inline text-brand-500" size="0.9em" weight="fill" aria-hidden="true" /> {Number(avg).toFixed(1)} <span className="text-sm font-normal text-stone-500">({count})</span>
          </>
        ) : (
          <span className="text-sm font-normal text-stone-500">No ratings yet</span>
        )}
      </p>
    </div>
  );
}

export function HostProfile() {
  const { username } = useParams();
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined);
  usePageTitle(profile === null ? t("Page not found") : profile?.display_name);
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    if (!username) return;
    void supabase.rpc("public_profile", { p_username: username }).then(async ({ data }) => {
      const p = (data as PublicProfile | null) ?? null;
      setProfile(p);
      if (!p) return;
      const [a, r] = await Promise.all([
        supabase.from("auctions").select("*").eq("host_id", p.id).eq("visibility", "public").neq("status", "draft").order("created_at", { ascending: false }).limit(50),
        supabase.from("ratings").select("id, stars, comment, role, created_at").eq("ratee_id", p.id).order("created_at", { ascending: false }).limit(20),
      ]);
      setAuctions((a.data as Auction[] | null) ?? []);
      setReviews((r.data as Review[] | null) ?? []);
    });
  }, [username]);

  if (profile === undefined) return <div className="h-40 skeleton rounded-2xl" />;
  if (profile === null) return <NotFound />;

  const active = auctions.filter((a) => ["live", "paused", "scheduled"].includes(a.status));
  const past = auctions.filter((a) => !["live", "paused", "scheduled"].includes(a.status));

  return (
    <div className="space-y-6">
      <Masthead
        lead={<Avatar name={profile.display_name} url={profile.avatar_url} size={112} />}
        eyebrow={
          <>
            @{profile.username} · joined {new Date(profile.joined).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
          </>
        }
        title={profile.display_name}
        actions={<FollowButton hostId={profile.id} onChange={(f) => setProfile({ ...profile, followers: profile.followers + (f ? 1 : -1) })} />}
      >
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <TierChip hostId={profile.id} />
          {(
            [
              [profile.followers, "followers"],
              [profile.auctions_hosted, "auctions"],
              [profile.lots_sold, "lots sold"],
            ] as const
          ).map(([n, label]) => (
            <p key={label}>
              <span className="block font-display text-4xl leading-none font-extrabold tracking-tight text-brand-400 tabular-nums">{n}</span>
              <span className="font-mono text-[11px] tracking-[0.18em] text-stone-500 uppercase">{label}</span>
            </p>
          ))}
        </div>
      </Masthead>

      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4">
          <StarRow label="As a seller" avg={profile.seller_rating.avg} count={profile.seller_rating.count} />
        </div>
        <div className="card p-4">
          <StarRow label="As a buyer" avg={profile.buyer_rating.avg} count={profile.buyer_rating.count} />
        </div>
      </div>

      <ProfileExtras userId={profile.id} />

      <AuctionList title="Live and upcoming" rows={active} empty="Nothing live or scheduled right now." />
      <AuctionList title="Past auctions" rows={past} empty="No past auctions." />

      {reviews.length > 0 && (
        <section>
          <h2 className="section-title mb-3">Recent reviews</h2>
          <div className="card divide-y divide-stone-900/[0.06]">
            {reviews.map((r) => (
              <div key={r.id} className="px-4 py-3 text-sm">
                <p>
                  <span className="inline-flex" aria-label={`${r.stars} of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <StarIcon key={n} size={14} weight="fill" className={n <= r.stars ? "text-brand-500" : "text-stone-300"} aria-hidden="true" />
                    ))}
                  </span>
                  <span className="ml-2 text-xs text-stone-500">as {r.role} · {dateTime(r.created_at)}</span>
                </p>
                {r.comment && <p className="mt-1 text-stone-700">{r.comment}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AuctionList({ title, rows, empty }: { title: string; rows: Auction[]; empty: string }) {
  return (
    <section>
      <h2 className="section-title mb-3">{title}</h2>
      {rows.length === 0 ? (
        <EmptyState compact icon={GavelIcon} title={empty} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5">
          {rows.map((a) => (
            <Link viewTransition key={a.id} to={`/a/${a.id}`} className="card flex gap-3 overflow-hidden p-3 card-hover">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                {a.cover_url && <img src={a.cover_thumb_url ?? a.cover_url} srcSet={photoSrcSet(a.cover_url!, a.cover_thumb_url, 960, 2400)} sizes="(min-width: 640px) 33vw, 100vw" decoding="async" alt="" className="h-full w-full object-cover" loading="lazy" />}
              </div>
              <div className="min-w-0">
                <AuctionBadge status={a.status} />
                <p className="mt-1 line-clamp-1 text-sm font-semibold">{a.title}</p>
                <p className="flex items-center gap-1 text-xs text-stone-500">
                  {a.category ? (
                    <>
                      <CategoryIcon name={a.category} className="h-3.5 w-3.5" /> {categoryLabel(a.category)}
                    </>
                  ) : a.mode === "league" ? (
                    "Team league"
                  ) : (
                    ""
                  )}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function TierChip({ hostId }: { hostId: string }) {
  const tier = useHostTiers([hostId]).get(hostId);
  return tier ? <span className={`chip mt-1 ${TIER_STYLE[tier].cls}`}>{TIER_STYLE[tier].label}</span> : null;
}

function ProfileExtras({ userId }: { userId: string }) {
  const badges = useBadges(userId);
  const events = useEventTitles();
  return (
    <>
      {badges.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">Badges</h2>
          <BadgeGrid badges={badges} events={events} />
        </section>
      )}
      <TrophyShelf userId={userId} />
    </>
  );
}
