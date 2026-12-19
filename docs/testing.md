# Test report

Last run: 10 November 2026, on the local PGlite database after `db:migrate`,
`db:seed` and `db:seed-reference`. Counts re-measured by `npx vitest run` and
`npm run typecheck` during the product audit; see
[product-audit-2026-11-10.md](product-audit-2026-11-10.md).

## Automated suites

`npm test` - 16 files, **197 tests, all passing**.
`npm run typecheck` - `tsc --noEmit`, exit 0.

| File | Tests | What it protects |
| --- | --- | --- |
| `tests/auth.test.ts` | 16 | Password hashing, session tokens, role permissions |
| `tests/access.test.ts` | 20 | Subscription, grade entitlement, publication and free-practice flags |
| `tests/grade-unlock.test.ts` | 8 | Entry points vs certificate-gated progression |
| `tests/certificates.test.ts` | 12 | Upload validation, reviewer-only decisions, reason requirements |
| `tests/syllabus-coverage.test.ts` | 17 | Coverage only from published full mappings; publish gate; educator approval blocks publication |
| `tests/syllabus-intelligence.test.ts` | 25 | Dataset validation, revision diff, outline generator, repertoire programme rules |
| `tests/billing.test.ts` | 11 | Webhook signature, tolerance, event normalisation, status mapping |
| `tests/agent.test.ts` | 6 | Scope enforcement, webhook signing, payload integrity |
| `tests/storage.test.ts` | 5 | Magic-byte file identification and size limits |
| `tests/music.test.ts` | 16 | MIDI parsing, alignment, pitch detection, audio refusal paths |
| `tests/piano-analysis.test.ts` | 14 | Piano MIDI engine: matching, pedals, hand grouping, reliability |
| `tests/tutor-phase3.test.ts` | 14 | Tutor grounding, refusal, citation guard, question sanitising |
| `tests/ops-workflow.test.ts` | 11 | Ops task transitions, approval gate, agent cannot complete work |
| `tests/business-metrics.test.ts` | 8 | Aggregated metrics and subscription state mapping |
| `tests/catalogue-theory.test.ts` | 5 | Theory course (null instrument) resolves by slug, in the published list, and for the tutor, against the real migrations in an in-memory database |
| `tests/auth-throttle.test.ts` | 9 | Sign-in and registration throttling, hashed keys, no account enumeration |

`tests/helpers/midi.ts` is a fixture builder and `tests/stubs/server-only.ts` is the alias target for the
`server-only` marker package (which throws outside a React Server Component), so neither is counted.
`tests/catalogue-theory.test.ts` applies the shipped Drizzle migrations to a private in-memory PGlite
database, so the query under test runs against the real schema rather than a mock.

## Integrity checks

`npm run db:verify` - **12/13 checks passed, 1 documented warning, 0 failures**.

The warning is intentional and tracked: Performance Diplomas have no instruments transcribed
from the official diploma regulations yet. It is reported as `warn`, not hidden, and not
treated as a pass.

New in this phase: whole-dataset structural validation, published-course requirement checks,
and repertoire rights visibility.

## Live smoke tests

Production build served on `http://localhost:3100`:

| Request | Expected | Observed |
| --- | --- | --- |
| `GET /` | 200 | 200 |
| `GET /pricing`, `/qualifications`, `/help` | 200 | 200 |
| `GET /app`, `/app/practice` | 307 to `/signin?next=...` | 307 |
| `GET /admin/coverage` (signed out) | 307 | 307 |
| `GET /api/agent/quality-report` (no key) | 401 | 401 |
| `POST /api/agent/requirement-proposals` (bad key) | 401 | 401 |
| `GET /api/billing/webhook` unconfigured | 503 | 503 |

Authorised agent checks with a scoped key:

- `GET /api/agent/quality-report` returned totals, one warning and per-course readiness.
- `POST /api/agent/requirement-proposals` created a revision with a computed diff
  (`1 added, 14 removed, 1 changed`) and returned `affectedRequirementIds`; the underlying
  requirements were **not** modified.
- `POST /api/agent/syllabus-sources` with an existing title/version returned 409 rather than
  creating a duplicate source.

## Learning-path checks

Run against the production build with a real session cookie, not by reading source:

