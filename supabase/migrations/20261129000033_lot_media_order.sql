-- Hosts choose a lot's cover and the order of its photos and videos.
-- The first item (lowest position) is the cover everywhere.

create or replace function public.reorder_lot_media(p_lot_id uuid, p_media_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  aid uuid;
begin
  select auction_id into aid from public.lots where id = p_lot_id;
  if aid is null then
    raise exception 'Lot not found' using errcode = 'P0001';
  end if;
  if not public.auction_perm(aid, 'edit') then
    raise exception 'Only the host can do this' using errcode = 'P0001';
  end if;
  -- Items named come first, in that order; any not named keep their order after them.
  update public.lot_media m
     set position = o.pos
    from (
      select x.id, row_number() over (order by coalesce(array_position(p_media_ids, x.id), 1000000), x.position, x.created_at) - 1 as pos
        from public.lot_media x
       where x.lot_id = p_lot_id
    ) o
   where m.id = o.id;
end;
$$;
revoke execute on function public.reorder_lot_media(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_lot_media(uuid, uuid[]) to authenticated;
