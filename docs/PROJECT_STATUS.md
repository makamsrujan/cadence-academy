# Project status — 19 December 2026

## Keyboard controls increment — 22 December 2026

- The practice studio labels the computer keyboard's physical QWERTY positions with their current notes and allows octave selection from C0–C1 through C8–C9. Octave changes are blocked while a note is held; modifier shortcuts are ignored. Losing pointer capture releases an on-screen note, and Clear resets the pedal indicator.
- Validation: 285 tests across 36 suites, typecheck and an isolated production build passed. In an isolated browser and database, A captured C4/MIDI 60, and after shifting up an octave W captured C-sharp 5/MIDI 73. The deployed preview required sign-in and physical MIDI hardware was not tested; this does not establish hardware compatibility or latency.

## Render preview deployment — 22 December 2026

- A free-tier Blueprint defines a separate Node service and Postgres database, with billing, paid AI and certificate uploads disabled. The preview uses a fresh database and seeds only three original general-practice exercises; it does not transfer local accounts or draft curriculum and does not create verified syllabus claims. The free database expires after 30 days and has no backups.
- Render successfully deployed commit `2a7e7d8` at https://cadence-academy-preview.onrender.com. The production build, database migrations and preview seed completed; the live homepage and unavailable-catalogue notice were checked in a browser. The free database expires on 21 January 2027 and has no backups. Free web instances spin down after inactivity. Physical MIDI hardware and authenticated preview flows were not tested during deployment. Configuration is in [render-preview.md](render-preview.md).

## Founder operations increment

- `/admin/operations` is restricted to the configured founder administrator. It displays actual local counts, a task register, pending decisions, webhook delivery records and 24 clearly labelled role definitions. Unknown revenue, expenditure, retention, completion and AI cost figures are not fabricated. Historical system-created tasks may be legacy examples; their provenance needs review.
- The founder can register missing roles as planned, record and assign a task, change task state, decide approval requests, enable or pause roles and pause agent API calls and queued webhook delivery. Changes are audited. A task or approval is a record, not execution; no external worker, model, paid service or email is started by these actions. The switch cannot interrupt in-flight or independent external services.
- Agent API keys and webhook secrets are returned in a one-time action response instead of being put in a redirect URL. Key and endpoint management is restricted to the configured founder. Webhook secrets are still stored in the database and endpoint destination hardening is incomplete; existing keys using names other than role codes do not inherit individual role pauses.
- A safe role seeder replaces the old sample task seeder; it inserts missing planned roles only and preserves existing data. It has not been run against the live local database in this milestone. The dashboard can display the role definitions without seeding.
- Subscriber administration checks `subscriber:read` before loading records; financial estimates on that screen require the founder account. Certificate names on the administration overview are loaded only for authorised reviewers.
- Validation: 278 tests in 33 suites passed, followed by eight targeted operations and subscriber access tests after the per-role activity additions. Typechecking and an isolated production build passed. An isolated temporary founder account and database were used in the browser to create a task, record an approval and pause agent operations; the production application database was not changed. The test server was stopped afterward.
- The approval inbox is not yet wired as a mandatory gate into every pre-existing administrative operation. External Accio Work connectivity, actual autonomous agents, agent budgets, report delivery, scheduling, dependencies and production secret management remain unimplemented. See [operations.md](operations.md) for connection requirements and limitations.

## Subscription and revenue increment

- Active premium membership now opens published courses across levels and instruments without a separate grade grant. Free accounts remain restricted to general practice; progress history is limited and detailed practice comparisons require premium. Content publication and resource rights checks remain independent.
- Checkout remains disabled unless explicitly enabled and prices approved. It requires a published course and compares the configured price, currency, interval and test/live mode with the provider before creating a hosted session. A pending local row is created before the session; returning from checkout never grants access. The provider interface currently implements Stripe only.
- Confirmed events are inserted idempotently in the same transaction as the subscription update; strictly older events are recorded without reversing newer state. Live/test event modes are checked, unknown keys fail closed, absent expiry dates do not grant access, and hiding a plan from new sales does not cancel existing paid periods. Cancellation opens the provider portal; only its confirmed event changes the local status.
- The business dashboard, price changes and CSV export require an administrator matching `FOUNDER_USER_ID`. Reports call recurring amounts estimates and do not represent them as collected revenue; test and live records are not yet distinguished. No provider transaction ledger, refunds, tax, fee, settlement or AI-cost accounting is implemented.
- Validation: 272 tests across 32 suites, typecheck and an isolated production build passed. The public pricing page was visually checked at 390px after restarting the development server; authenticated billing and founder screens were not browser-tested. Checkout tests use a simulated provider, and billing event tests use an in-memory database. They do not prove a real Stripe sandbox payment, customer portal, webhook delivery or Razorpay flow.
- Same-timestamp event ordering, unmatched event reconciliation, concurrent checkout protection, resubscription, subscriptions with historical prices, grace periods, independent licence permissions, legal/tax review and authenticated mobile/browser validation remain outstanding. Do not enable production billing.
- Configuration and remaining launch work are documented in [billing.md](billing.md); live billing remains disabled and no external service was activated.

