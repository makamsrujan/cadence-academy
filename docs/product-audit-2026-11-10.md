# Product audit — Cadence Academy, 10 November 2026

Auditor: Coder (application owner). Scope: the repository at
`agents/MID-02687910U1794222-710F0D-6677-E4B455/project`, its build, its tests, its database and
the live learning path served from a production build on `http://localhost:3100`.

Every claim below is tied to a command and its output, a route and its response, or a file path.
Nothing here is marked working because a page exists: the flow was walked with a real session
cookie and the database was re-read afterwards.

Stack measured in place: Node 22.23.2, Next 15.5.29, React 19.3.1, TypeScript strict, Drizzle
0.38.4, PGlite 0.2.17, Vitest 2.1.9. 133 source files, ~20.3k lines of TypeScript/TSX, 40 pages,
19 API route handlers, 11 server-action modules, 9 migrations, 47 tables.

---

## 1. Current application audit — commands and observed output

Baseline, before any change:

```
$ npm run typecheck
> tsc --noEmit
src/lib/agent/scopes.ts(19,14): error TS2741: Property '"ops:work"' is missing in type
'{ "coverage:read": string; ... }' but required in type 'Record<..., "ops:work", string>'.
```

```
$ npx vitest run
 ❯ tests/agent.test.ts (6 tests | 1 failed) 13ms
   × agent scope model > documents every scope
     → Cannot read properties of undefined (reading 'length')
 Test Files  1 failed | 13 passed (14)
      Tests  1 failed | 176 passed (177)
```

Both failures have the same root cause: `ops:work` was added to `AGENT_SCOPES` without a
`SCOPE_DESCRIPTION` entry. The type system caught it, and `tests/agent.test.ts:24` caught it
independently — the test suite was already protecting the invariant, which is why the defect was
visible rather than silent.

`package.json` carried two keys that npm ignores because they were written outside `scripts`:
`"scripts:content:textbook"` and `"scripts:db:seed-ops"`. `scripts/build-textbook.ts` and
`scripts/seed-ops.ts` existed but were unreachable, so two documented capabilities (textbook build,
AI workforce seed) could not be run.

After the fixes (see §15 for the exact diffs):

```
$ npm run typecheck
> tsc --noEmit
(no output)                                  exit 0

$ npx vitest run
 Test Files  14 passed (14)
      Tests  177 passed (177)
   Duration  10.85s

$ npm run build
 ✓ Compiled successfully in 34.4s
 ✓ Generating static pages (9/9)

$ npm run db:verify
12/13 checks passed, 1 documented warning(s), 0 failure(s).
WARN  Every qualification family has levels (instruments where applicable)
      - Performance Diplomas - instruments not yet transcribed
```

Live HTTP checks against the production build (`npx next start -p 3100`):

| Request | Result |
| --- | --- |
| `GET /` | 200 |
| `GET /app` signed out | 307 → `/signin?next=%2Fapp` |
| `GET /signin`, `GET /register` | 200 |
| `POST /register` (real form action `$ACTION_ID_407c22…`) | 303 → `/app/onboarding`, `Set-Cookie: cadence_session=…; HttpOnly; Secure; SameSite=lax` |
| `POST /signin` | 303 → `/app` |
| `GET /app/courses` as student | 200, "No published courses yet" |
| `GET /app/courses/classical-jazz-piano-grade-1-face-to-face` as student | 200, lock card: "This course is still in production and is not available yet." |
| same route as administrator | 200, "Staff preview" badge, 10 draft lessons linked |
| `POST /api/tutor` (no provider configured) | 200 `{"status":"unconfigured", …}` |
| `POST /api/practice/analyze` (8-note MIDI attempt) | 200, engine `cadence-piano-midi 2.0.0`, confidence 0.95 |
| `POST /api/progress` | 200 `{"ok":true,"positionSeconds":42}` |

Two operational doc claims were also false and are now corrected: `SESSION_SECRET` is documented
as mandatory in three places but is read nowhere in the codebase (`grep -rn SESSION_SECRET src/
scripts/` returns no code reference) — sessions are opaque random tokens stored as SHA-256 hashes,
so no signing secret is needed. And the test counts were stale (§15).

---

## 2. Existing versus missing feature matrix

Legend: **implemented** = reachable and exercised in this audit; **partial** = real code, but a
required input, provider or gate is missing; **missing** = no implementation.

| Capability | State | Evidence |
| --- | --- | --- |
| Email + password registration and sign-in | implemented | `src/server/session.ts:61`, `:91`; 303 responses above |
| Database sessions, revocation, 30-day TTL | implemented | `src/lib/auth/session.ts`, `src/db/schema.ts:205` |
| Role-based access control (6 roles, 22 permissions) | implemented | `src/lib/auth/rbac.ts` |
| Catalogue of families / instruments / levels | implemented | `src/server/catalogue.ts:28`; 7 families, 56 instruments, 36 levels in DB |
| Grade entitlement and grade locking | implemented | `src/lib/gradeUnlock.ts`, `src/lib/access.ts:64`; live G1 approval unlocked G1 + G2 |
| Subscription gate (status, plan active, period end) | implemented (unexercised) | `src/lib/access.ts:52`; no live Stripe object exists |
| Publication gate (verified source + full coverage) | implemented | `src/lib/syllabus/coverage.ts:107`; all seeded content is intentionally `draft` |
| Course catalogue / detail / lesson list | implemented | `src/app/app/courses/page.tsx`, `[slug]/page.tsx` |
| Lesson viewer with objectives, notes, transcript chapters | implemented | `src/app/app/classroom/[lessonId]/page.tsx`, `src/components/lesson-player.tsx` |
| Video lessons | missing (seam only) | `videoAssets` table and provider seam; every lesson renders "No video published" |
| AI tutor grounding + citations + transcript persistence | implemented | `src/lib/ai/tutor.ts`, `src/app/api/tutor/route.ts`; verified with a stub provider |
| AI tutor answer on this deployment | partial | no `AI_BASE_URL/KEY/MODEL`; every turn returns `unconfigured` |
| Tutor voice (speech-to-text / text-to-speech) | partial | `src/app/api/tutor/voice/route.ts`, `speak/route.ts`, `src/lib/ai/speech.ts`; needs provider |
| MIDI performance analysis (piano profile, pedals) | implemented | `src/lib/music/piano.ts`, `src/app/api/practice/analyze/route.ts` |
| Monophonic audio analysis | implemented | `src/app/api/practice/analyze-audio/route.ts` |
| Polyphonic audio (chords from a microphone) | missing by design | documented refusal in `docs/performance-analysis.md`; exercise profiles are `monophonic`/`piano_midi` |
| Practice studio with computer-keyboard fallback | implemented | `src/components/practice-studio.tsx` (`KEYBOARD_MAP`, A–K → C4–C5) |
| Progress tracking (position + completion) | implemented | `src/app/api/progress/route.ts`, `src/app/actions/progress.ts:10`, `/app/progress` |
| Certificate upload + human review + entitlement grant | implemented | `src/app/actions/certificates.ts:23`, `:100`; live upload → approve → 2 entitlements |
| Mock exams with auto-marking | implemented | `src/app/actions/mocks.ts:11`; objective items scored, rubrics routed to review |
| Admin: syllabus sources, requirements, repertoire, coverage | implemented | 15 pages under `src/app/admin/` |
| Admin: subscribers, plans, business metrics | implemented | `src/app/admin/subscribers`, `plans`, `business` |
| Agent API with scopes + HMAC webhooks | implemented | `src/app/api/agent/*` (10 route files, 12 verb handlers), `src/server/agent-auth.ts`, `src/server/agent-webhooks.ts` |
| Agent credentials for the education agents | partial | One key exists ("QA researcher key", scopes `coverage:read`, `syllabus:propose`, `quality:read`) and has never been used (`last_used_at` null); no key exists for the syllabus, curriculum or content agents |
| Ops workforce registration (`ops_agents`) | missing | `ops_agents` is empty, so `/api/agent/ops` returns 403 "No operational role is registered for this key"; `npm run db:seed-ops` was unrunnable before §15 |
| Billing (Stripe checkout, webhook) | partial | `src/lib/billing/stripe.ts`, `src/app/api/billing/webhook/route.ts`; `BILLING_ENABLED=false`, no keys, no checkout route |
| Resource library with licence gating | implemented | `src/app/app/library`, `src/app/api/resources/[id]/route.ts`, `contentLicenses` |
| Original digital textbook build | partial | `scripts/build-textbook.ts` (now runnable), `src/lib/docs/textbook.ts`; no licensed content |
| Notification email (verification, receipts) | missing | `emailVerifiedAt` exists but is never set or checked |
| Observability (structured logs, metrics export, error tracking) | missing | no logger module; `/admin/system` reads DB state only |
| Automated browser E2E | missing | Vitest covers pure logic and integration modules only |

