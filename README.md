# Cadence Academy

An independent, subscription-based music education platform that prepares students for
Trinity College London music qualifications. The platform is not Trinity College London,
does not book official exams and does not issue Trinity certificates.

The brand name is not final. `NEXT_PUBLIC_BRAND_*` values in `.env` drive the name, short
name, mark and support address everywhere in the UI.

## Stack

| Concern | Choice |
| --- | --- |
| App | Next.js 15 App Router, React 19, TypeScript strict |
| Styling | Tailwind v4 theme layer plus a hand-written design system in `src/app/globals.css` |
| Data | Drizzle ORM, PostgreSQL in production, embedded PGlite locally |
| Auth | Database sessions, scrypt password hashing, HTTP-only cookie |
| Payments | Stripe SDK, HMAC-verified webhook, local subscription mirror |
| Tests | Vitest (unit + integration), `scripts/verify.ts` for integrity |
| Media | Provider-agnostic video assets, signed storage paths, PDF capability can be revoked |

## Getting started

```bash
npm install
cp .env.example .env          # local PGlite and defaults are enough to boot
npm run db:migrate            # apply migrations to .data/pglite
npm run db:seed               # catalogue, plans, flags, sample non-Trinity content
npm run db:seed-reference     # Piano Grade 1 reference course (verified sources)
npm run dev
```

Production uses `DATABASE_URL` instead of PGlite; nothing else changes.

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js lifecycle |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest suites |
| `npm run db:generate` | Generate a migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Catalogue + plans + flags + sample practice content |
| `npm run db:seed-reference` | Reference course (idempotent) |
| `npm run db:verify` | 13 structural integrity checks |
| `npm run db:reset` | Drop local PGlite data and re-seed |

## Architecture

```
src/
  app/
    (public)/            marketing, catalogue, pricing, auth
    app/                 student area (dashboard, classroom, practice, library, mocks)
    admin/               staff area (sources, coverage, courses, certificates, agents)
    actions/             server actions, one file per domain
    api/                 route handlers (practice analysis, media, billing webhook, agent API)
  components/            UI components, server-first
  db/                    schema, client, migrations
  lib/                   pure domain logic (access, syllabus, certificates, music, auth, billing)
  server/                data access and integration modules ("server-only")
drizzle/                 SQL migrations
scripts/                 migrate, seed, verify, reference course
tests/                   Vitest suites
docs/                    design and status documentation
```

### Access model

Four independent dimensions, always evaluated on the server by
`evaluateCourseAccess` / `evaluateExerciseAccess`:

1. **Billing** - subscription status, plan active flag and current period end.
2. **Grade entitlement** - platform policy, not a Trinity rule. A grade unlocks from an
   approved prior-grade certificate or an explicit entry/placement grant.
3. **Publication** - unpublished content is staff-preview only.
4. **Operator flag** - the general (non-Trinity) practice experience can be closed without
   touching code; Trinity-aligned practice still follows the course gate.

Certificates are uploaded, stored with magic-byte validation and a 10 MB cap, and reviewed
by a human. AI may classify but never decide: approval is the only path that writes an
entitlement, and it requires a reviewer role plus a documented reason for rejection.

### Syllabus integrity

The platform never invents requirements. Publication requires:

- a course linked to a **verified** syllabus document, and
- every mandatory requirement covered by a **published** lesson with `full` coverage.

Requirement-level `review_status` is separate from document verification: a requirement can
be transcribed from a verified source and still be unreviewed by a music educator. Generated
outlines are always drafts.

See [docs/syllabus-intelligence.md](docs/syllabus-intelligence.md).

## Environment

Every variable is documented in `.env.example`. Required for a working deployment:
`DATABASE_URL` (or local PGlite) and `NEXT_PUBLIC_BRAND_*`. `SESSION_SECRET` is
reserved and currently unused: sessions are opaque random tokens stored hashed in the
database, so no cookie-signing secret is read at runtime.
Optional integrations degrade explicitly rather than silently: Stripe billing, AI provider,
video signing, PDF signing and agent webhooks all report "not configured" in the UI.

## Status

Verified end-to-end: authentication, catalogue, dashboard, grade locking, certificate
workflow, admin syllabus tooling, agent API scopes and signing, practice analysis (MIDI and
monophonic audio), 197 unit/integration tests across 16 suites, 13 integrity checks, and
responsive layouts at 1440 px and 375 px.

Not yet validated: payments against a live Stripe account, a live AI tutor provider (the
grounding and citation path is exercised, but this deployment has no credentials), video
production, and content for qualifications beyond the Piano Grade 1 reference course.

See [docs/testing.md](docs/testing.md) for results and known gaps, and
[docs/product-audit-2026-11-10.md](docs/product-audit-2026-11-10.md) for the current audit.

## Live MIDI keyboard (local milestone)

Open the practice studio and choose **Connect MIDI** in a Web MIDI-compatible browser, then select the connected input. The scrollable keyboard shows the MIDI notes currently held, follows newly played notes, and shows sustain-pedal state. Captured notes include observed duration and velocity; pedal transitions are sent to the existing analysis engine, which counts them but does not grade them. Notes still held are not submitted: release all keys before analysis. The on-screen keyboard and computer-keyboard focus area also capture notes. The original audio analysis remains separate.

Decoder unit tests and an on-screen browser-to-analysis journey were checked locally. Physical MIDI devices, pedal behavior, USB interfaces, and hotplug have not yet been validated. These local changes are not deployed to the hosted app.
