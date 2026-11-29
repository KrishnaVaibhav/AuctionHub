# AuctionHub architecture

## Stack (all free tier)

| Layer | Service | Notes |
|---|---|---|
| Frontend + edge | Cloudflare Workers (static assets) | `web/`, deployed by Cloudflare's GitHub integration |
| Keepalive cron | Same Worker, Cron Trigger | `web/worker/index.ts`, pings Supabase every 2 days |
| Database, auth, realtime, storage | Supabase (`ap-south-1`) | `supabase/`, migrations deployed by Supabase's GitHub integration |
| CI | GitHub Actions | `.github/workflows/ci.yml`: typecheck, unit tests, build, pgTAP DB tests |
| Live video | YouTube or Twitch embed | The host pastes a link |

```
push to main
  ├─ GitHub Actions  ci.yml (must pass for PR merge)
  ├─ Supabase        applies supabase/migrations
  └─ Cloudflare      npm run build && npx wrangler deploy   (root: web/)
```

## Business rules (enforced in Postgres)

All writes that move money or state go through `SECURITY DEFINER` functions
in `supabase/migrations/20261103000002_auction_logic.sql`. Clients have
column-level grants only, so they can never set prices, winners or status
directly.

- **Auction lifecycle:** `draft → scheduled → live ⇄ paused → ended`, or `cancelled`.
  The `auction-jobs` pg_cron job runs every 15s. It starts due auctions, closes due lots and ends finished auctions.
  So "Sold" shows at once, the room also calls `close_due_lots(auction_id)` the moment a lot's clock reaches zero (`useCloseDue`). Anyone may call it; it only closes lots whose time is really up, in the same lock order as the job.
- **Lot lifecycle:** `pending → open → sold | unsold | withdrawn`.
- **`place_bid(lot, amount, max?)`:**
  - Locks the lot row (`FOR UPDATE`), so concurrent bids are serialized.
  - The minimum bid is the start price, or the current bid plus the increment from `settings.increments`.
  - **Proxy bids:** each bidder has a private ceiling. The leader's proxy defends up to its ceiling. On a tie, the earlier ceiling wins.
  - **Anti-sniping:** a bid inside `settings.anti_snipe_seconds` pushes `ends_at` to `now() + window`.
  - **First bid:** the start price, or one increment when a lot starts at 0 (`min_next_bid`, mirrored by `minNextBid` in the web app).
  - Rate limit: 5 manual bids per 10 seconds per lot.
  - Hosts cannot bid. Banned users cannot bid.
- **Reserve price:** stored in `lot_reserves`, which only the host can read. The public only sees `lots.reserve_met`.
- **Buy now:** available until the first bid. It closes the lot immediately.
- **Pause:** freezes bidding. Resume shifts every open lot's `ends_at` by the time spent paused.

## Privacy

- Public profile: display name, username and avatar only. New accounts get `user_<hash>` and `Bidder XXXX`; nothing is derived from email or the Google name.
- `contact_settings` (email share, phone, note) is readable only by its owner. `auction_results()` and `my_lots()` reveal contact details only when that person has `share_contact = true`, and only to the other side of a completed sale.
- `deal_messages`: a private chat between host and winner of a sold lot, readable only by those two (`is_deal_party()`).

## Sale types (`lots.sale_type`)

Each lot picks one. The type locks once the lot opens, and league auctions always use `english`.

- `english` (default): ascending bids with proxy auto-bids and anti-snipe. `place_bid` and `buy_now` are thin wrappers that reject other types, then call the original engine (`_place_bid_english`, `_buy_now_core`).
- New lots start with `settings.default_sale_type` (set by the "Sell by offers" and "Sealed bids" formats, or in Details & rules). CSV import and bulk photos use it too for offer and sealed; Dutch needs per-lot settings, so bulk adds fall back to standard.
- `dutch`: `sale_settings = {step, floor, interval_s}`. The price drops by `step` every `interval_s` seconds from `start_price` down to `floor`, and freezes while the auction is paused. `dutch_accept()` buys at the server's current price.
- `sealed`: `place_sealed_bid()` stores raise-only bids in `sealed_bids`. Only the bidder can read their own, not the host. The public sees only the bidder count. At close, every sealed bid is copied into `bids` and the highest wins (earliest on a tie). The reserve still applies.
- `offer`: `make_offer()` adds a row to `lot_offers` (one pending per bidder; `start_price` is the minimum offer). The host calls `respond_offer()` to accept, which sells the lot and declines the rest, or to decline. Buy now still works. Pending offers expire at close.

