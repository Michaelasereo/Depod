# Depod launch checklist (Fri 18 Dec 2026)

Tick each line on the production deployment, not a preview.

## 1. Merge and deploy

- [ ] Merge in order: #6 people → #7 collab → #8 billing → #9 site → #10 hardening
- [ ] Production deploy is green; `/` shows the marketing site

## 2. Environment variables (Vercel › Project › Settings › Environment Variables, Production)

| Variable                                                       | What it switches on                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------ |
| `SUPABASE_SECRET_KEY`                                          | Server actions that need the admin key (already set)               |
| `DEPOD_SECRET`                                                 | Second-step cookie (already set)                                   |
| `NEXT_PUBLIC_SITE_URL`                                         | Links in emails, e.g. `https://depod.app`                          |
| `RESEND_API_KEY`, `EMAIL_FROM`                                 | Invites, daily summary, receipts, payment and trial emails         |
| `PAYSTACK_SECRET_KEY`                                          | Checkout, renewals, webhook                                        |
| `CRON_SECRET`                                                  | Daily summary and billing runs (Vercel sends it automatically)     |
| `SALES_EMAIL`                                                  | Where Enterprise enquiries are emailed (they're stored either way) |
| `NEXT_PUBLIC_SENTRY_DSN`                                       | Error reports                                                      |
| `NEXT_PUBLIC_POSTHOG_KEY` (+ `NEXT_PUBLIC_POSTHOG_HOST` if EU) | Page views                                                         |

## 3. Outside services

- [ ] Custom domain added in Vercel; Vercel Authentication (SSO) off for production
- [ ] Supabase › Authentication › URL configuration: Site URL = the domain; redirect URLs include `https://<domain>/**`
- [ ] Supabase › Authentication › Emails › Magic link: paste `supabase/templates/magic-link.html`, subject "Your Depod sign-in link"
- [ ] Supabase › Authentication › SMTP: use Resend so sign-in emails come from the Depod domain
- [ ] Google OAuth consent screen: production domain, logo, privacy and terms links
- [ ] Paystack: live keys, USD enabled on the account, webhook URL `https://<domain>/api/paystack/webhook`
- [ ] Resend: domain verified (SPF, DKIM)

## 4. Smoke test on production

- [ ] Try the demo board signed out → Export → sign up → board saved as Untitled moodboard → PNG downloads
- [ ] Google sign-in and email link sign-in; second step
- [ ] Create a team → invite a second account → accept → comment, react, lock a direction
- [ ] Buy Pro on a personal workspace with a real card, see the receipt and the invoice; refund it in Paystack
- [ ] Cancel → plan shows "Moves to Free on …"
- [ ] Share link opens signed out
- [ ] Phone: home page, Email me the link
- [ ] Dark theme in Preferences; marketing pages stay light
- [ ] A broken URL shows "We can't find this page"; turning wifi off shows the offline notice

## 5. Before announcing

- [ ] Michael reviews the draft copy in `src/content/site.ts` (FAQ answers, pricing answers, Privacy, Terms); legal review of Privacy and Terms
- [ ] Contrast: `text-secondary` (3.4:1) and `text-tertiary` (2.0:1) are under WCAG AA for body text; decide whether to darken the tokens
- [ ] Sentry receives a test error; PostHog shows page views
- [ ] Supabase backups on (Pro plan) and the 46 policy tests pass: `supabase/tests`

## Results from the Phase 8 checks

- Load test: 200 images in one bento render in about 1 s with no long tasks; Shuffle repaints in about 0.15 s. Arranging 2,000 images stays under 1 s (unit test).
- Accessibility (axe): structural issues fixed (table header, header landmark on sign-in). Remaining: colour contrast of the secondary and tertiary text tokens (design decision).
