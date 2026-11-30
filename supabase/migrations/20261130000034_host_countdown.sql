-- Host "3, 2, 1" close: the lot on stage closes a few seconds from now, so
-- everyone in the room sees the count down before the hammer falls.
-- set_lot_end keeps its 5-second floor for retiming; this is the only way to
-- go shorter, and only to a fixed 4 seconds (3 shown, plus a second for the
-- update to reach every viewer). A bid during the count still extends the
-- clock as usual, so bidders get their last chance.
create or replace function public.host_countdown_close(p_lot_id uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  l public.lots;
  v_end timestamptz := now() + interval '4 seconds';
begin
  select * into l from public.lots where id = p_lot_id;
  if l.id is null then raise exception 'Lot not found' using errcode = 'P0001'; end if;
  perform public._assert_host(l.auction_id);
  select * into l from public.lots where id = p_lot_id for update;
  if l.status <> 'open' then raise exception 'Only open lots can be retimed' using errcode = 'P0001'; end if;
  -- Never lengthen: if it already ends sooner, leave it.
  if l.ends_at is not null and l.ends_at <= v_end then return l.ends_at; end if;
  update public.lots set ends_at = v_end where id = p_lot_id;
  return v_end;
end;
$$;

revoke all on function public.host_countdown_close(uuid) from public, anon;
grant execute on function public.host_countdown_close(uuid) to authenticated;