## Visibility

`auctions.visibility` can be:
- `public`: listed on the home page.
- `unlisted`: only people with the link.
- `private`: only the host, moderators and `auction_members`.

People join a private auction through `join_private_auction(id, code)`. The invite code is stored in `auction_secrets`, which only the host can read through `get_invite_code()`.

`auction_visible()` is the single rule behind every read policy. Bids, chat and league teams also run a trigger guard for private auctions. `auction_preview()` returns just the title, cover and host, so the invite page can show something before joining.

## Engagement, discovery and host tools

- **Notifications** (`notifications`) are created only by database triggers and cron:
  - outbid, won, sold or unsold (lot update trigger)
  - auction live: sent to followers, watchers, private members and league teams
  - deal-chat messages
  - watched lot closing within 5 minutes (cron every minute)

  Each notification is created once, read ones are removed after 30 days and all after 90. The bell receives them live, and shows system pop-ups while the app is open and permission is granted.
- **PWA:** `public/manifest.webmanifest` and `public/sw.js`. Pages are fetched from the network first with an offline fallback. Hashed assets are cached first, at most 160 files (the oldest go first). Supabase traffic is never cached. After a deploy, a tab still running the old build reloads itself once when it asks for a code chunk that no longer exists (`vite:preloadError` in `main.tsx`). Cloudflare answers such requests with the app's HTML (status 200), so the service worker never stores an HTML answer for a build file, and build files keep Cloudflare's default revalidating cache rather than a year-long one.
- **Discovery:** `auctions.category` and `tags`, `follows`, and the `/u/:username` page backed by `public_profile()`. `ratings` are written only through `rate_trade()`: the buyer rates the seller and the host rates the buyer, once per sale and editable.
- **Host tools:**
  - CSV import is parsed in the browser (`lib/csv.ts`), then rows are inserted in batches.
  - `duplicate_auction()` copies settings, lots and reserves, but not photos.
  - `auction_analytics()` is available to the host or an admin.
- **Safety:** the `chat_zfilter` trigger blocks links for non-staff (unless `settings.chat.allow_links`) and masks words from `blocked_words`. `admin_fraud_signals()` reports shared IPs between bidder and host, single-host bidders who never win, frequent bidding pairs, bid bursts and brand-new accounts winning.
- **Search engines:** the Worker serves `robots.txt` and a `sitemap.xml` covering public auctions and hosts.

## Platform admin

- Rows in `platform_admins` can only be added with direct SQL. There is no UI or RPC for it, and clients have no grants on the table:
  ```sql
  insert into public.platform_admins (user_id) select id from auth.users where email = '<owner email>';
  ```
- `is_platform_admin()` gives full read access through `auction_visible()`, `is_auction_staff()`, the auctions policy, and extra admin `select` policies on private tables (reserves, proxies, contacts, deal chats, members, mutes, watchlist).
- Monitoring RPCs, which raise "Admins only" for anyone else: `admin_overview` (counts, DB and storage usage, table sizes, cron health), `admin_users`, `admin_user_detail`, `admin_auctions`, `admin_activity`.
- Moderation, recorded in `admin_audit_log`: `admin_set_ban`, `admin_cancel_auction`, `admin_delete_auction`, `admin_remove_chat`.
- UI: `/admin`. The link appears only for admins, and the page shows Not Found to everyone else.

## Deletion and retention (free-tier size)

- `delete_auction()` (host only) works on draft, ended or cancelled auctions. The client removes storage files first, and the database cascades everything else.
- `cleanup_stale_data()` runs daily from pg_cron at 03:17 UTC and removes:
  - pg_cron run logs older than 1 day (about 5,800 rows a day otherwise)
  - moderated chat older than 1 day
  - chat of auctions that ended over 30 days ago
  - proxy bids 7 days after a lot closes
  - for auctions that ended over 90 days ago, every bid except each lot's final bid
  - deal chats 180 days after the sale
  - cancelled auctions after 30 days, and empty drafts after 30 days
- Worker cron at 03:30 UTC: `storage_orphans()` (service role only) lists files that no row references. The Worker deletes them. This needs the `SUPABASE_SERVICE_ROLE_KEY` Worker secret; without it, this step is skipped.

