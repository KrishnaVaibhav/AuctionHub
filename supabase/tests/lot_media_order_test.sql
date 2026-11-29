-- pgTAP tests: hosts reorder lot media and pick the cover.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000f401', 'mhost@test.dev'),
  ('00000000-0000-0000-0000-00000000f402', 'mother@test.dev');
insert into public.auctions (id, host_id, title, settings) values
  ('f5000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000f401', 'Order', '{}');
insert into public.lots (id, auction_id, title, start_price) values
  ('f5100000-0000-0000-0000-000000000001', 'f5000000-0000-0000-0000-000000000001', 'Chair', 10);
insert into public.lot_media (id, lot_id, path, kind, position) values
  ('f5200000-0000-0000-0000-000000000001', 'f5100000-0000-0000-0000-000000000001', 'a.webp', 'image', 0),
  ('f5200000-0000-0000-0000-000000000002', 'f5100000-0000-0000-0000-000000000001', 'b.webp', 'image', 1),
  ('f5200000-0000-0000-0000-000000000003', 'f5100000-0000-0000-0000-000000000001', 'c.mp4', 'video', 2);

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000f401","role":"authenticated"}';
select public.reorder_lot_media('f5100000-0000-0000-0000-000000000001', array['f5200000-0000-0000-0000-000000000003']::uuid[]);
select is((select path from public.lot_media where lot_id = 'f5100000-0000-0000-0000-000000000001' order by position limit 1), 'c.mp4',
  'the chosen item becomes the cover');
select is((select string_agg(path, ',' order by position) from public.lot_media where lot_id = 'f5100000-0000-0000-0000-000000000001'),
  'c.mp4,a.webp,b.webp', 'the rest keep their order');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000f402","role":"authenticated"}';
select throws_ok($$select public.reorder_lot_media('f5100000-0000-0000-0000-000000000001', array[]::uuid[])$$,
  'P0001', 'Only the host can do this', 'nobody else can reorder');

select * from finish();
rollback;
