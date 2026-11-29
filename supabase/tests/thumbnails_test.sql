-- pgTAP tests: photo thumbnails are kept by the nightly orphan sweep.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000f201', 'thost@test.dev');
insert into public.auctions (id, host_id, title, settings, cover_url, cover_thumb_url) values
  ('f3000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000f201', 'Thumbs', '{}',
   'https://x.supabase.co/storage/v1/object/public/auction-branding/f3000000-0000-0000-0000-000000000001/c.webp',
   'https://x.supabase.co/storage/v1/object/public/auction-branding/f3000000-0000-0000-0000-000000000001/c.thumb.webp');
insert into public.lots (id, auction_id, title, start_price) values
  ('f3100000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', 'Vase', 10);
insert into public.lot_media (lot_id, path, thumb_path, kind) values
  ('f3100000-0000-0000-0000-000000000001', 'f3000000/f3100000/a.webp', 'f3000000/f3100000/a.thumb.webp', 'image');

insert into storage.objects (bucket_id, name, created_at) values
  ('lot-media', 'f3000000/f3100000/a.webp', now() - interval '2 days'),
  ('lot-media', 'f3000000/f3100000/a.thumb.webp', now() - interval '2 days'),
  ('lot-media', 'f3000000/f3100000/gone.webp', now() - interval '2 days'),
  ('auction-branding', 'f3000000-0000-0000-0000-000000000001/c.webp', now() - interval '2 days'),
  ('auction-branding', 'f3000000-0000-0000-0000-000000000001/c.thumb.webp', now() - interval '2 days');

select ok(not exists (select 1 from public.storage_orphans() where name = 'f3000000/f3100000/a.thumb.webp'), 'a lot photo''s thumbnail is kept');
select ok(not exists (select 1 from public.storage_orphans() where name like '%/c.thumb.webp'), 'a cover''s thumbnail is kept');
select ok(exists (select 1 from public.storage_orphans() where name = 'f3000000/f3100000/gone.webp'), 'an unreferenced file is still swept');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000f201","role":"authenticated"}';
select lives_ok($$update public.auctions set cover_thumb_url = null where id = 'f3000000-0000-0000-0000-000000000001'$$,
  'the host can set the cover thumbnail');

select * from finish();
rollback;
