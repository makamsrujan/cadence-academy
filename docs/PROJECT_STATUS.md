# Project status — 19 December 2026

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