## Interactive teaching increment

- Lesson pages now offer navigation through available objectives, original piano demonstrations, notes, guided practice, knowledge checks and review. Practice links retain a return link to the lesson. These are navigation aids; a full sequential mastery-assessed lesson engine is not yet implemented.
- The practice page suggests an available exercise and a short sequence. For active subscribers, it can focus on a recurring issue detected in at least two of the last 20 saved attempts with sufficient confidence. It groups the same exercise and input source, does not infer unmeasured traits, and filters recommendations against current exercise access. This is a deterministic suggestion, not AI, a proficiency score or proof of mastery.
- Tutor sessions are scoped to the current user and lesson; the latest messages are used in chronological order. External chat and server speech requests now require explicit `AI_TUTOR_ENABLED=true`, provider settings and existing access checks. Requests time out after 15 seconds. No provider was activated. Practice feedback for free users uses the deterministic engine instead of making an AI request.
- Disabling classroom voice input in settings also disables its browser voice button. Server speech transcription separately enforces the setting. Browser recognition may use services controlled by the browser vendor. Successful tutor conversation messages are stored separately from optional topic memory; they do not automatically resume after a reload.
- Validation: 252 automated tests across 27 suites passed, including repeat-observation filtering, subscription/access integration and unavailable provider handling. Afterward, the updated 10-test access integration suite also passed, including cross-lesson tutor session isolation. Typecheck and an isolated production build passed. The local browser reached sign-in but did not provide an authenticated classroom session for this increment; responsive layout, assistive technology and end-to-end interaction still need browser/device checks. No hardware or external AI provider was tested.
- Still missing: a complete interactive mastery pathway, persistent adaptive proficiency model, reliable multi-instrument demonstrations and analysis, section loops and synchronised notation, provider budget monitoring, verified age/guardian controls, and comprehensive rights and security review. Do not present these as complete.

## Curriculum and access milestone

