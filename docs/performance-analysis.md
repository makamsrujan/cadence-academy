# Performance analysis

## What is genuinely working

**Piano/keyboard MIDI**, engine `cadence-piano-midi` v2.0.0
(`src/lib/music/piano.ts`).

1. Note-ons are grouped into chords (40 ms window by default).
2. The performance is aligned to the reference with a **banded dynamic-time-warp**
   whose cost is pitch disagreement plus a normalised onset difference. Uniform tempo
   change therefore aligns cheaply; a wrong note stays expensive.
3. Reported categories: `wrong_pitch`, `missing_note`, `extra_note`, `late`, `early`,
   `duration_error`, `tempo_drift`, `uneven_rhythm`, `low_signal` (pedal facts, empty input).
4. Every issue carries the reference event index, the performed index, the measured
   deviation where relevant, and a confidence value.
5. Metrics: reference/performed/matched counts, correct pitches, missing, extra,
   note accuracy, mean and p95 absolute timing deviation, on-time rate, tempo ratio,
   duration.
6. Tempo ratio is the slope of performed-onset against reference-onset; drift is the
   difference in median offset between the first and last quarter of matched events.
7. Confidence falls for very short input and for input far longer than the reference.

The language model only explains these measurements; when it is unavailable, a
deterministic explanation is produced from the same numbers.

## Input

- **MIDI**: Web MIDI in `practice-studio.tsx` — device discovery, note-on/note-off,
  velocity, duration, sustain (CC64) captured and reported as a fact, not graded.
  Disconnection is handled by the browser API and surfaces as a status message.
- **Microphone**: recording via `MediaRecorder`, analysed by the existing monophonic
  YIN/onset pipeline. Monophonic only; polyphonic audio is refused with an explicit
  message rather than guessed.

## API

`POST /api/practice/analyze` (session required, rate limited, premium-gated)

```json
{
  "exerciseId": "uuid",
  "notes": [{ "pitch": 60, "startMs": 0, "durationMs": 420, "velocity": 72 }],
  "pedals": [{ "atMs": 0, "down": true }],
  "consent": true
}
```

Response: `{ result: AnalysisResult, explanation: { text, source: "ai" | "engine" },
performed, sessionId, analysisId }`. `result.profile` is `piano_midi`; the reference
comes from the database, never from the client.

`POST /api/practice/analyze-audio` accepts a recorded blob for monophonic profiles.

## Reference material

`scripts/seed-exercises.ts` creates five **original** exercises (C/F/G major,
D natural minor, C major broken chord), one octave, linked to requirement
`G1-F2F-T1` of the reference course. They are not Trinity exercises and are labelled
as original.

## Instrument matrix (honest)

| Instrument | MIDI | Audio | Status |
| --- | --- | --- | --- |
| Piano / keyboard | Yes | Monophonic only | **Supported** (synthetic validation) |
| Guitar / bass | No | Monophonic pitch | Experimental, not validated |
| Violin / viola / cello | No | Monophonic pitch | Experimental, not validated |
| Flute / woodwind / brass | No | Monophonic pitch | Experimental, not validated |
| Voice | No | Monophonic pitch | Experimental; pitch/rhythm only |
| Drums | No | Onset timing | Onsets only; no hit classification |
| Polyphonic audio | - | - | **Refused** with an explicit result |

## Validation actually performed

14 automated tests in `tests/piano-analysis.test.ts`: perfect match, wrong note,
missing note, extra note, faster, slower, uneven rhythm, short durations, chords,
repeated notes, pedal reporting, empty input, short-input confidence, and a
manually-labelled mixed case (6/8 correct, one omission, one extra → recall 0.75).
No studio recordings were analysed; acoustic and polyphonic claims remain untested.

## Not implemented

Real-time streaming feedback, note-level audio transcription, guitar chord
recognition, drum hit classification, validated intonation scoring, mock-exam scoring,
and per-instrument calibration. Practice comparisons now appear on the Progress page for the latest 20 attempts, grouped by exercise and stored input category. Results below 70% stored confidence and records without valid note accuracy are excluded. MIDI, computer keyboard and on-screen keyboard currently share one category. The comparison reports the latest and previous qualifying note-accuracy percentages; it is not an exam mark or an overall measure of musicianship. Timing and duration trends are not yet compared.


## Live local microphone monitor

The studio can explicitly request microphone permission to monitor one note at a time in the browser. It displays estimated frequency, nearest note, detector confidence and a coarse observed held duration, with a configurable RMS noise gate and quiet-room gate calibration. A stable-frame tracker filters brief changes and ends notes after silence. Raw monitor audio stays local; the monitor does not submit events to the performance scoring engine. This is experimental and has only synthetic-signal tests: latency, onset/offset accuracy, repeated-note separation and noise robustness have not been measured on hardware. This monitor is separate from the existing opt-in recorded-audio analysis endpoint, which receives the recording's PCM for analysis.

Virtual on-screen and computer keys play local synthesised tones; these are not sampled or realistic piano recordings. Reference transport supports adjustable playback tempo, synthesised tones, optional four-beat count-in and a metronome during reference playback. It does not change the score used by the analyser. Step-by-step guidance supports individual notes and grouped MIDI chords; it is not an independent exam simulation.
