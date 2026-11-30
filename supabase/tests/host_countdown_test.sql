-- pgTAP tests: the host's 3-2-1 close sets a 4-second end, never lengthens, and is host-only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c301', 'chost@test.dev'),
  ('00000000-0000-0000-0000-00000000c302', 'cother@test.dev');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000c301","role":"authenticated"}';
insert into public.auctions (id, host_id, title, mode, settings) values
  ('c3000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c301', 'Count league', 'league',
   '{"currency":"INR","increments":[[0,10]],"league":{"purse":1000,"squad_max":3,"min_base":100,"lot_seconds":30,"bid_seconds":15,"break_seconds":0}}');
insert into public.lots (id, auction_id, position, title, start_price) values
  ('c3100000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', 0, 'P1', 100),
  ('c3100000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000001', 1, 'P2', 100);
select public.start_auction('c3000000-0000-0000-0000-000000000001');
reset role;
update public.lots set ends_at = now() + interval '1 minute', opens_at = now() - interval '1 second'
  where id = 'c3100000-0000-0000-0000-000000000001';
update public.lots set status = 'open' where id = 'c3100000-0000-0000-0000-000000000001';

-- Someone else can't count it down.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000c302","role":"authenticated"}';
select throws_ok($$select public.host_countdown_close('c3100000-0000-0000-0000-000000000001')$$, null, null, 'only the host can count down');

-- The host can.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000c301","role":"authenticated"}';
select lives_ok($$select public.host_countdown_close('c3100000-0000-0000-0000-000000000001')$$, 'host counts down');
reset role;
select ok((select ends_at between now() + interval '3 seconds' and now() + interval '5 seconds' from public.lots where id = 'c3100000-0000-0000-0000-000000000001'),
  'ends about 4 seconds from now');

-- Never lengthens a lot already ending sooner.
update public.lots set ends_at = now() + interval '2 seconds' where id = 'c3100000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000c301","role":"authenticated"}';
select public.host_countdown_close('c3100000-0000-0000-0000-000000000001');
reset role;
select ok((select ends_at <= now() + interval '2 seconds' from public.lots where id = 'c3100000-0000-0000-0000-000000000001'), 'does not lengthen');

-- Anonymous callers are refused outright.
set local role anon;
select throws_ok($$select public.host_countdown_close('c3100000-0000-0000-0000-000000000001')$$, '42501', null, 'anon cannot call it');

select * from finish();
rollback;
