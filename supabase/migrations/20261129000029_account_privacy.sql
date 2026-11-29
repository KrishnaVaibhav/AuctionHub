-- Account privacy: download everything AuctionHub holds about you, and delete your account.
--
-- Deleting keeps the records other people rely on (bids, sales, ratings, auctions
-- you hosted) but cuts them loose from you: the profile becomes "Deleted user",
-- private data and messages are removed, and the sign-in details are wiped so
-- the account can't be used or traced back. It is refused while you still have
-- something in progress that others depend on.

-- ---------------------------------------------------------------------------
-- Export
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (
      select jsonb_build_object('id', u.id, 'email', u.email, 'phone', u.phone, 'created_at', u.created_at,
                                'last_sign_in_at', u.last_sign_in_at, 'sign_in_provider', u.raw_app_meta_data ->> 'provider')
        from auth.users u where u.id = uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'contact_settings', (select to_jsonb(c) - 'user_id' from public.contact_settings c where c.user_id = uid),
    'bids', coalesce((
      select jsonb_agg((to_jsonb(b) - 'bidder_id') || jsonb_build_object('lot', l.title, 'auction_id', l.auction_id) order by b.created_at)
        from public.bids b join public.lots l on l.id = b.lot_id where b.bidder_id = uid), '[]'),
    'auto_bids', coalesce((select jsonb_agg(to_jsonb(x) - 'bidder_id') from public.proxy_bids x where x.bidder_id = uid), '[]'),
    'sealed_bids', coalesce((select jsonb_agg(to_jsonb(x) - 'bidder_id') from public.sealed_bids x where x.bidder_id = uid), '[]'),
    'offers', coalesce((select jsonb_agg(to_jsonb(x) - 'bidder_id') from public.lot_offers x where x.bidder_id = uid), '[]'),
    'lots_won', coalesce((
      select jsonb_agg(jsonb_build_object('lot_id', l.id, 'lot', l.title, 'auction_id', l.auction_id, 'price', l.current_bid, 'closed_at', l.ends_at))
        from public.lots l where l.current_winner_id = uid and l.status = 'sold'), '[]'),
    'auctions_hosted', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'status', a.status, 'created_at', a.created_at,
                                          'lots', (select count(*) from public.lots l where l.auction_id = a.id)))
        from public.auctions a where a.host_id = uid), '[]'),
    'chat_messages', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.created_at) from public.chat_messages x where x.user_id = uid), '[]'),
    'deal_messages', coalesce((select jsonb_agg(to_jsonb(x) - 'sender_id' order by x.created_at) from public.deal_messages x where x.sender_id = uid), '[]'),
    'watch_party_messages', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.watch_party_messages x where x.user_id = uid), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.id) from public.notifications x where x.user_id = uid), '[]'),
    'watchlist', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.watchlist x where x.user_id = uid), '[]'),
    'following', coalesce((select jsonb_agg(to_jsonb(x) - 'follower_id') from public.follows x where x.follower_id = uid), '[]'),
    'ratings_given', coalesce((select jsonb_agg(to_jsonb(x) - 'rater_id') from public.ratings x where x.rater_id = uid), '[]'),
    'ratings_received', coalesce((select jsonb_agg(to_jsonb(x) - 'ratee_id' - 'rater_id') from public.ratings x where x.ratee_id = uid), '[]'),
    'predictions', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.predictions x where x.user_id = uid), '[]'),
    'badges', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.user_badges x where x.user_id = uid), '[]'),
    'league_teams', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from public.league_teams x where x.owner_id = uid), '[]'),
    'private_auctions_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.auction_members x where x.user_id = uid), '[]'),
    'co_host_of', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.auction_moderators x where x.user_id = uid), '[]'),
    'saved_searches', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.saved_searches x where x.user_id = uid), '[]'),
    'reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.auction_reminders x where x.user_id = uid), '[]'),
    -- Never the signing secret.
    'webhooks', coalesce((select jsonb_agg(to_jsonb(x) - 'host_id' - 'secret') from public.host_webhooks x where x.host_id = uid), '[]'),
    'support_requests', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from public.support_requests x where x.user_id = uid), '[]')
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Delete
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.platform_admins where user_id = uid) then
    raise exception 'Platform admins can''t delete their account. Remove yourself from platform_admins first.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.auctions where host_id = uid and status in ('scheduled', 'live', 'paused')) then
    raise exception 'End or cancel your scheduled and live auctions first' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.lots l
     where l.status = 'open'
       and (l.current_winner_id = uid or exists (select 1 from public.sealed_bids s where s.lot_id = l.id and s.bidder_id = uid))
  ) then
    raise exception 'You have bids on lots that are still open. Try again once they close.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.league_teams t join public.auctions a on a.id = t.auction_id
     where t.owner_id = uid and a.status in ('scheduled', 'live', 'paused')
  ) then
    raise exception 'Leave or finish your leagues first' using errcode = 'P0001';
  end if;

  -- Private data and everything you wrote.
  delete from public.contact_settings where user_id = uid;
  delete from public.notifications where user_id = uid;
  delete from public.watchlist where user_id = uid;
  delete from public.follows where follower_id = uid or host_id = uid;
  delete from public.saved_searches where user_id = uid;
  delete from public.auction_reminders where user_id = uid;
  delete from public.proxy_bids where bidder_id = uid;
  update public.lot_offers set status = 'withdrawn', responded_at = now() where bidder_id = uid and status = 'pending';
  delete from public.chat_messages where user_id = uid;
  delete from public.deal_messages where sender_id = uid;
  delete from public.watch_parties where owner_id = uid;
  delete from public.watch_party_messages where user_id = uid;
  delete from public.watch_party_members where user_id = uid;
  delete from public.auction_members where user_id = uid;
  delete from public.auction_moderators where user_id = uid;
  delete from public.host_webhooks where host_id = uid;
  delete from public.bingo_cards where user_id = uid;
  delete from public.xp_daily where user_id = uid;
  delete from public.support_requests where user_id = uid;
  update public.profiles set referred_by = null where referred_by = uid;

  -- Your public identity. Bids, sales, ratings and past auctions stay, as "Deleted user".
  update public.profiles
     set username = 'deleted_' || substr(replace(uid::text, '-', ''), 1, 12),
         display_name = 'Deleted user',
         avatar_url = null,
         chat_color = null,
         frame = null,
         show_shelf = false,
         referred_by = null
   where id = uid;

  -- Sign-in: nothing left to sign in with or to identify you by.
  delete from auth.identities where user_id = uid;
  delete from auth.sessions where user_id = uid;
  delete from auth.refresh_tokens where user_id = uid::text;
  delete from auth.mfa_factors where user_id = uid;
  update auth.users
     set email = 'deleted+' || replace(uid::text, '-', '') || '@deleted.invalid',
         phone = null,
         encrypted_password = '',
         raw_user_meta_data = '{}'::jsonb,
         raw_app_meta_data = jsonb_build_object('provider', 'deleted', 'deleted_at', now()),
         banned_until = 'infinity'
   where id = uid;
end;
$$;

revoke execute on function public.export_my_data(), public.delete_my_account() from public, anon;
grant execute on function public.export_my_data(), public.delete_my_account() to authenticated;
