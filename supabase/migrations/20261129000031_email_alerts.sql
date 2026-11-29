-- Email alerts for won lots and deal-chat messages, sent through Brevo's HTTP
-- API with pg_net. Off until three Vault secrets exist (see docs/OPERATIONS.md):
-- brevo_api_key, email_from (a sender verified in Brevo) and site_url.
--
-- An alert is emailed only if its notification is still unread 2 minutes after
-- it was created (someone in the app already saw it), at most one deal-chat
-- email per person per hour, never to unconfirmed or deleted addresses, and
-- never to people who turned email alerts off.

alter table public.contact_settings
  add column email_alerts boolean not null default true;

alter table public.notifications
  add column email_status text check (email_status in ('sent', 'skipped')),
  add column emailed_at timestamptz;

create or replace function public.send_email_alerts()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key text;
  sender  text;
  site    text;
  r       record;
  link    text;
  esc     text;
  sent    int := 0;
begin
  select max(decrypted_secret) filter (where name = 'brevo_api_key'),
         max(decrypted_secret) filter (where name = 'email_from'),
         max(decrypted_secret) filter (where name = 'site_url')
    into api_key, sender, site
    from vault.decrypted_secrets
   where name in ('brevo_api_key', 'email_from', 'site_url');
  if api_key is null or sender is null or site is null then
    return 0;
  end if;
  site := rtrim(site, '/');

  for r in
    select n.id, n.user_id, n.kind, n.title, n.body, n.link, u.email, u.email_confirmed_at,
           coalesce(cs.email_alerts, true) as wants
      from public.notifications n
      join auth.users u on u.id = n.user_id
      left join public.contact_settings cs on cs.user_id = n.user_id
     where n.kind in ('won', 'deal')
       and n.read_at is null
       and n.email_status is null
       and n.created_at < now() - interval '2 minutes'
       and n.created_at > now() - interval '1 day'
     order by n.id
     limit 50
  loop
    if not r.wants or r.email is null or r.email_confirmed_at is null or r.email like '%@deleted.invalid'
       or (r.kind = 'deal' and exists (
             select 1 from public.notifications x
              where x.user_id = r.user_id and x.kind = 'deal' and x.email_status = 'sent' and x.emailed_at > now() - interval '1 hour'))
    then
      update public.notifications set email_status = 'skipped', emailed_at = now() where id = r.id;
      continue;
    end if;

    link := site || coalesce(r.link, '/');
    esc := replace(replace(replace(coalesce(r.body, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
    perform net.http_post(
      url := 'https://api.brevo.com/v3/smtp/email',
      body := jsonb_build_object(
        'sender', jsonb_build_object('name', 'AuctionHub', 'email', sender),
        'to', jsonb_build_array(jsonb_build_object('email', r.email)),
        'subject', r.title,
        'textContent', concat_ws(E'\n\n', nullif(r.body, ''), 'Open AuctionHub: ' || link,
                                 'Turn these emails off in your account: ' || site || '/account'),
        'htmlContent', concat(
          '<p>', esc, '</p>',
          '<p><a href="', link, '">Open AuctionHub</a></p>',
          '<p style="color:#78716c;font-size:12px">Turn these emails off in <a href="', site, '/account">your account</a>.</p>')),
      headers := jsonb_build_object('api-key', api_key, 'Content-Type', 'application/json', 'Accept', 'application/json'),
      timeout_milliseconds := 10000);
    update public.notifications set email_status = 'sent', emailed_at = now() where id = r.id;
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;
revoke execute on function public.send_email_alerts() from public, anon, authenticated;

select cron.schedule('email-alerts', '* * * * *', $$select public.send_email_alerts()$$);