| Step | Route | Observed |
| --- | --- | --- |
| Register | `POST /register` (`$ACTION_ID_407c22...`) | 303 `Location: /app/onboarding`, `cadence_session` issued |
| Sign in | `POST /signin` (`$ACTION_ID_405845...`) | 303 `Location: /app` |
| Dashboard | `GET /app` | 200, greeting, plan badge, grade count |
| Course | `GET /app/courses/<slug>` | 200, modules and lesson links |
| Lesson | `GET /app/classroom/<lessonId>` | 200, objectives, notes, tutor panel, progress buttons |
| Tutor | `POST /api/tutor` | 200 `status: "unconfigured"` with no provider; `status: "ok"` with citations against a compatible provider |
| Practice | `POST /api/practice/analyze` | 200 with engine metrics, issues and an explanation |
| Progress | `POST /api/progress`, `markLessonAction` | 200 / 303, row persisted; `/app/progress` reports 1 completed lesson |

## Responsive layout

Measured in headless Chromium at 1440x900 and 375x812, signed in as an administrator,
`documentElement.scrollWidth - innerWidth` per page:

| Page | 1440 | 375 |
| --- | --- | --- |
| `/` | 0 | 0 |
| `/qualifications` | 0 | 0 |
| `/pricing` | 0 | 0 |
| `/help` | 0 | 0 |
| `/admin/coverage` | 0 | 0 (table scrolls internally: 793/285) |
| `/admin/syllabus` | 0 | 0 |
| `/admin/syllabus/<id>` | 0 | 0 |
| `/admin/repertoire` | 0 | 0 (table 757/285) |
| `/admin/courses` | 0 | 0 (table 620/335) |

Mobile navigation: the public header now exposes a `<details>` menu with a 40 px control and
44 px links; all primary links are reachable at 375 px. Admin navigation is a horizontally
scrollable strip with every link reachable. No fixed or sticky element blocked clicks, no
page had content trapped under chrome, and every page could be scrolled to its end.
Console: zero JavaScript errors across 18 page loads.

Defects found by the first audit and fixed: public header overflow (+90 px) from a desktop
nav with no mobile control; admin tables pushing the page sideways (+285 to +508 px);
clipped page heading on `/admin/courses`; truncated verification input placeholder.

## Known gaps

- **Payments** are not validated against a live Stripe account. The webhook verifies
  signatures and refuses unsigned requests, but no real checkout or subscription lifecycle
  has been exercised.
- **AI tutoring** has a working grounding, citation and persistence path, but no provider
  credentials are configured on this deployment, so every turn currently returns
  `unconfigured`. There is no speech-to-text, text-to-speech or mistake-detection engine.
- **Video production** has a data model and a provider seam; no lesson video exists.
- **Recording analysis** handles MIDI and monophonic audio; polyphonic audio is refused by
  design rather than guessed at.
- **Performance diploma instruments** are not transcribed; tracked as a `db:verify` warning.
- **Admin tap targets** for secondary links (footer and dense tables) are below 32 px on
  mobile. They are reachable but not ideal for touch.


## Practice comparisons

The Progress page compares note accuracy from qualifying saved attempts for the same exercise and stored input category, within the latest 20 attempts. The feature excludes confidence below 70%, absent or invalid metrics, and deleted exercises. MIDI and virtual-keyboard input share the same stored category. Automated tests cover grouping, ordering, filtering and declining scores. A local browser check used a separate disposable database and verified that a lower-confidence attempt was excluded and a qualifying saved attempt appeared.

## Live practice and entitlement milestone — 19 December 2026

`tests/live-pitch.test.ts` uses generated reference sine waves (C4, E4, A4), silence, low-amplitude signals and deterministic frame sequences; it is not a physical-microphone accuracy benchmark. `tests/guided.test.ts` covers wrong notes, repeated notes and chord progression. `tests/practice-transport.test.ts` verifies tempo scaling, count-in and invalid tempo. `tests/practice-access-integration.test.ts` applies real migrations to isolated in-memory PGlite and checks the server exercise list and both analysis APIs with general, paid and requirement-only exercises.

Manual browser checks used an isolated local test account/database: reference transport at 80 BPM with count-in and metronome started and stopped; step guidance rejected a wrong note and advanced on the correct note; the studio was inspected at a 390px viewport. Microphone permission, audio playback fidelity and physical MIDI/microphone devices were not exercised. No hardware-based accuracy, false-positive, onset, duration or latency results are claimed.
