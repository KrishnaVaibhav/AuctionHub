import { serverNow } from "../../lib/clock";
import type { Auction, LeagueTeam, Lot } from "../../lib/types";

/**
 * Sample data for the user guide's demos. Typed against the app's real data
 * types: when a field is added or renamed, these stop compiling, so the guide
 * is updated with the app rather than drifting from it.
 */

/** An ISO time `ms` from now, on the same clock the countdowns use. */
export const fromNow = (ms: number) => new Date(serverNow() + ms).toISOString();

export function sampleAuction(over: Partial<Auction> = {}): Auction {
  return {
    id: "guide-auction",
    host_id: "guide-host",
    title: "Sunday collectors' sale",
    description: "",
    status: "live",
    mode: "standard",
    visibility: "public",
    category: "collectibles",
    tags: [],
    starts_at: fromNow(-60_000),
    ends_at: null,
    paused_at: null,
    settings: { currency: "INR", anti_snipe_seconds: 30 },
    cover_url: null,
    stream_url: null,
    created_at: fromNow(-86_400_000),
    ...over,
  };
}

let n = 0;
export function sampleLot(over: Partial<Lot> = {}): Lot {
  n += 1;
  return {
    id: `guide-lot-${n}`,
    auction_id: "guide-auction",
    position: 0,
    title: "1950s Bakelite radio",
    description: "",
    start_price: 2000,
    buy_now_price: null,
    custom_fields: {},
    status: "open",
    current_bid: null,
    current_winner_id: null,
    bid_count: 0,
    extensions: 0,
    reserve_met: true,
    opens_at: fromNow(-60_000),
    ends_at: fromNow(120_000),
    winner_team_id: null,
    points: null,
    sale_type: "english",
    sale_settings: {},
    rtm_team_id: null,
    rtm_offered: false,
    retained: false,
    ...over,
  };
}

export function sampleTeam(over: Partial<LeagueTeam> = {}): LeagueTeam {
  return {
    id: "guide-team",
    auction_id: "guide-auction",
    owner_id: "guide-you",
    name: "Coastal Kites",
    short_name: "CK",
    color: "#f59e0b",
    purse_left: 41_500_000,
    rtm_used: 0,
    created_at: fromNow(-86_400_000),
    ...over,
  };
}

/** The other bidder in the demos. */
export const RIVAL = "Rohan";
