-- Small copies of photos for lists (cards, grids, strips): about a tenth of the
-- bytes of the full image, so lists load faster and use less Storage egress.
-- The browser makes them at upload time; older photos without one fall back to
-- the full image.

alter table public.lot_media
  add column thumb_path text check (thumb_path is null or char_length(thumb_path) <= 300);

alter table public.auctions
  add column cover_thumb_url text check (cover_thumb_url is null or char_length(cover_thumb_url) <= 600);
grant update (cover_thumb_url) on public.auctions to authenticated;

-- Thumbnails are referenced files too: the nightly sweep must keep them.
create or replace function public.storage_orphans(p_limit int default 500)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
    from storage.objects o
   where o.created_at < now() - interval '1 day'
     and (
       (o.bucket_id = 'lot-media' and not exists (
             select 1 from public.lot_media m where m.path = o.name or m.thumb_path = o.name))
       or (o.bucket_id = 'auction-branding' and not exists (
             select 1 from public.auctions a
              where a.cover_url like '%/auction-branding/' || o.name
                 or a.cover_thumb_url like '%/auction-branding/' || o.name))
       or (o.bucket_id = 'avatars' and not exists (
             select 1 from public.profiles p where p.avatar_url like '%/avatars/' || o.name))
     )
   limit greatest(1, least(p_limit, 1000));
$$;
revoke execute on function public.storage_orphans(int) from public, anon, authenticated;
grant execute on function public.storage_orphans(int) to service_role;