- Learners can select a starting instrument and grade without presenting a previous certificate. Selection does not create a subscription or guarantee that an instrument/grade combination has a published course; the catalogue combinations still need individual source checks.
- A new original Piano Grade 1 F-major lesson, one-octave guided practice exercise, and printable worksheet are in the local database as drafts. Their source is the [Trinity piano syllabus](https://www.trinitycollege.com/resource?id=9079), from 2023, online edition February 2026, with a proposed reference to the Grade 1 technical-work page 100. The source record remains unverified, and the linked requirement remains unreviewed. Musical accuracy, edition, rights and educator review are required before publication. This is one topic, not a complete grade.
- The seed script also defines an original four-question draft knowledge check. Its latest update has not yet been inserted into the local database; running `npm run db:seed-piano-draft` after stopping the development server will add it without publishing it. The script only targets the local PGlite database and does not overwrite existing records. The legacy reference importer is disabled because it could automatically verify sources and overwrite existing curriculum records.
- Draft lessons link to course- and requirement-matched exercises and quizzes for authorised staff preview. Published lessons, exercises, quizzes and tutor grounding now enforce the relevant access checks. Tutor responses require reviewed, verified official grounding. Lesson progress records a learner's review, not musical mastery.
- Library files and links require a valid rights record, including worldwide territory and a permitted use; resource downloads are allowed only when the record explicitly permits them. Metadata checks do not constitute legal review. Paid access and publication gates also apply to resource delivery.
- Official source verification accepts only HTTPS Trinity domains; a person must still verify the source and its educational content. The existing imported catalogue has not been comprehensively verified against the current official syllabus, and no complete grade pathway is claimed.

## Remaining work

- Complete source and edition verification, educator and rights review, and substantially more original lessons, exercises, assessments and resources before publishing the Piano Grade 1 pathway. Verify instrument-specific grade availability and the inaccessible electronic keyboard syllabus independently.
- Validate physical MIDI keyboard mapping and audio performance on real devices. Implement a meaningful mastery model; the current review and practice feedback do not establish mastery or predict examination results.
- Audit remaining access paths, payment sandbox behaviour, and production privacy and security before deployment. No live payment or external deployment was performed.

## Milestone validation

- `npm test`: 244 tests passed across 25 suites before the final progress regression fix; the changed integration suite is checked separately afterward.
- Browser preview exercised the draft lesson, linked guided exercise, note progression and feedback in a separate test database. This did not test a physical keyboard.
- The local draft lesson, exercise and worksheet were seeded; the newer quiz seed was not run because automatic approval rejected the requested temporary-database seed action after its usage limit was reached.

## This milestone

- General practice studio: explicit local-only live microphone monitor, monophonic YIN pitch/frequency/confidence display, simple stability/silence tracking and observed duration, configurable noise gate, and quiet-room gate calibration. These detections are not sent for scoring and do not store raw audio.
- The on-screen and computer keyboards produce local synthesised tones, and synthesised reference playback can be slowed or sped up with an optional four-beat count-in and playback metronome. Playback tempo does not alter the authored score or the analysis reference.
- Step-by-step MIDI/computer/on-screen keyboard guidance waits for expected notes, grouping near-simultaneous reference notes as chords. Wrong notes are still captured in the attempt; guidance does not claim mastery or examination readiness.
- The public homepage no longer claims a complete course for every pathway or shows invented performance figures. Prices are hidden until `PUBLIC_PRICING_APPROVED=true`; this does not change plan records or enable payments.
- Practice exercise references are now filtered on the server before being sent to the browser. Requirement-linked exercises without a course are denied, and both MIDI/audio analysis routes pass their actual requirement ID into the entitlement check.
- Real-database tests cover free, paid and orphaned exercise access in listing and both analysis routes. Synthetic-signal tests cover pitch, silence, noise gate, note tracking and repeated notes; additional tests cover guidance and transport plans. Browser checks covered playback start/stop, step progression and a 390px viewport.

## Partial and unvalidated

- Microphone monitoring is monophonic and experimental. Accuracy, latency, false positives, noise robustness, duration and note-on detection need measured benchmarks on real microphones and instruments. It cannot reliably assess piano chords. Silence or repeated notes with no gap can be misidentified. Calibration adjusts the noise gate only; latency compensation is not implemented.
- The live monitor is separate from the existing consent-based recorded-audio analysis, which sends PCM to the server for analysis; it does not save raw audio. Live microphone detections are not used to generate scores. MIDI hardware and hotplug need physical validation.
- Reference sound uses synthesised triangle tones rather than sampled instrument sounds. Count-in/metronome run during reference playback, not as an independent practising clock. Playback and microphone recognition cannot yet be synchronised for real-time performance grading.
- Notation rendering, falling notes, scrolling notation, passage loops, hands-separate practice, independent/guided timed performance, latency compensation and full lesson-to-practice-to-mastery flow remain incomplete.
- The existing imported Piano Grade 1 reference course is draft and requires full source/edition, musical accuracy, educator and rights reviews and complete teaching resources. No qualification pathway is represented as complete by this milestone. The electronic keyboard PDF was not accessible during the source check; no keyboard requirements were transcribed or published.
- Premium protections have been tested for the practice paths in this milestone. A full end-to-end authorisation audit across all modules, payment sandbox verification, production privacy/security review and physical-device compatibility remain outstanding. Live payments and external deployment remain disabled/not performed.

## Validation

- `npm test`: 228 tests passed across 22 suites.
- `npm run typecheck`: passed.
- Production build: verified in an isolated copy so the running development server and database were not interrupted.
- Browser checks: guided wrong/correct notes; reference count-in/metronome start and stop; homepage wording and hidden prices; responsive studio at 390px. Synthetic signals are not hardware validation.
