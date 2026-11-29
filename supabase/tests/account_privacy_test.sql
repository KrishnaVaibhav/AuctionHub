-- pgTAP tests: data export and account deletion.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000f101', 'phost@test.dev', '{}'),
  ('00000000-0000-0000-0000-00000000f102', 'pbidder@test.dev', '{"full_name":"Real Name"}');
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-00000000f102', 'pbidder-google', 'google', '{"name":"Real Name"}', now(), now(), now());

insert into public.auctions (id, host_id, title, settings, status) values
  ('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000f101', 'Privacy sale', '{"currency":"INR"}', 'live');
insert into public.lots (id, auction_id, position, title, start_price, status, current_bid, current_winner_id, ends_at) values
  ('f2100000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', 0, 'Clock', 100, 'open', 150,
   '00000000-0000-0000-0000-00000000f102', now() + interval '1 hour');
insert into public.bids (lot_id, bidder_id, amount) values
  ('f2100000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000f102', 150);
insert into public.contact_settings (user_id, share_contact, phone) values ('00000000-0000-0000-0000-00000000f102', true, '+91 90000 00000');
insert into public.chat_messages (auction_id, user_id, kind, body) values
  ('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000f102', 'text', 'my phone is 90000');
insert into public.follows (follower_id, host_id) values ('00000000-0000-0000-0000-00000000f102', '00000000-0000-0000-0000-00000000f101');

-- Export
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000f102","role":"authenticated"}';
select is((public.export_my_data() -> 'account' ->> 'email'), 'pbidder@test.dev', 'the export holds the account email');
select is(jsonb_array_length(public.export_my_data() -> 'bids'), 1, 'and every bid');
select is((public.export_my_data() -> 'contact_settings' ->> 'phone'), '+91 90000 00000', 'and private contact details');
select is(jsonb_array_length(public.export_my_data() -> 'chat_messages'), 1, 'and chat messages');

-- Deletion waits for open lots you lead
select throws_ok($$select public.delete_my_account()$$, 'P0001',
  'You have bids on lots that are still open. Try again once they close.', 'a leading bidder on an open lot must wait');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000f101","role":"authenticated"}';
select throws_ok($$select public.delete_my_account()$$, 'P0001',
  'End or cancel your scheduled and live auctions first', 'a host with a live auction must end it first');

reset role;
update public.lots set status = 'sold' where id = 'f2100000-0000-0000-0000-000000000001';

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000f102","role":"authenticated"}';
select lives_ok($$select public.delete_my_account()$$, 'once the lot closed, the bidder can delete the account');
reset role;

select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000f102'), 'Deleted user', 'the profile is anonymised');
select ok((select username from public.profiles where id = '00000000-0000-0000-0000-00000000f102') like 'deleted\_%', 'with a neutral username');
select is((select count(*)::int from public.bids where bidder_id = '00000000-0000-0000-0000-00000000f102'), 1, 'the bid record stays for the sale');
select is((select current_winner_id from public.lots where id = 'f2100000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000f102'::uuid, 'and the sale still has its (anonymous) winner');
select is((select count(*)::int from public.contact_settings where user_id = '00000000-0000-0000-0000-00000000f102'), 0, 'contact details are gone');
select is((select count(*)::int from public.chat_messages where user_id = '00000000-0000-0000-0000-00000000f102'), 0, 'chat messages are gone');
select is((select count(*)::int from public.follows where follower_id = '00000000-0000-0000-0000-00000000f102'), 0, 'follows are gone');
select is((select count(*)::int from auth.identities where user_id = '00000000-0000-0000-0000-00000000f102'), 0, 'the Google link is gone');
select ok((select email from auth.users where id = '00000000-0000-0000-0000-00000000f102') like '%@deleted.invalid'
          and (select raw_user_meta_data from auth.users where id = '00000000-0000-0000-0000-00000000f102') = '{}'::jsonb,
  'the sign-in email and provider details are wiped');

select * from finish();
rollback;
