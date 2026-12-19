# Production readiness

Status: **not ready for public launch**. The blockers are commercial and legal, not
architectural.

## Environments

| Concern | Development | Staging | Production |
| --- | --- | --- | --- |
| Database | PGlite in `.data/` | Postgres + `DATABASE_URL` | Postgres, managed backups |
| Payments | disabled | Stripe test keys | live keys, founder approval only |
| AI | unset (refuses honestly) | sandbox key | metered key |
| Media | none | `VIDEO_PROVIDER` test | signed playback |

## Deploy runbook

1. `npm ci && npm run build` on Node 22.
2. Set every variable listed in `.env.example`; `DATABASE_URL` and the brand values are mandatory, and any webhook secret you enable is mandatory. `SESSION_SECRET` is reserved and unused (sessions are opaque database-backed tokens).
3. `npm run db:migrate` then `npm run db:seed` (catalogue) and, for a reference deployment, `npm run db:seed-reference` + `npm run db:seed-exercises`.
4. `npm run db:verify` must report zero failures before traffic.
5. Create the first administrator with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, then remove them from the environment.
6. Point Stripe at `/api/billing/webhook` with the signing secret; keep `BILLING_ENABLED` off until a test payment is verified end to end.
7. Health: `/` returns 200; `/admin/*` redirects to sign-in for anonymous users.
8. Rollback: redeploy the previous image; migrations are forward-only, so restore the database snapshot instead of editing applied migrations.

## Required external services

- Stripe (or an equivalent PSP with merchant approval), two recurring prices, webhook endpoint.
- An OpenAI-compatible chat provider plus speech endpoints (only if voice is offered).
- A video provider with signed playback.
- Object storage with private buckets for certificates and textbooks.
- Transactional email for verification and payment-failure notices.
- Error tracking and uptime monitoring (not yet wired).

## Open blockers

- No payment credentials: checkout refuses to charge and says so.
- No instructional video assets.
- Certificate review has not been exercised with a real reviewer and real documents.
- No data-retention scheduler; retention is enforced by explicit deletion actions only.
- Legal review of privacy/consumer terms for launch markets is outstanding.