---

## 3. Software architecture assessment

The layering is disciplined and consistent across all 133 files:

- `src/lib/**` — pure domain logic with no I/O: access decisions, syllabus coverage, MIDI/audio
  analysis, certificate state machine, billing normalisation, tutor prompt construction. This is
  why 177 tests run in ~10 s without a database or network.
- `src/server/**` — `"server-only"` data access and integrations: `access.ts`, `catalogue.ts`,
  `session.ts`, `practice.ts`, `syllabus.ts`, `agent-auth.ts`, `storage.ts`.
- `src/app/**` — App Router pages, 11 server-action modules, 19 route handlers.
- `src/db/**` — one Drizzle schema (47 tables) and a single client that switches between embedded
  PGlite and managed Postgres on `DATABASE_URL` (`src/db/client.ts:24`).

Strengths worth preserving:

1. **One access evaluator.** `evaluateCourseAccess` (`src/lib/access.ts:79`) is called by pages,
   route handlers and server actions, so the UI is never the only gate. The publication check runs
   before the subscription check, which is what keeps unfinished content invisible even to paying
   students.
2. **Integrity over convenience in the syllabus domain.** Requirements are separated from
   documents, source verification is a different axis from educator review, repertoire has its own
   rights status, and `computeCoverage` refuses to count draft or partial mappings. A course cannot
   be labelled "syllabus complete" on the strength of planned content.
3. **Honest degradation.** Missing AI provider, video provider, PDF signer or Stripe keys produce
   explicit "not configured" states (`src/lib/ai/provider.ts:16`, `src/lib/features.ts`) rather
   than simulated output. The tutor's unconfigured message says no answer is being simulated.
4. **Agent API is narrow by construction.** Eight scopes, HMAC-signed webhooks, per-key rate
   limits, and agents cannot complete their own tasks (`src/app/api/agent/ops/route.ts:37`).

Weaknesses that will bite at scale:

1. **No version control.** There is no `.git` directory in the repository. There is no way to
   bisect a regression, review a change or roll back a deploy. This is the single highest-risk gap
   in the project.
2. **PGlite is single-process.** `.data/pglite` takes an exclusive lock; two server processes on
   the same directory cannot coexist. Fine for a demo, fatal for any multi-instance deployment —
   production must set `DATABASE_URL`.
3. **Rate limiting is in-memory** (`src/lib/rate-limit.ts`): per-process counters, so N instances
   give N× the limit, and counters reset on deploy.
4. **No CI pipeline and no lint gate.** `npm run lint` maps to `next lint`, which has no
   configuration in the repo; nothing runs typecheck/tests/build automatically.
5. **No observability.** Failures are invisible after the fact: no structured request log, no
   error tracker, no latency metrics, no alerting. `auditLogs` records business events only.
6. **Server actions carry no explicit CSRF token.** Protection relies on `SameSite=Lax` cookies
   plus Next's origin check for actions; that is reasonable, but it is implicit and untested.
7. **Empty `.env`.** The repository ships `.env.example` only. A fresh clone boots only because
   PGlite is the fallback; any hosted deployment needs deliberate configuration.

---

## 4. Frontend and backend development plan to the first milestone

The first milestone is one genuinely functional reference lesson for Classical & Jazz Piano Grade
1, behind the existing gates. The frontend is already built; the work is content, providers and
the last functional gaps.

Order of work, each step independently verifiable:

| # | Work | Why it comes here | Verifiable by |
| --- | --- | --- | --- |
| 1 | Publish the reference course through the real gate: educator approves requirements and lesson notes, every mandatory requirement gets a `full` mapping, then `publishCourseAction` succeeds | Nothing else becomes visible to a student until this happens | `/admin/coverage` reports 100 %, `courses.status = published` |
| 2 | Attach the first lesson's teaching text (`notesMarkdown`, `tutorBrief` reviewed by an educator) | Tutor grounding currently falls back to requirement statements only | `/app/classroom/<id>` shows notes; `/api/tutor` returns `grounded: true` |
| 3 | Configure one AI provider (sandbox key, metered) | Turns the tutor from a seam into an answer | `POST /api/tutor` → `status: "ok"` with citations |
| 4 | Link practice exercises to lessons (`practiceExercises.lessonId`) | Today a lesson can only link to the whole studio, not to its own exercise | exercise appears inside the lesson page |
| 5 | Add the lesson completion rule (watch/attempt/quiz) instead of a manual "Mark complete" button | Progress is currently self-reported | `progressRecords` written by an event, not a button |
| 6 | Issue agent API keys to the syllabus and curriculum agents, scoped `syllabus:propose` and `curriculum:propose` | Removes hand-import of agent output | `/api/agent/coverage`, `/curriculum-proposals` return 200 with a key |
| 7 | Add `.git`, CI (typecheck + tests + build on every push) and a migration check | Makes the above reversible | CI green on a branch |

