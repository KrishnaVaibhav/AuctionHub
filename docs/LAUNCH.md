# Launch checklist

What is done in code, and what is left for the owner before inviting real users.
This is a working list, not legal advice: have a lawyer in India read the Terms
and Privacy pages before launch.

## Done in code

- [x] Sign-up asks for an 18+ confirmation and agreement to the Terms and Privacy Policy (required checkbox).
      The account keeps `terms_version`, `terms_accepted_at` and `age_confirmed` in its user metadata.
- [x] Google sign-in shows the same notice under the button.
- [x] Privacy Policy: minimum age, consent record, Sentry named, notifications, every browser storage use,
      the rights section (download, correct, delete, complain to the Data Protection Board), security and breach notice.
- [x] Terms: platform role (not seller, no payments), host duties, banned items, leagues and games have no cash value,
      copyright complaints, suspension, liability cap, indemnity, Indian law and courts.
- [x] Operator and Grievance Officer section on both pages (24 h acknowledgement, 15 day resolution), read from `web/src/lib/legal.ts`.
- [x] Supabase keep-alive: `.github/workflows/keepalive.yml` reads one public row Mon, Wed and Fri. The nightly
      encrypted backup (`backup.yml`) also touches the database. A failed run emails you.
- [x] Already in place: security headers (CSP, no framing), self-service data download and account deletion,
      automatic data retention, encrypted nightly backups, no tracking cookies (no cookie banner needed).

## Owner to-do (in order)

1. **Fill in `web/src/lib/legal.ts`**: operator legal name, address, Grievance Officer name and email, and the
   city whose courts hear disputes. Until then the pages show "to be added". Use an email you read daily.
2. **Lawyer review** of `/terms` and `/privacy` (one paid hour is enough). Ask in particular about:
   - whether the Consumer Protection (E-Commerce) Rules, 2020 treat AuctionHub as a marketplace (hosts selling goods to buyers);
   - the DPDP Rules timelines that apply to you;
   - the ₹1,000 liability cap.
3. **Email for sign-ups**: Supabase's built-in mailer sends only a few emails an hour. Add your own SMTP
   (for example Resend or Brevo, both have free tiers) under Supabase → Authentication → Emails → SMTP.
   Do this before any marketing push, or confirmations will stop arriving.
4. **Supabase plan**: the free plan pauses idle projects (now covered by the keep-alive) and has no point-in-time
   recovery. Nightly backups cover you for now. Move to Pro when real money changes hands through hosts
   or when you have steady daily users.
5. **Keep GitHub Actions alive**: GitHub turns off scheduled workflows in a repository with no commits for 60 days.
   If you stop committing, open Actions → keepalive → Run workflow once a month, or push any small change.
6. **Restore test**: once, download a backup artifact and restore it into a scratch Supabase project
   (`docs/OPERATIONS.md`, section 2). A backup you have never restored is a guess.
7. **Sentry**: set `VITE_SENTRY_DSN` for production builds so crashes reach you (free tier is enough).
8. **Google sign-in**: in Google Cloud, set the app name, logo, support email and links to `/privacy` and `/terms`
   on the consent screen, and publish it (not "testing"), or only test users can sign in.
9. **Real names in leagues**: do not use real league, team or player names or logos (IPL and so on) in your
   own marketing, screenshots or demo data. Hosts may use them in their private leagues (the Terms cover this).
10. **Domain** (later, see `docs/MARKETING.md`): when you move from `workers.dev`, add the new domain in
    Cloudflare, update the Supabase Auth Site URL and redirect URLs, the Google OAuth redirect, and
    redirect the old address to the new one (301) so links shared on WhatsApp keep working.