## Team league mode (`auctions.mode = 'league'`)

An IPL-style auction game with virtual purses (no real money).

- Teams join through `join_league()` while the league is `scheduled`. There is one team per user, and each starts with `settings.league.purse`.
- When the league starts, lots ("players") go on the block **one at a time**.
  - `lot_seconds` sets the opening timer. Each bid resets the timer to at least `bid_seconds`. `break_seconds` adds a pause between players.
- `league_bid()` checks that:
  - the bidder owns a team,
  - the team isn't already the highest bidder,
  - the squad isn't full (`squad_max`),
  - the purse can cover the bid while keeping `min_base` back for each unfilled `squad_min` slot.
- When the timer expires, any client calls `league_tick()`. It is safe for anyone to call. It closes the player (the price comes out of the winning team's purse) and opens the next. pg_cron is a fallback.
- Host tools: close or skip the current player, `league_requeue_unsold()`, `set_lot_points()`. The leaderboard ranks teams by total points, then by purse left.

### League upgrades

Settings in `settings.league`:

| Setting | Default | Meaning |
|---|---|---|
| `retain_max` | 4 | Players a team can keep |
| `rtm_cards` | 0 (off) | Right-to-match cards per team |
| `rtm_seconds` | 20 | Time to decide on a match |
| `category_max` | none | Per-category limit, e.g. `{"Overseas": 8}`, using `custom_fields.Category` |
| `trades` | true | Whether trades are allowed |
| `season` | none | Season number, set by `league_next_season()` |

- **Retention:** before the league starts, the host calls `league_retain()` or `league_unretain()`. The price comes out of the team's purse.
- **Right to match:**
  - `lots.rtm_team_id` names the previous owner.
  - When the player closes with another winner, `_close_lot` sets `rtm_offered`, extends the timer by `rtm_seconds` and notifies the previous owner.
  - `league_rtm(match)` decides. The timer running out counts as a pass.
  - The `bids_league_guard` trigger blocks other bids during the decision and enforces `category_max`.
- **Trades:**
  - Available while the league is paused or after it ends.
  - `league_propose_trade()` takes players in each direction plus cash. The receiving team calls `league_respond_trade()` to accept or reject.
  - The proposer or the host can cancel.
  - Squads and purses are re-checked when a trade is accepted. Other pending trades that involve the same players are cancelled.
- **Next season:** `league_next_season()` creates a draft league with the same teams and fresh purses, the same members, and every player. Each player's last owner gets the right to match.

## Price hints, webhooks, embed

- **Price hints:** `price_hint(category, currency, title)` returns the 25th, 50th and 75th percentile prices of public standard sales in that category over the last 365 days. It prefers title matches when there are at least 3. It returns null below 3 sales.
- **Webhooks:**
  - The `host_webhooks` table holds up to 5 per host. URLs must be https on a public host; private and internal addresses are refused.
  - Triggers on lot and auction status changes POST JSON through Supabase's built-in `pg_net`. The events are `auction.live`, `auction.ended`, `lot.sold` and `lot.unsold`.
  - The `X-AuctionHub-Signature` header is a hex HMAC-SHA256 of the body, keyed with the webhook's secret.
  - `test_webhook()` sends a ping.
- **Embed:** the Worker serves `/embed/:id`, a self-contained page. It reads the public REST API with the anon key, so RLS hides private auctions. It refreshes every 15 seconds and links to the room. Hosts copy an iframe snippet from the auction editor.

## Languages

`web/src/lib/i18n.ts` is a small helper with no extra dependencies:

- `t("English text", vars)`, where the English text is the key and missing keys fall back to English.
- Languages: Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi and Bengali, in `lib/locales/*.ts`.
- Each language loads on demand (about 3 KB gzipped).
- The language is the saved choice, else the browser language, else English.
- Changing the language remounts the routed UI.
- `i18n.test.ts` checks that every language has every key and keeps every `{placeholder}`.
- Server-generated text (error messages, notifications, chat system lines) is written in English by the database and translated in the browser by `lib/serverText.ts`: fixed sentences are looked up directly, and sentences with names or amounts are matched by pattern and rebuilt from a translated template. A deal-chat message is the sender's own words and is never translated. `serverText.test.ts` scans every migration and fails if a server message has no translation.
- Email alerts are sent in English.

## Auction settings (`auctions.settings` jsonb)

```json
{
  "currency": "INR",
  "increments": [[0, 10], [1000, 50], [5000, 100]],
  "anti_snipe_seconds": 30,
  "lot_duration_minutes": 10,
  "lot_stagger_seconds": 0,
  "chat": { "enabled": true, "slow_mode_s": 2 }
}
```

Lots close at `auctions.ends_at` if it is set and in the future. Otherwise they close `lot_duration_minutes` after going live.
Each next lot closes `lot_stagger_seconds` later.

## Realtime

Clients subscribe to Postgres Changes on `auctions`, `lots` and `chat_messages`, filtered by auction.
Bid history is refetched whenever a lot's `bid_count` changes.

- **Connection state:** `useAuctionRoom` reports `connected`. While the channel is down the room says "Reconnecting…", and every (re)subscribe reloads the room so no update is missed. A refresh that fails keeps what is on screen. With no network at all, the layout shows an offline notice.
- **Clock:** countdowns use the server clock (`server_time()` RPC). It is measured again at most once a minute (and when the tab becomes visible), keeping the measurement with the quickest round trip. Every countdown on a page runs on one shared timer and re-renders once a second (`useSecondsLeft`).

## Security headers

Every page gets a Content Security Policy and related headers (`X-Frame-Options: DENY`, `nosniff`, a strict referrer policy, `Permissions-Policy`).

- They are defined once in `web/worker/security.ts`. The Worker adds them to the pages it builds (`/a/:id`), and `web/public/_headers` carries the same set for everything Cloudflare serves directly. `security.test.ts` fails if the two differ.
- Scripts may only come from the site itself, plus the inline theme script in `index.html`, allowed by its hash. Editing that script changes the hash; the test prints the new one.
- Nobody may frame the app (`frame-ancestors 'none'`), so a Bid button can't be clickjacked. `/embed/:id` keeps its own policy, which allows framing.
- The image compressor's web worker loads its library from the site (`?url` import in `lib/media.ts`), not from a CDN.
- YouTube streams use the privacy-enhanced player (`youtube-nocookie.com`).

## Media

Supabase Storage buckets: `lot-media/{auction_id}/{lot_id}/…`, `auction-branding/{auction_id}/…` and `avatars/{user_id}/…`.
All three are public-read. Writes are limited by path ownership.
Images are converted to WebP in the browser, because the free tier has no image transforms. Any format the browser can draw is accepted (JPEG, PNG, WebP, AVIF, BMP; HEIC in Safari); GIFs stay animated, covers may stay SVG, and videos are kept as uploaded in a playable format (MP4, MOV, WebM, Ogg). Every upload area also takes drag and drop (`components/DropZone.tsx`), and lists show a video's first frame with a play badge (`components/MediaThumb.tsx`). All uploads go through
`web/src/lib/media.ts`, so moving to R2 or Cloudinary only changes that file.

## Free-tier limits to watch

- Supabase: 500 MB DB, 1 GB storage, about 5 GB egress per month, about 200 concurrent realtime connections. Projects pause after 7 idle days, which the Worker cron prevents.
- Supabase built-in email sends only a few emails per hour. Add custom SMTP (for example, Resend free) before launch.
- Cloudflare Workers: 100k requests per day. Static asset requests are free and unlimited.

## Co-hosts

`auction_moderators` rows carry `can_edit` and `can_run`. Everyone on the list moderates chat and sees private auctions; the flags make them co-hosts.

- `can_edit`: auction fields, lots, reserves and media (`auction_perm(id, 'edit')`, used by RLS and the storage path check).
- `can_run`: every function that calls `_assert_host` (go live, pause, close lots, offers, league controls, match scoring).
- Owner only (`_assert_owner` wrappers): add people, cancel, delete, duplicate, next season. Only the owner can change the flags.
- `guard_cohost_bid` blocks co-hosts from bids, sealed bids, auto-bids and offers in that auction.

## Bulk photos

`web/src/lib/bulkPhotos.ts` matches files to lots by a leading lot number (`12.jpg`, `12-2.jpg`) or by title, and groups the rest into new lots. Uploads run three at a time through `uploadMedia`.

## Bid replay

Ended auctions get a Replay tab (`BidReplay`). It reads the public `bids` history in pages of 1,000 (up to 20,000) and steps through it client-side: spotlight, top-lot race and feed. No new tables.

## League fantasy and season table

- `league_matches`, `league_player_stats`, `league_team_scores`: written only by `league_record_match` / `league_delete_match` (run permission).
- Points per stat come from `settings.league.scoring`; a `points` value on a row overrides it. Captain and vice-captain (`league_set_captain`, owner of the team) multiply by `captain_x` (2) and `vice_x` (1.5), snapshotted per match.
- `lots.points` mirrors each player's total across matches.
- **Stats import**: hosts paste a sheet, upload a CSV/JSON file, or fetch a link (CSV, Google Sheet, JSON feed). The link is kept in `settings.league.stats_url`. Links the browser can't read (CORS) go through the Worker's `POST /api/stats-fetch`: signed-in host or co-host of that auction only (checked with `auction_perm`), public https hosts only (no IP literals or local names, every redirect re-checked), 10 s timeout, 1 MB cap.
- Seasons share `auctions.series_id`; teams share `league_teams.franchise_id` across seasons. `league_season_table` (callable by anyone who can see the league) powers the public `/league/:id/season` page.

## Engagement layer

Design rule: XP, levels and badges reward watching, chatting, guessing and rating, never spending.

- **Host room controls** (`_assert_host`, so co-hosts with Run too): `host_set_announcement`, `host_spotlight` (opens a lot on every screen), `host_set_features` (whitelisted booleans in `settings.fun`: reactions, hype, celebrate, sounds, guesses, pickem, bingo, parties; all default on), `set_lot_end`, `reopen_lot`.
- **Live room moments** are client-side, derived from realtime lot row changes (`useLivePulse`): hype meter, showdown banner, "Extended!" toast, Sold! moment with confetti, synthesised sounds and vibration. Reactions travel over Realtime broadcast and are never stored.
- **Live stage** (`LiveStage`): the room's first read, sized by priority: price, then time left, then the viewer's status (the only saturated block). The header compacts while live.
- **Predictions** (`predictions`): price guesses and league pick'em via `make_prediction`; locked at the first bid; hidden until the lot closes; scored by `engagement_on_close` (price: 100/75/50/25/5 by error; pick'em: 50). Hosts, co-hosts and team owners can't play. `prediction_leaderboard` for weekly and per-auction tables.
- **Bingo** is checked by the server: `bingo_state` deals each signed-in viewer a card once (`bingo_cards`) and returns the squares hit, computed by `_bingo_hits` from stored lots and bids (`lots.extensions` counts end-time pushes); `claim_bingo` pays only for a real line, once per auction. Guests see a local card and can't claim.
- **Outbid** in the live stage asks the server once per lot whether the viewer has bid, so it survives a reload.
- **Badges** (`user_badges`) awarded by triggers: first_win, collector, sniper, bargain, night_owl, bullseye, seller, top_seller, recruiter/welcome (referral), bingo, and `event:<id>` for wins in a running themed event.
- **XP** (`profiles.xp`, daily caps in `xp_daily`): watch heartbeat, chat, guesses, ratings, bingo. Level = floor(sqrt(xp/50)) + 1. Cosmetics (chat colour at 3, frames at 5/10/15) via `set_cosmetics`.
- **Host tiers** (`host_tiers`): bronze/silver/gold from sales and seller rating; live auctions sort by tier on the home page.
- **Trophy shelf** (`trophy_shelf`): opt-in via `profiles.show_shelf`.
- **Referrals**: `/login?ref=username` stored locally, then `claim_referral` (accounts under 14 days old).
- **Watch parties**: `watch_parties`, `watch_party_members`, `watch_party_messages` (members-only RLS, realtime, 20 members, 3 parties per user per auction).
- **Reminders and alerts** (`send_reminders`, every minute): auctions starting in 10 minutes, league weeks starting tomorrow, saved searches (every 15 minutes).
- **Themed events and the daily mystery lot**: `site_events` and `mystery_drops`, managed by platform admins (Admin > Events); `mystery_today()` hides the lot until its reveal time.
- **League**: `league_fixtures` (round robin by `league_generate_fixtures`), matches join the week that has started by their date, head-to-head W-L-D computed client-side; `settings.league.trade_deadline` enforced by trigger; season awards client-side; practice draft against bots runs entirely in the browser.
- No foreign keys from `auctions.spotlight_lot_id` or `league_teams.captain_lot_id/vice_lot_id` to `lots`: a second link between those tables makes PostgREST embeds such as `lots(count)` ambiguous.