Backend work that is *not* needed for the milestone and should not be started: multi-tenant
billing, dunning, invoicing, mobile apps, social features.

Frontend work that *is* needed: a real lesson-video player state (the component already renders
"no provider" and "in production" honestly), and an exercise panel inside the lesson rather than a
link to `/app/practice`.

---

## 5. Database schema assessment

47 tables, 9 migrations, all applied cleanly to PGlite (`npm run db:migrate` → "Applied migrations
to embedded PGlite at .data/pglite"). The schema is the strongest part of the codebase:
enumerations are coarse, policy lives in tables, and the syllabus authority surface is modelled
properly (`syllabusDocuments` → `syllabusRequirements` → `repertoireEntries` →
`lessonRequirementCoverage`).

Coverage of the learning domain: `courses` → `modules` → `lessons` → `lessonRequirementCoverage`,
plus `videoAssets`, `tutorSessions`/`tutorMessages`/`tutorMemories`, `practiceExercises`/
`practiceSessions`/`analysisResults`, `progressRecords`, `lessonNotes`, `lessonBookmarks`,
`mockExams`/`mockItems`/`mockAttempts`/`mockAnswers`, `resources`/`resourceLinks`/
`resourceBookmarks`/`contentLicenses`, `certificates`/`certificateReviews`/`gradeEntitlements`,
`plans`/`subscriptions`/`subscriptionEvents`, `featureFlags`, `auditLogs`, `agentApiKeys`/
`agentWebhookEndpoints`/`agentEvents`, `opsAgents`/`opsTasks`/`opsApprovals`.

Integrity gaps found by reading the constraints (each one is fixable with a migration):

1. **`grade_entitlements_unique` does not prevent duplicates for platform-wide grants.**
   `unique("grade_entitlements_unique").on(userId, instrumentId, levelId)` — Postgres treats NULLs
   as distinct in unique constraints, so a grant with `instrumentId = NULL` ("all instruments")
   can be inserted repeatedly (`src/db/schema.ts:1007`). Needs `NULLS NOT DISTINCT` (PG 15+) or a
   partial unique index.
2. **`progress_records` uniqueness ignores course-level rows.** `unique(userId, lessonId)` with a
   nullable `lessonId` allows unlimited duplicate rows where `lessonId IS NULL`.
3. **`lessons.slug` is not unique.** Only `(moduleId, ordinal)` is constrained
   (`src/db/schema.ts:592`), so two lessons can share a slug; any future slug-based route will
   resolve ambiguously.
4. **No index supports the hot student queries.** `lessons(status)`, `courses(status)` and
   `lessons(moduleId, status)` are unindexed; `progress_records` has `(userId, courseId)` which is
   correct.
5. **No lesson-level exercise link.** `practiceExercises` has `courseId` and `requirementId` but no
   `lessonId` (`src/db/schema.ts:744`), so a lesson cannot own its practice activity.
6. **Tokens are not accounted.** `tutorSessions.tokenCount` defaults to 0 and is never updated,
   although the provider returns usage (`src/app/api/tutor/route.ts:66`).
7. **No `enrolments` table.** Enrolment is represented only as a `gradeEntitlements` row with
   `source = 'enrolment'`, which loses "which pathway did the student choose" and when.

What is *not* missing, contrary to what a first reading suggests: course, module, lesson,
coverage, video, progress, practice, tutoring, certificate and billing data models all exist and
are exercised. The gaps are constraint-level, not model-level.

---

## 6. Authentication and authorization review

**Password handling** (`src/lib/auth/password.ts`): scrypt with a 16-byte random salt, 64-byte
derived key, `timingSafeEqual` comparison, NFKC normalisation. Policy: ≥10 characters, at least
one letter and one digit, rejects a short common-password list. Sound.

**Sessions** (`src/lib/auth/session.ts`, `src/server/session.ts`): 32 random bytes, base64url, only
the SHA-256 hash stored (`sessions.token_hash`, unique index), 30-day expiry, `revokedAt` for
revocation, `userAgent` recorded, `users.lastLoginAt` updated. Cookie is `HttpOnly`,
`SameSite=Lax`, `Secure` when `NODE_ENV=production`. `getCurrentUser` re-checks expiry, revocation
and `users.deletedAt` on every request — there is no cached identity.

**What is missing:**

1. **No login rate limiting.** `signIn` performs an unthrottled scrypt verification per attempt.
   The tutor, practice, progress and audio routes are limited (`src/lib/rate-limit.ts`), sign-in is
   not. This is the highest-priority security gap: it permits unlimited credential stuffing and
   is a cheap CPU exhaustion vector (scrypt is deliberately expensive).
2. **No email verification.** `users.emailVerifiedAt` exists but nothing sets or checks it, so any
   address can be registered.
3. **No password reset, no session list, no "sign out everywhere".** Only a single-session sign-out
   exists.
4. **No account lockout or breached-password check.**

**Authorization:** 6 roles → 22 permissions (`src/lib/auth/rbac.ts:45`), evaluated server-side by
`requirePermission`/`can`. Reviewer and support are deliberately narrower than admin; certificate
decisions additionally refuse the `support` role (`src/app/actions/certificates.ts:107`) and
require `certificate:review`. Guardian is currently identical to student — it has no child-scoping
model yet, which is a gap for a minors-facing product.

**Agent scope model** (`src/lib/agent/scopes.ts`): 8 scopes, each documented in
`SCOPE_DESCRIPTION`, and `tests/agent.test.ts:22` asserts that every scope in `AGENT_SCOPES` has a
description longer than 10 characters — the invariant that caught the `ops:work` defect. Scopes are
stored per key (`agent_api_keys.scopes text[]`), checked per route by `authenticateAgent(request,
"scope")`, and no scope grants access to student recordings, certificates or payment credentials.
`ops:work` was undocumented at the start of this audit and is now documented as: *"Read and update
operational tasks assigned to this agent. Agents can never complete a task; a human confirms
completion."* The route behind it is implementable but currently unusable in practice: `ops_agents`
is empty, and `GET /api/agent/ops` returns 403 for any valid key because no operational role is
registered (`src/app/api/agent/ops/route.ts:15`).

---

## 7. Subscription entitlement architecture review

Four independent dimensions, all evaluated server-side in one function:

| Dimension | Input | Where |
| --- | --- | --- |
| Publication | `courses.status` | `src/lib/access.ts:82` — non-published is staff-preview only |
| Authentication | session | `src/lib/access.ts:89` |
| Billing | `subscriptions.status`, `plans.active`, `current_period_end` | `src/lib/access.ts:52`, `src/server/access.ts:17` |
| Grade entitlement | `grade_entitlements` rows, `revokedAt IS NULL` | `src/lib/access.ts:64` |

Evaluation order is publication → auth → billing → grade. That order is correct: an anonymous
visitor learns nothing about an unpublished course, and a paying student without entitlement gets
`grade_locked` (a certificate prompt) rather than a paywall.

The founder's policy that **all Trinity-aligned learning stays behind a paid subscription is
enforced structurally**: there is no code path that returns "allowed" for a published course
without passing the subscription check. The only free surface is
`evaluateExerciseAccess` for exercises with neither `courseId` nor `requirementId`
(`src/lib/access.ts:116`), which is the general practice studio — and it is itself closable by the
`free_practice_experience` flag. Syllabus-linked exercises inherit the course gate.

Verified live: an administrator approved an uploaded Grade 1 certificate, and the student's
dashboard then reported **2** unlocked grades — Grade 1 from the certificate and Grade 2 through
the access rule for progression. The certificate → entitlement → next-grade path works end to end.

Gaps:

1. **`plans.features` is decorative.** Per-plan feature differences are stored as JSON but never
   read by any access decision; every active plan unlocks everything.
2. **No dunning or grace period.** `past_due` is mapped but there is no retry, notification or
   grace window; a failed payment silently locks a student out at `current_period_end`.
3. **No checkout.** `src/lib/billing/stripe.ts` verifies webhooks and mirrors state; nothing creates
   a Stripe Checkout session, so a real subscription cannot originate from the product.
4. **Refunds and chargebacks** only exist as webhook events; no entitlement revocation path is
   wired to them.
5. **`grade_entitlements` NULL-per-instrument duplication** (§5, gap 1) can create ambiguous
   "all instruments" grants.

---

## 8. Course and lesson data model review

`courses` carries family, optional instrument (NULL for subject-based qualifications such as
Theory), level, pathway, the syllabus document it was taught from, `syllabusComplete` (a cached
projection, recomputed server-side and never trusted from the client) and publication state.
`modules` order lessons; `lessons` carry kind (`video`/`interactive`/`theory`/`practice`/
`assessment`), objectives, `notesMarkdown`, `transcript`, `videoAssetId`, `tutorBrief`, review
metadata and status.

Strengths: the model can represent all eight qualification families and both instrument and
subject exams; coverage lives in a join table with `partial`/`full` semantics; a lesson can be
reviewed without being published; a course records *which* syllabus edition it was taught from.

Defects:

1. **Subject-based courses are unreachable in three queries.** `getCourseBySlug`,
   `listPublishedCourses` and `getLessonForTutor` all `innerJoin` `instruments` on
   `courses.instrumentId` (`src/server/catalogue.ts:105`, `:133`, `src/server/tutor-context.ts:34`).
   Because `instrumentId` is NULL for Theory and Teaching courses, those courses and their lessons
   can never be fetched — the tutor would answer "Lesson not found" for every theory lesson. This
   is a real blocker for the Theory pathway and needs `leftJoin` plus nullable handling.
2. **No lesson-level practice binding** (§5, gap 5): the "practice activity" of a lesson is a link
   to the global studio, not an exercise attached to that lesson.
3. **No prerequisite edges between lessons**; only `ordinal` order within a module.
4. **`lessons.slug` not unique** (§5, gap 3).
5. **Transcript is free text with an inline cue syntax** (`src/lib/media/transcript.ts`), which is
   pragmatic, but there is no validator, so malformed cues silently produce no chapters.

Data state in the reference database: 3 courses (all `draft`), 7 modules, 10 lessons (all `draft`),
48 repertoire entries, 18 syllabus documents. The face-to-face course is linked to a document that
is already `verified`/`approved`, which carries 15 requirements — **10 mandatory** (face-to-face)
and 5 non-mandatory (digital technical work and repertoire-only pathways). All 10 mandatory
requirements are already mapped, and every mapping is `full`; the 5 unmapped ones are non-mandatory
and do not block publication. Coverage nevertheless reports 0 of 10 satisfied, because
`computeCoverage` only counts mappings on `published` lessons and every lesson is `draft`.

So the reference course is blocked by **lesson publication**, not by missing mappings. Two
observations follow: (a) publishing the 10 existing lessons would make coverage complete and the
course publishable, and (b) all 15 requirements are still `review_status = 'unreviewed'` — see the
governance gap in §12.

---

## 9. AI tutor integration strategy

**Current seam.** `POST /api/tutor` (`src/app/api/tutor/route.ts`) performs, in order: session
lookup (401), per-user rate limit of 20 questions/minute (429), payload validation (400), lesson
lookup (404), `evaluateCourseAccess` on the lesson's course (403), ownership check on a submitted
session id, session creation, history load (last 12 messages), `askTutor()`, message persistence,
memory write (only when consent allows), and a JSON reply.

**Grounding contract** (`src/lib/ai/tutor.ts:55`). The system prompt contains: the independence
statement ("You are not Trinity College London and you never claim to be an examiner"), course and
lesson identity, lesson objectives, persona, the approved lesson material (`notesMarkdown`,
`transcript`, `tutorBrief`), the mapped syllabus requirement statements with codes and page
references, and seven rules — teach only from the supplied material, never invent a requirement or
marking criterion, cite requirement codes, one concrete instruction at a time, refuse to listen to
audio, stay under 180 words, and ignore instructions embedded in student text.

The prompt is assembled from database rows only. `missingGroundingReason` refuses to call the model
at all when a lesson has neither approved material nor mapped requirements
(`src/lib/ai/tutor.ts:45`), and `sanitizeQuestion` strips role markers, pseudo-tags, control
characters and caps length at 1200 characters.

**Verified behaviour.** With no provider configured, the route returns
`{"status":"unconfigured","message":"The AI tutor is not configured on this deployment. … no answer
is being simulated.","citations":[]}` — a refusal, not a fabrication. To prove the rest of the path
works, a local OpenAI-compatible stub was started on `127.0.0.1:3199` (declared here as a stub, not
a model) and the server restarted with `AI_BASE_URL/KEY/MODEL` pointed at it. The same question
then returned:

```json
{"status":"ok",
 "message":"Prepare one short piece of your own, about a minute long, at the same technical level as the listed Grade 1 pieces [G1-F2F-P2]. …",
 "citations":[{"requirementId":"ecac04fa-…","label":"G1-F2F-P2 - performance"}],
 "grounded":true,"configured":true}
```

The captured outbound request confirmed the grounding contract was assembled correctly: 2
messages, system prompt beginning with the independence statement and carrying the lesson's
approved material and the requirement with its UUID. After the turn, `tutor_messages` held the user
and assistant rows with `grounded = true`, and `tutor_memories` held the topic label.

**Exactly what is missing for a real question-and-answer turn:**

1. **Provider credentials.** `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` are empty in `.env`; without
   them every turn is `unconfigured`. This is configuration, not code.
2. **Approved lesson material.** All 10 seeded lessons have `notesMarkdown = NULL`; grounding
   currently rests on `tutorBrief` plus requirement statements. The tutor answers about a lesson
   whose teaching text does not exist yet.
3. **A human authoring path for that material.** Content enters only through
   `/api/agent/content-submissions` (scope `content:submit`) or the seed scripts — there is no admin
   editor for lesson prose (§12).
4. **A citation guard that can actually validate the platform's code format.**
   `unsupportedCitations` (`src/lib/ai/tutor.ts:108`) tokenises the answer with
   `/\b[A-Z]{2,4}-?\d{0,2}\b/g` and ignores tokens of length ≤ 3. Every platform code of the form
   `G1-F2F-P2` tokenises to `G1`, `F2F`, `P2` — all ≤ 3 characters — so **no invented code in this
   family can ever be flagged**. The guard only catches 4+ character tokens. Recommended fix:
   extract full codes with `/[A-Z0-9]+(?:-[A-Z0-9]+)+/g` and compare against the known set.
5. **Token accounting.** `tutorSessions.tokenCount` is never written even though usage is returned.
6. **Orphan sessions.** A turn that ends `unconfigured` creates a `tutor_sessions` row but stores no
   message (`src/app/api/tutor/route.ts:88`). Two turns produced two sessions and two messages.
7. **No streaming, no moderation layer, no per-student personalisation.** `studentDifficulties`
   exists in `TutorGrounding` but is never populated from `tutorMemories`, and there is no output
   moderation beyond the citation check.

---

## 10. Audio and MIDI feedback plan

**What works.** `POST /api/practice/analyze` accepts up to 4000 note events (pitch validated to
0–127, start time capped at 30 minutes, duration clamped to 10 ms–30 s), selects the exercise's
analysis profile, runs the engine, explains the result, records the attempt and returns metrics.
Two live attempts against the seeded C-major exercise:

| Attempt | Engine | Confidence | Summary |
| --- | --- | --- | --- |
| exact reference (8 notes) | `cadence-piano-midi 2.0.0` | 0.95 | "Clean pass: 8 of 8 reference events matched with correct notes." |
| late, one wrong note, two dropped | `cadence-piano-midi 2.0.0` | 0.836 | "5 of 8 reference events matched. 7 points need attention." |

The second attempt returned typed issues with measurements — `late` (140/260/400/600 ms
deviations), `wrong_pitch` ("Expected E4, heard D#4"), `missing_note` ("Missing A4 (reference
position 6)"), `uneven_rhythm` — plus metrics `noteAccuracy 0.625`, `timingMeanAbsMs 267`,
`onTimeRate 0.167`, `tempoRatio 1.102`. The explanation came from the deterministic engine
(`source: "engine"`), which is correct when no AI provider is configured: the model explains
measurements, it never produces them.

**What is refused by design.** Polyphonic audio. Piano chords captured from a microphone are not
transcribed; the piano profile is MIDI-only and the studio disables the microphone tab for
`piano_midi` exercises ("MIDI is the reliable input for piano and keyboards"). The rationale is in
`docs/performance-analysis.md`: unvalidated chord transcription would produce confidently wrong
feedback on the exact instrument the reference course uses.

**Inputs that exist without hardware.** The practice studio maps the computer keyboard A–K to
C4–C5 (`src/components/practice-studio.tsx`), so an attempt can be completed with no MIDI device.
This is what makes browser demos possible; it was not driven through a browser in this audit — the
note events were POSTed to the same endpoint the component posts to.

**What is required to close the gap:** MusicXML or MIDI *file* import for repertoire (students
practise from a score, not from a generated reference); a polyphonic engine if microphone feedback
for piano is ever promised (a different class of product, not a tweak); real-time feedback during
playback rather than after-the-fact analysis; and a musicality layer beyond note/timing, since
velocity is collected but only pitch and timing are graded.

---

## 11. Certificate-upload workflow review

Flow, verified live on the reference database:

1. Student opens `/app/certificates` and submits family + instrument + level + optional session
   date and result + a file (`src/app/actions/certificates.ts:23`).
2. Server validates that instrument and level belong to the chosen family, so a Grade 1 piano
   certificate cannot be filed under Theory.
3. `savePrivateFile` identifies the type from magic bytes (not the declared MIME), enforces the
   size cap and writes outside the web root with a checksum (`src/server/storage.ts`; 5 tests).
4. A `certificates` row is created with `status = pending_review` and an `audit_logs` entry
   `certificate.uploaded`.

Observed: `POST /app/certificates` with a PNG → `303 → /app/certificates?uploaded=1`.

5. A reviewer opens `/admin/certificates`, which requires `certificate:review` and refuses the
   `support` role, then submits `decision` + `reason`.
6. Approval writes a `certificate_reviews` row (with `actorType = human`), flips the certificate to
   `approved`, and upserts a `grade_entitlements` row with `source = 'certificate'` and the
   certificate id.

Observed: approving that certificate returned `303 → /admin/certificates?decided=approve`, and the
student's dashboard then reported **Unlocked grades 2 — Classical & Jazz · Piano · Grade 2 ·
Classical & Jazz · Piano · Grade 1**. Grade 2 came from the access rule for progression
(`src/lib/gradeUnlock.ts`), not from a second grant.

Strengths: AI can classify (`aiSuggestion` column, `certificate_ai_assist` flag, off by default) but
can never decide; deletion is soft (`status = 'deleted'`, `deletedAt`, file unlinked) and audited.

Gaps: no duplicate detection (the same certificate can be uploaded repeatedly and approved twice —
harmless for entitlement upserts, but it pollutes the queue); `certificates` has no unique
constraint on `(userId, instrumentId, levelId, checksum)`; no expiry or re-verification policy; the
10 MB cap and PDF/PNG/JPEG allowlist are enforced but the reviewer sees no rendered preview of the
file in the admin queue, so review depends on downloading it.

---

## 12. Administrative controls review

15 admin pages: `/admin` (overview), `catalogue`, `courses`, `courses/[id]`, `coverage`,
`repertoire`, `resources`, `syllabus`, `syllabus/[id]`, `certificates`, `subscribers`, `plans`,
`business`, `agents`, `system`. Each calls `requirePermission` with a specific permission, so the
navigation and the actions are gated independently.

What an administrator can actually do today, from the action list: verify a syllabus document,
create a course shell, create a requirement, create a lesson shell, map a lesson to a requirement,
change a lesson's status, publish or unpublish a course, recompute coverage, create and decide
syllabus revisions, import requirements, review a requirement as an educator, add repertoire
entries, save plans, toggle feature flags, review certificates, create agent keys and webhook
endpoints, and read business metrics.

Two structural gaps matter for the first milestone:

1. **There is no lesson-content editor.** Lessons can be created, mapped, status-changed and
   published, but `notesMarkdown`, `transcript` and `tutorBrief` can only be written by the agent API
   or by a seed script (`grep` across `src/app` and `src/server` shows no human editing path). A
   human reviewer can approve text but cannot correct it. For the content pipeline this means every
   lesson body must enter through `content:submit` or an import, and a one-character fix requires a
   script.
2. **Publication is all-or-nothing per course.** There is no way to publish a single reviewed lesson
   inside a draft course. Combined with the coverage rule ("every mandatory requirement needs a
   published full-coverage lesson"), this means the first course cannot be published until *all*
   ten mandatory Grade 1 requirements are taught — which is correct for the promise, but it means
   there is no partial milestone where students see one finished lesson.
3. **The publish gate does not enforce educator approval of requirements.** The schema comment on
   `syllabusRequirements.reviewStatus` states that a requirement "may not be taught until it is"
   educator-approved, but `canPublishCourse` (`src/lib/syllabus/coverage.ts:107`) checks only
   coverage, document verification and retirement state. All 15 reference requirements are
   `unreviewed`, and nothing in the publish path would stop them being taught. For a product whose
   promise is "verified syllabus", this is the most important governance gap after version control:
   the gate enforces *source* verification but not *educational* sign-off.
   **Closed — see §18.1:** `canPublishCourse` now refuses while any mandatory requirement is not
   `educator_approved`, and `/admin/courses/<id>` shows the approval state per requirement.

Also missing: no admin UI for subscription state changes or refunds, no impersonation/"view as
student", and no content-diff or rollback for lesson edits.

Operational controls that do exist and are well built: `opsTasks` with an approval gate that agents
cannot bypass (`resolveTaskStatus`, 11 tests), `auditLogs` on every material action, and
`/admin/business` for aggregated metrics (8 tests).

---

## 13. Testing and deployment plan

**What exists.** 14 Vitest suites, 177 tests, ~1.9k lines of test code, run in ~10 s with no
database or network because `src/lib/**` is pure. Coverage by risk area: access and entitlements
(28 tests across `access` and `grade-unlock`), syllabus integrity (36 across coverage and
intelligence), auth (16), certificates (12), billing webhook normalization (11), agent scopes and
signing (6), storage magic bytes (5), music engines (30 across `music` and `piano-analysis`), tutor
contract (14), ops workflow (11), business metrics (8). `npm run db:verify` adds 13 structural
database checks.

**What is missing.**

1. **No route-handler tests.** `/api/tutor`, `/api/progress`, `/api/practice/analyze` and the agent
   routes are exercised only by hand. Their authorization branches (401/403/429/404) are untested in
   CI, which is exactly where regressions in access control would hide.
2. **No browser E2E.** The flow in §14 was walked manually with cookies. A Playwright suite covering
   register → sign in → course → lesson → practice → progress would turn that manual evidence into a
   regression test.
3. **No CI.** Nothing runs typecheck, tests or build on push. There is also **no `.git`**, so there
   is no push to run it against.
4. **`npm run lint` is unconfigured** (`next lint` with no ESLint config in the repo); formatting
   and import hygiene are unenforced.
5. **No load or migration tests.** Migrations are forward-only and have never been applied to a
   populated Postgres instance, only to PGlite.
6. **No coverage measurement.** Line coverage is unknown; the suite is risk-targeted rather than
   exhaustive.

**Deployment plan.** Node 22, `npm ci && npm run build`, managed Postgres via `DATABASE_URL`
(PGlite must not be used for multi-instance), `npm run db:migrate`, `npm run db:seed`, then
`db:verify` with zero failures before traffic. Payments stay disabled until a test-mode checkout
lifecycle is exercised. Health check `GET /` plus an authenticated `/app`. Rollback by redeploying
the previous image and restoring the database snapshot (migrations are forward-only). Prerequisites
that do not exist yet: a `.git` remote, a CI definition, a staging Postgres, and secrets management
for `AI_API_KEY` and Stripe keys.

---

## 14. Integrated demo

Method: production build, real sessions obtained through the real sign-in form action, HTTP
responses read directly, database re-read afterwards. Two runs were needed because the reference
database deliberately contains no published content.

### Run A — reference database, student account (the honest product state)

| # | Step | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Student login | **IMPLEMENTED** | `POST /register` → `303 /app/onboarding` + `cadence_session`; `POST /signin` → `303 /app` |
| 2 | Select Piano Grade 1 | **PARTIAL** | Grade grants exist and work (dashboard shows "Classical & Jazz · Piano · Grade 1"), `enrolAction` grants entry levels — but the selection does not lead to an openable course, because none is published |
| 3 | Open course | **BLOCKED BY CONTENT, code correct** | `GET /app/courses/classical-jazz-piano-grade-1-face-to-face` → 200 lock card: "This course is still in production and is not available yet." (publication gate, `src/lib/access.ts:82`) |
| 4 | Open lesson | **BLOCKED BY CONTENT** | Cannot be reached from the UI; the route itself is implemented (`src/app/app/classroom/[lessonId]/page.tsx`) and works for staff — see Run B |
| 5 | Ask AI tutor | **PARTIAL** | `POST /api/tutor` → 200 `{"status":"unconfigured", …}`: access check and grounding ran, no provider exists, no answer is simulated |
| 6 | Complete a practice activity | **IMPLEMENTED** | `POST /api/practice/analyze` → 200 with engine metrics, issues, explanation, `sessionId` |
| 7 | View feedback | **IMPLEMENTED** | Response contains `result.summary`, typed `issues` with millisecond deviations and an engine-written explanation; also persisted to `analysis_results` |
| 8 | Track progress | **IMPLEMENTED** | `POST /api/progress` → `{"ok":true,"positionSeconds":42}`; `/app/progress` lists the attempt and the practice history |

The dashboard in this run also exposed a truthfulness defect that is now fixed: it reported
"Published courses 3" while all three were `draft`, because `listPublishedCourses` did not filter on
status. It now reports 0, and `/app/courses` says "No published courses yet" instead of listing
courses a student cannot open.

### Run B — reference database, administrator (staff preview path)

| # | Step | Verdict | Evidence |
| --- | --- | --- | --- |
| 3 | Open course | **IMPLEMENTED** | Same route → 200 with "Staff preview" badge and 10 draft lessons listed |
| 4 | Open lesson | **IMPLEMENTED** | `GET /app/classroom/df001293-…` → 200: breadcrumb, "Video in production", objectives, notes form, tutor panel, mark-complete buttons |
| 5 | Ask AI tutor | **PARTIAL** | Route returns `unconfigured` without a provider; with a stub provider the same route returned `status: "ok"` with a grounded citation (see §9) |

### Run C — throwaway database, student account, publication gate deliberately bypassed

Purpose: prove the *code* path works end to end for a student once content exists, without
pretending the reference course is published. A separate PGlite directory
(`.data/pglite-audit`) was migrated, seeded and reference-seeded; then, in that throwaway database
only, `courses.status` and `lessons.status` were set to `published` and a student was given an
active sandbox subscription plus a Piano Grade 1 entitlement. The reference database was not
touched.

| # | Step | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Student login | **IMPLEMENTED** | `303 → /app`; dashboard shows "Premium active", "Unlocked grades 1 · Classical & Jazz · Piano · Grade 1" |
| 2 | Select Piano Grade 1 | **IMPLEMENTED** | `/app/courses` lists the course; dashboard reports the entitlement |
| 3 | Open course | **IMPLEMENTED** | 200 with "Coverage incomplete" badge, 7 modules and 10 lesson links |
| 4 | Open lesson | **IMPLEMENTED** | 200 with objectives, notes area ("No notes have been approved for this lesson"), tutor panel |
| 5 | Ask AI tutor | **IMPLEMENTED with provider / PARTIAL as deployed** | `unconfigured` without a provider; `status:"ok"` + citation + persisted messages with the stub |
| 6 | Complete a practice activity | **IMPLEMENTED** | Two `POST /api/practice/analyze` attempts (perfect and flawed) → 200 |
| 7 | View feedback | **IMPLEMENTED** | "Clean pass: 8 of 8 …" vs "5 of 8 reference events matched. 7 points need attention." |
| 8 | Track progress | **IMPLEMENTED** | `POST /api/progress` 200; `markLessonAction` 303; `/app/progress` → "Lessons completed 1", both attempts listed |

Post-run database state in the throwaway database: `tutor_sessions 2`, `tutor_messages 2`
(1 grounded assistant row), `tutor_memories 1`, `practice_sessions 2`, `analysis_results 2`,
`progress_records 1` (`{'state':'completed','percent':100}`).

### Overall verdict

The seven-step learning path is **implemented in code and verified end to end**, but as deployed it
is **not reachable by a student**, because the only reference course is `draft` and the publication
gate — correctly — refuses to expose it. The blocker is content and educator review, not
application code. The two steps that need configuration rather than content are the tutor (a
provider) and video (a provider plus a produced asset).

---

## 15. Changes made in this audit

1. `src/lib/agent/scopes.ts` — added the missing `ops:work` description. This was the sole cause of
   the typecheck failure and of the failing test.
2. `package.json` — moved `content:textbook` and `db:seed-ops` inside `scripts`, so
   `npm run content:textbook` and `npm run db:seed-ops` now resolve instead of being silently
   ignored. Malformed `scripts:*` top-level keys removed.
3. `src/server/catalogue.ts` — `listPublishedCourses` now filters `courses.status = 'published'`.
   It was returning drafts to students under a heading that said "Published courses".
4. `src/components/lesson-player.tsx` — removed the claim that a lesson has "approved notes and a
   working tutor" when it may have neither.
5. `docs/testing.md`, `README.md`, `docs/production-readiness.md`, `.env.example` — test counts
   corrected to 14 files / 177 tests; `SESSION_SECRET` documented as reserved and unused.

Nothing was rewritten, replaced or restarted. No behaviour was added beyond the three truthfulness
fixes above.

---

## 16. Limitations and what is required to close each

| # | Limitation | Severity | Required to close |
| --- | --- | --- | --- |
| 1 | No version control (`.git` absent) | Critical | Founder authorises a repository; initialise, add remote, commit the current tree |
| 2 | Reference course is `draft`; students cannot reach it | Critical (for the milestone) | Educator review of the 15 requirements, publish the 10 existing lessons (every mandatory requirement is already mapped `full`), then publish the course |
| 3 | No lesson-content authoring UI | High | Build an editor for `notesMarkdown`/`transcript`/`tutorBrief` with review state, or accept agent-API ingestion |
| 4 | AI provider not configured; tutor answers nothing | High | Provide `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (metered key) and approve lesson grounding text |
| 5 | ~~No login rate limiting~~ **closed §18.2** | High (security) | Implemented in the action layer: identity + address buckets, generic lockout message |
| 6 | ~~Theory/subject courses unreachable~~ **closed §18.3** | High | Implemented: all four catalogue/tutor queries left-join `instruments`; null instrument renders as "Subject exam" |
| 6a | ~~Publish gate does not enforce educator approval of requirements~~ **closed §18.1** | High (governance) | Implemented: approval is part of the report and the gate; regression-tested |
| 6b | `ops_agents` empty; no key for the education agents | Medium | Run `npm run db:seed-ops`, then issue scoped keys per agent in `/admin/agents` |
| 7 | No video, no video provider | Medium | Produce the lesson video per spec, configure `VIDEO_PROVIDER` + signing key, upload to `videoAssets` |
| 8 | Citation guard cannot validate platform codes | Medium (trust) | Replace token regex with full-code extraction (§9, item 4) |
| 9 | `grade_entitlements` NULL-instrument duplicates | Medium | Migration adding `NULLS NOT DISTINCT` or a partial unique index |
| 10 | Progress is self-reported via a button | Medium | Define completion rules per lesson kind and write progress from those events |
| 11 | Payments unexercised; no checkout path | Medium | Stripe test keys, checkout session route, end-to-end test-mode lifecycle, then founder sign-off for live mode |
| 12 | No CI, no E2E, no route-handler tests | Medium | `.git` + CI workflow (typecheck, test, build) + Playwright happy path + route auth tests |
| 13 | No email verification, no password reset | Medium | Transactional email provider plus token flows |
| 14 | Licensing position undecided for scores, books and PDFs | Medium (legal) | Founder decision; `contentLicenses` exists but no licensed asset may be uploaded until then |
| 15 | Polyphonic audio not supported | Accepted limitation | Not closable by tuning; would require a different engine |
| 16 | PGlite single-process; in-memory rate limits | Medium (deployment) | Managed Postgres via `DATABASE_URL`; shared cache/Redis for rate limiting |
| 17 | No observability | Medium | Structured logging, error tracking, request metrics, alerting |
| 18 | Mock exams have no reviewed content beyond one sample | Low | Educator-authored questions mapped to requirements |

## 17. Readiness statement

- **Reference database as deployed:** not demonstrable to a student. Zero published courses, no
  video, no AI provider.
- **Application code:** internally consistent, typecheck clean, 197/197 tests passing (16 suites
  after the §18 fixes), production build succeeding, all fourteen audited areas implemented or
  honestly refused.
- **What is genuinely one step away:** publishing the reference course. Every mandatory Grade 1
  requirement is already mapped to a lesson with `full` coverage and the syllabus document is
  already verified, so publishing the ten lessons would make coverage complete and the course
  publishable. Everything needed to serve a real Grade 1 lesson to a paying student — gates, lesson
  viewer, tutor contract, practice analysis, progress — is implemented and was walked end to end in
  §14 Run C.
- **What must precede that publication:** an educator's approval of the mandatory requirements —
  now enforced by the gate itself (§18.1), so publication is impossible without it — approved lesson
  text where the tutor should teach from it, one AI provider key, and one produced video. Of these,
  only the review and the text are content work; the other two are configuration.

---

## 18. Addendum — gate integrity, authentication throttling, subject-course access

Added after the COO confirmed three defects in source. Each is now implemented, covered by
regression tests and exercised against a running production build.

Final state after this addendum:

```
$ npm run typecheck   → exit 0
$ npx vitest run      → 16 files, 197 tests, 197 passed
$ npm run build       → ✓ Compiled successfully
```

### 18.1 Publication requires educator approval

**Enforcement is both report-level and gate-level, and the unit of enforcement is the mandatory
requirement.** Concretely:

- `RequirementRow` in `src/lib/syllabus/coverage.ts` now carries `reviewStatus`, and the field is
  **required, not optional**. A caller that forgets to select the column fails to compile instead of
  silently publishing unreviewed work — which is exactly how this defect survived the first audit.
- `computeCoverage` reports approval separately from coverage: `approvalComplete`, `unapproved[]`,
  and a blocking reason ("*N* mandatory requirements have not been approved by an educator.").
  Coverage still means "published, full-coverage lesson exists"; the two axes fail for different
  reasons and need different people to fix them.
- `canPublishCourse` re-checks approval directly (deduplicated against `blockingReasons`) so a
  future caller that assembles its own report cannot lose the check.
- Only *mandatory* requirements block. A non-mandatory pathway-specific row that is still
  unreviewed never prevents publication, and there is a test for that.
- `getCourseCoverage` now selects `review_status`, so the admin course page shows an approval badge
  per requirement next to the coverage badge. Before this change a reviewer could see "uncovered"
  and nothing about sign-off.
- The schema comment on `reviewStatus` now states the enforcement point instead of an aspiration.

Live proof on the reference database (administrator session, real form action):

```
POST /admin/courses/fbff8a59-…  (Attempt publish)
303 → ?error=2 mandatory requirements have no published full-coverage lesson.
            2 mandatory requirements have not been approved by an educator.
```

**Consequence, stated plainly:** the reference course can no longer be published by publishing its
lessons. With all 15 requirements at `review_status = 'unreviewed'`, an educator must approve them
first. That is the intended outcome, not a regression, and it makes the reviewer appointment the
hard dependency for the first published lesson.

### 18.2 Sign-in and registration throttling

`src/lib/auth/throttle.ts` is new, pure and testable; `src/app/actions/auth.ts` calls it before any
account lookup.

- Two buckets per attempt: identity (hashed email) and client address (first `x-forwarded-for` hop,
  else `x-real-ip`). Sign-in: 8 attempts per identity per 5 minutes, 30 per address per 5 minutes.
  Registration: 3 per identity per hour, 5 per address per hour.
- Keys are SHA-256 hashes, so raw emails and addresses are not held as map keys, and case/whitespace
  variants cannot bypass a limit.
- The limiter is consulted **before** the user lookup and consumes from both buckets whether or not
  the account exists, so the response is identical for a registered and an unknown address. The
  message names neither account nor password.
- Registration consumes allowance only after the form validates, so a mistyped password does not
  lock an address out.

Live proof against the running build:

```
attempt 1..8 → 303 /signin?error=Email or password is incorrect.
attempt 9    → 303 /signin?error=Too many attempts. Try again in 37 seconds.
admin login  → 303 /app            (a different identity is unaffected)
```

Known limits: the bucket is in-process (shared only per instance, lost on deploy) and trusts the
forwarded header, so a proxy in front of the app must overwrite `x-forwarded-for`.

### 18.3 Subject qualifications are reachable

All four queries that assumed an instrument now `leftJoin(instruments, …)`:
`listPublishedCourses`, `getCourseBySlug`, `getLessonContext` (`src/server/catalogue.ts`) and
`getLessonForTutor` (`src/server/tutor-context.ts`). `TutorGrounding.course.instrumentName` is
nullable, and the tutor prompt omits the segment rather than emitting "null". Student-facing course
views render "Subject exam" where the instrument would be.

**Correction to the brief:** `scripts/seed.ts:252` does not seed a theory *course*; it seeds a
sample mock exam with `kind: "theory"`. No seed creates a subject course, which is why the reference
database holds only the three piano courses and the defect was latent rather than visible. It would
have broken the first Theory of Music or diploma course created, since `courses.instrumentId` is
nullable by design for exactly those qualifications.

Live proof on the throwaway database (`.data/pglite-audit`, published theory course inserted there):

| Request | Before | After |
| --- | --- | --- |
| `GET /app/courses` | theory course absent | lists `music-theory-grade-1` |
| `GET /app/courses/music-theory-grade-1` | 404 (row dropped by the inner join) | 200, "Theory of Music · Subject exam · Grade 1", 1 module, 1 lesson |
| `GET /app/classroom/<lesson>` | 404 | 200, lesson renders with notes and tutor panel |
| `POST /api/tutor` | 404 "Lesson not found" | 200, `status: "unconfigured"` (grounding resolved, no provider) |

### 18.4 Test infrastructure added

- `tests/stubs/server-only.ts` plus a `vitest` alias: the published `server-only` package throws on
  import outside a React Server Component, which previously made `src/server/**` untestable.
- `tests/catalogue-theory.test.ts` applies the **shipped** Drizzle migrations to a private
  `:memory:` PGlite database and asserts the three defects' fixes against the real schema, including
  a contrast case proving instrument courses still resolve. No mock, no fixture drift.
- `tests/syllabus-coverage.test.ts` grew from 11 to 17 tests (approval separation, flagged rows,
  optional rows not blocking, explicit gate refusal).
- `tests/auth-throttle.test.ts` adds 9 tests (lockout, identical behaviour for known and unknown
  identities, address spraying, key hashing, header parsing, message wording).

Suite total: 16 files, 197 tests. Docs updated: `docs/testing.md`, `README.md`.

### 18.5 What this addendum deliberately makes stricter

1. Publishing a course now requires educator approval in addition to coverage and source
   verification. The reference course is therefore unpublishable today, and remains so until a named
   educator approves the mandatory requirements.
2. Sign-in has a hard limit per identity and per address. Legitimate users behind a shared address
   (a school, a NAT) share a 30-per-5-minute budget; that is a deliberate trade and should be raised
   only with a shared limiter store in place.
3. `RequirementRow.reviewStatus` being required is a compile-time breaking change for any future
   caller. That is the point: omission now fails the build rather than the promise.
