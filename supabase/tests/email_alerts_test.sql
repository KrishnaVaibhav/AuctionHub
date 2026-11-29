-- pgTAP tests: email alerts for wins and deal chat.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000f301', 'winner@test.dev', now()),
  ('00000000-0000-0000-0000-00000000f302', 'quiet@test.dev', now()),
  ('00000000-0000-0000-0000-00000000f303', 'unconfirmed@test.dev', null);
insert into public.contact_settings (user_id, email_alerts) values ('00000000-0000-0000-0000-00000000f302', false);

insert into public.notifications (user_id, kind, title, body, link, created_at) values
  ('00000000-0000-0000-0000-00000000f301', 'won', 'You won "Clock"', 'Final price INR 150.00.', '/me', now() - interval '5 minutes'),
  ('00000000-0000-0000-0000-00000000f301', 'deal', 'New message about "Clock"', 'When can you pick up?', '/me', now() - interval '5 minutes'),
  ('00000000-0000-0000-0000-00000000f301', 'deal', 'New message about "Clock"', 'Hello?', '/me', now() - interval '4 minutes'),
  ('00000000-0000-0000-0000-00000000f301', 'won', 'You won "Fresh"', 'Just now.', '/me', now()),
  ('00000000-0000-0000-0000-00000000f302', 'won', 'You won "Vase"', 'Final price INR 90.00.', '/me', now() - interval '5 minutes'),
  ('00000000-0000-0000-0000-00000000f303', 'won', 'You won "Lamp"', 'Final price INR 70.00.', '/me', now() - interval '5 minutes');

select is(public.send_email_alerts(), 0, 'nothing is sent until the email secrets are set');

select vault.create_secret('test-api-key', 'brevo_api_key');
select vault.create_secret('alerts@test.dev', 'email_from');
select vault.create_secret('https://auctionhub.test/', 'site_url');

select is(public.send_email_alerts(), 2, 'one win and one deal-chat email go out');
select is((select count(*)::int from net.http_request_queue where url = 'https://api.brevo.com/v3/smtp/email'), 2, 'through the Brevo API');
select ok(exists (select 1 from net.http_request_queue where convert_from(body, 'utf8') like '%https://auctionhub.test/me%'), 'with a link to the app');
select is((select email_status from public.notifications where user_id = '00000000-0000-0000-0000-00000000f301' and body = 'Hello?'), 'skipped',
  'a second deal message within the hour is not emailed');
select ok((select email_status is null from public.notifications where title = 'You won "Fresh"'), 'a notification under 2 minutes old waits (it may still be read in the app)');
select is((select email_status from public.notifications where user_id = '00000000-0000-0000-0000-00000000f302'), 'skipped', 'people who turned alerts off get none');
select is(public.send_email_alerts(), 0, 'nothing is sent twice, and unconfirmed addresses are skipped');

select * from finish();
rollback;
