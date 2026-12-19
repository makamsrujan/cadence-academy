# AI tutor

## Layers

```
Lesson page (server)
  -> access check (subscription, grade entitlement, publication)
  -> context: course, instrument, level, pathway, verified requirements (doc verified),
     approved notes, tutor brief, student memory (consent-gated)
  -> POST /api/tutor
       -> sanitise question (role markers stripped, 1200 char cap)
       -> buildSystemPrompt: answer only from supplied requirements/notes; say when unverified
       -> provider (/chat/completions, OpenAI-compatible)
       -> citation check: any requirement code not supplied is flagged
       -> persist session + messages; write one memory topic when consent is on
  -> TutorPanel (client): text, voice, read-aloud, demonstration request
```

Providers are interchangeable through env only:

| Variable | Purpose |
| --- | --- |
| `AI_BASE_URL`, `AI_API_KEY` | Any OpenAI-compatible gateway |
| `AI_MODEL` | Chat model |
| `AI_STT_MODEL` | Speech-to-text (default `whisper-1`) |
| `AI_TTS_MODEL`, `AI_TTS_VOICE` | Speech synthesis |

When `AI_BASE_URL`/`AI_API_KEY` are absent, `/api/tutor` returns `status: "unconfigured"`
with an explicit message and **no invented answer**. The classroom keeps working with notes,
transcript and demonstrations.

## Voice

- Preferred path: MediaRecorder -> `POST /api/tutor/voice` -> provider transcription -> same
  grounded answer path. The audio blob is forwarded and not written to storage.
- Fallback: the browser's own `SpeechRecognition`, labelled "browser voice" in the UI.
- Spoken answers: `POST /api/tutor/speak` returns audio; if unavailable, browser
  `speechSynthesis` is used. Speaking can be interrupted at any time.
- Consent: `student_profiles.voice_input_consent` is enforced server-side.

## Demonstrations

`src/lib/demo/piano.ts` holds original scale patterns (C/F/G major, D natural minor) with
fingering. A demonstration is only offered when the lesson's verified requirement text names
that scale, so the panel cannot show an unrelated example. `DemoKeyboard` synthesises tones
with Web Audio and animates the keys; nothing is a recording and no score is reproduced.

## Memory and privacy

`tutor_memories` stores one row per question topic plus the lesson it came from. It is not
linked to certificates, payments or recordings, is capped for display at 12 rows in settings,
and can be deleted by the student in one action (`clearTutorMemoryAction`). When
`ai_tutor_consent` is off, nothing new is written. Audio is never persisted.

## Practice feedback contract

`src/lib/practice/feedback.ts` defines the structure the next phase must emit:
observations with timing/pitch/articulation, confidence, reliability level and recommended
activities. Fixtures carry `source: "fixture"` and a disclaimer; the UI must never present
them as an analysis of the student.

## Known limits

- No lesson videos exist, so the player shows a labelled production dependency.
- No instrument analysis; practice attempts are stored, not marked.
- Speech providers are unverified in this environment (no credentials).
