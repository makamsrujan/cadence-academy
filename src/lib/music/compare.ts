import type {
  AnalysisIssue,
  AnalysisMetrics,
  AnalysisProfile,
  AnalysisResult,
  NoteEvent,
  ReferenceScore,
} from "./types";

export const ENGINE_VERSION = "1.0.0";

const PITCH_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function noteName(pitch: number): string {
  const name = PITCH_NAMES[((pitch % 12) + 12) % 12];
  const octave = Math.floor(pitch / 12) - 1;
  return `${name}${octave}`;
}

export function positionLabel(
  startMs: number,
  tempoBpm: number,
  timeSignature: [number, number],
): { bar: number; beat: number } {
  const beatMs = 60_000 / tempoBpm;
  const beatsPerBar = timeSignature[0] * (4 / timeSignature[1]);
  const beats = startMs / beatMs;
  const bar = Math.floor(beats / beatsPerBar) + 1;
  const beat = Math.floor(beats % beatsPerBar) + 1;
  return { bar, beat };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[index];
}

/**
 * Estimates a constant latency between reference and performance using a coarse
 * search over candidate offsets. Without this, a student who simply starts the
 * recording late would be reported as playing every note late.
 */
export function estimateOffset(
  reference: NoteEvent[],
  performed: NoteEvent[],
  searchMs = 1200,
  stepMs = 20,
): number {
  if (reference.length === 0 || performed.length === 0) return 0;
  let bestOffset = 0;
  let bestScore = -Infinity;

  for (let offset = -searchMs; offset <= searchMs; offset += stepMs) {
    let score = 0;
    const window = 120;
    for (const ref of reference) {
      const target = ref.startMs + offset;
      const hit = performed.find(
        (candidate) =>
          Math.abs(candidate.startMs - target) <= window && candidate.pitch === ref.pitch,
      );
      if (hit) score += 1 - Math.abs(hit.startMs - target) / window;
    }
    if (score > bestScore) {
      bestScore = score;
      bestOffset = offset;
    }
  }

  const matches: number[] = [];
  for (const ref of reference) {
    const target = ref.startMs + bestOffset;
    const hit = performed.find(
      (candidate) => Math.abs(candidate.startMs - target) <= 120 && candidate.pitch === ref.pitch,
    );
    if (hit) matches.push(hit.startMs - ref.startMs);
  }
  return matches.length >= 3 ? Math.round(median(matches)) : bestOffset;
}

type Op = {
  type: "match" | "missing" | "extra";
  refIndex?: number;
  perfIndex?: number;
};

export function alignNotes(
  reference: NoteEvent[],
  performed: NoteEvent[],
  options: { timingToleranceMs: number; ignorePitch?: boolean },
): Op[] {
  const gap = 1.0;
  const extra = 0.9;
  const tol = Math.max(20, options.timingToleranceMs);

  const refCount = reference.length;
  const perfCount = performed.length;
  if (refCount === 0) return performed.map((_, index) => ({ type: "extra" as const, perfIndex: index }));
  if (perfCount === 0) return reference.map((_, index) => ({ type: "missing" as const, refIndex: index }));

  const substitution = (i: number, j: number): number => {
    const pitchDiff = options.ignorePitch
      ? 0
      : Math.abs(reference[i].pitch - performed[j].pitch);
    const timing = Math.abs(performed[j].startMs - reference[i].startMs);
    const pitchCost = pitchDiff === 0 ? 0 : 1.1 + Math.min(pitchDiff, 12) / 24;
    return pitchCost + Math.min(timing / (tol * 3), 1) * 0.6;
  };

  const width = perfCount + 1;
  const cost = new Float64Array((refCount + 1) * width);
  const move = new Uint8Array((refCount + 1) * width);

  for (let i = 1; i <= refCount; i += 1) {
    cost[i * width] = cost[(i - 1) * width] + gap;
    move[i * width] = 1;
  }
  for (let j = 1; j <= perfCount; j += 1) {
    cost[j] = cost[j - 1] + extra;
    move[j] = 2;
  }

  for (let i = 1; i <= refCount; i += 1) {
    for (let j = 1; j <= perfCount; j += 1) {
      const diag = cost[(i - 1) * width + (j - 1)] + substitution(i - 1, j - 1);
      const up = cost[(i - 1) * width + j] + gap;
      const left = cost[i * width + (j - 1)] + extra;
      let best = diag;
      let flag = 0;
      if (up < best) {
        best = up;
        flag = 1;
      }
      if (left < best) {
        best = left;
        flag = 2;
      }
      cost[i * width + j] = best;
      move[i * width + j] = flag;
    }
  }

  const ops: Op[] = [];
  let i = refCount;
  let j = perfCount;
  while (i > 0 || j > 0) {
    const flag = move[i * width + j];
    if (i > 0 && j > 0 && flag === 0) {
      ops.push({ type: "match", refIndex: i - 1, perfIndex: j - 1 });
      i -= 1;
      j -= 1;
    } else if (i > 0 && (j === 0 || flag === 1)) {
      ops.push({ type: "missing", refIndex: i - 1 });
      i -= 1;
    } else {
      ops.push({ type: "extra", perfIndex: j - 1 });
      j -= 1;
    }
  }
  return ops.reverse();
}

export type CompareOptions = {
  profile: AnalysisProfile;
  timingToleranceMs?: number;
  onsetReliability?: number;
  maxIssues?: number;
};

const LIMITATIONS: Record<AnalysisProfile, string[]> = {
  piano_midi: [
    "MIDI reports the notes your instrument sends; pedal, voicing and acoustic nuance are not captured.",
    "Notes played before the recording starts are not analysed.",
  ],
  monophonic: [
    "Monophonic pitch tracking: simultaneous notes are not separated.",
    "Background noise, reverb and very short notes reduce accuracy.",
  ],
  polyphonic_audio: [
    "Polyphonic audio transcription is not validated for this instrument, so only onset timing can be reported.",
  ],
  percussion: [
    "Rhythm is compared from detected onsets; which drum was struck is not verified.",
  ],
  voice: [
    "Pitch and rhythm only. This is not a vocal-technique or vocal-health assessment.",
  ],
};

export function comparePerformance(
  reference: ReferenceScore,
  performedInput: NoteEvent[],
  options: CompareOptions,
): AnalysisResult {
  const performed = [...performedInput].sort((a, b) => a.startMs - b.startMs);

  if (options.profile === "polyphonic_audio") {
    return {
      engine: "cadence-note-compare",
      engineVersion: ENGINE_VERSION,
      profile: options.profile,
      confidence: 0,
      reliable: false,
      summary:
        "This recording cannot be assessed reliably. Polyphonic audio analysis is not enabled for this instrument - connect a MIDI instrument or choose a monophonic exercise.",
      metrics: emptyMetrics(reference.notes.length, performed.length, reference),
      issues: [
        {
          type: "unsupported",
          severity: "info",
          message: "Polyphonic audio transcription is not supported for this instrument.",
          confidence: 1,
        },
      ],
      limitations: LIMITATIONS.polyphonic_audio,
      practiceSuggestion: null,
    };
  }

  const ignorePitch = options.profile === "percussion";
  const tolerance = options.timingToleranceMs ?? 90;
  const offset = ignorePitch ? estimateOffsetByOnset(reference.notes, performed) : estimateOffset(reference.notes, performed);
  const aligned = performed.map((note) => ({ ...note, startMs: note.startMs - offset }));

  const ops = alignNotes(reference.notes, aligned, {
    timingToleranceMs: tolerance,
    ignorePitch,
  });

  const timingDeviations: number[] = [];
  const issues: AnalysisIssue[] = [];
  let matchedNotes = 0;
  let correctPitchNotes = 0;
  let missingNotes = 0;
  let extraNotes = 0;
  const rhythmFlags: Array<{ refIndex: number; deviation: number }> = [];

  for (const op of ops) {
    if (op.type === "missing") {
      missingNotes += 1;
      const ref = reference.notes[op.refIndex as number];
      const position = positionLabel(ref.startMs, reference.tempoBpm, reference.timeSignature);
      issues.push({
        type: "missing_note",
        severity: "major",
        message: `The note ${noteName(ref.pitch)} at bar ${position.bar}, beat ${position.beat} was not detected.`,
        referenceIndex: op.refIndex,
        bar: position.bar,
        beat: position.beat,
        confidence: 0.9,
      });
      continue;
    }

    if (op.type === "extra") {
      extraNotes += 1;
      const perf = aligned[op.perfIndex as number];
      const position = positionLabel(perf.startMs, reference.tempoBpm, reference.timeSignature);
      issues.push({
        type: "extra_note",
        severity: "minor",
        message: `An extra note (${noteName(perf.pitch)}) was heard near bar ${position.bar}, beat ${position.beat}.`,
        performedIndex: op.perfIndex,
        bar: position.bar,
        beat: position.beat,
        confidence: 0.7,
      });
      continue;
    }

    const ref = reference.notes[op.refIndex as number];
    const perf = aligned[op.perfIndex as number];
    matchedNotes += 1;
    const deviation = perf.startMs - ref.startMs;
    timingDeviations.push(Math.abs(deviation));

    if (!ignorePitch && perf.pitch !== ref.pitch) {
      const position = positionLabel(ref.startMs, reference.tempoBpm, reference.timeSignature);
      issues.push({
        type: "wrong_pitch",
        severity: "major",
        message: `Bar ${position.bar}, beat ${position.beat}: played ${noteName(perf.pitch)} instead of ${noteName(ref.pitch)}.`,
        referenceIndex: op.refIndex,
        performedIndex: op.perfIndex,
        bar: position.bar,
        beat: position.beat,
        confidence: 0.85,
      });
    } else {
      correctPitchNotes += 1;
    }

    if (Math.abs(deviation) > tolerance) {
      rhythmFlags.push({ refIndex: op.refIndex as number, deviation });
    }
  }

  const tempoRatio = computeTempoRatio(reference.notes, aligned);

  if (rhythmFlags.length >= 3) {
    const direction = median(rhythmFlags.map((flag) => flag.deviation)) > 0 ? "behind" : "ahead of";
    issues.push({
      type: "uneven_rhythm",
      severity: "major",
      message: `You were consistently ${direction} the pulse in ${rhythmFlags.length} places. Practise this passage with a metronome at ${Math.max(
        40,
        Math.round(reference.tempoBpm * 0.75),
      )} BPM before returning to ${Math.round(reference.tempoBpm)} BPM.`,
      confidence: 0.8,
    });
  } else {
    for (const flag of rhythmFlags) {
      const ref = reference.notes[flag.refIndex];
      const position = positionLabel(ref.startMs, reference.tempoBpm, reference.timeSignature);
      const late = flag.deviation > 0;
      issues.push({
        type: late ? "late" : "early",
        severity: "minor",
        message: `Bar ${position.bar}, beat ${position.beat}: the note arrived ${Math.round(
          Math.abs(flag.deviation),
        )} ms ${late ? "later" : "earlier"} than the reference pulse.`,
        referenceIndex: flag.refIndex,
        bar: position.bar,
        beat: position.beat,
        deviationMs: Math.round(flag.deviation),
        confidence: 0.75,
      });
    }
  }

  if (Number.isFinite(tempoRatio) && (tempoRatio < 0.9 || tempoRatio > 1.1)) {
    issues.push({
      type: "tempo_drift",
      severity: "minor",
      message: `Your overall speed was about ${Math.round(tempoRatio * 100)}% of the reference tempo. Try a slower, steadier tempo before building up.`,
      confidence: 0.7,
    });
  }

  const coverage = Math.min(1, performed.length / Math.max(1, reference.notes.length));
  const onsetReliability = options.onsetReliability ?? 1;
  const confidence = clamp(0.45 * coverage + 0.55 * onsetReliability, 0, 1);
  const reliable =
    confidence >= 0.45 && performed.length >= Math.max(2, Math.floor(reference.notes.length * 0.4));

  const metrics = buildMetrics({
    reference,
    performed,
    matchedNotes,
    correctPitchNotes,
    missingNotes,
    extraNotes,
    timingDeviations,
    tempoRatio,
    tolerance,
  });

  const sortedIssues = issues
    .sort((a, b) => severityWeight(b.severity) - severityWeight(a.severity))
    .slice(0, options.maxIssues ?? 8);

  // When the signal is too weak, the caveat must lead - never bury it under
  // note-level findings that may be artefacts of bad input.
  const orderedIssues: AnalysisIssue[] = reliable
    ? sortedIssues
    : [
        {
          type: "low_signal",
          severity: "info",
          message:
            "Only part of the performance could be detected, so this feedback may be incomplete. Check your microphone or MIDI connection and try again in a quieter space.",
          confidence: 1 - confidence,
        },
        ...sortedIssues.filter((issue) => issue.type !== "low_signal"),
      ];

  return {
    engine: "cadence-note-compare",
    engineVersion: ENGINE_VERSION,
    profile: options.profile,
    confidence: Math.round(confidence * 1000) / 1000,
    reliable,
    summary: buildSummary(reliable, correctPitchNotes, reference.notes.length, metrics),
    metrics,
    issues: orderedIssues,
    limitations: LIMITATIONS[options.profile],
    practiceSuggestion: suggestPractice(orderedIssues, reference),
  };
}

function estimateOffsetByOnset(reference: NoteEvent[], performed: NoteEvent[]): number {
  if (!reference.length || !performed.length) return 0;
  const pairs: number[] = [];
  const used = new Set<number>();
  for (const ref of reference) {
    let bestIndex = -1;
    let bestDelta = Infinity;
    performed.forEach((perf, index) => {
      if (used.has(index)) return;
      const delta = Math.abs(perf.startMs - ref.startMs);
      if (delta < bestDelta && delta <= 200) {
        bestDelta = delta;
        bestIndex = index;
      }
    });
    if (bestIndex >= 0) {
      used.add(bestIndex);
      pairs.push(performed[bestIndex].startMs - ref.startMs);
    }
  }
  return pairs.length >= 3 ? Math.round(median(pairs)) : 0;
}

function computeTempoRatio(reference: NoteEvent[], performed: NoteEvent[]): number {
  if (reference.length < 2 || performed.length < 2) return 1;
  const refSpan = reference[reference.length - 1].startMs - reference[0].startMs;
  const perfSpan = performed[performed.length - 1].startMs - performed[0].startMs;
  if (refSpan <= 0 || perfSpan <= 0) return 1;
  return perfSpan / refSpan;
}

function buildMetrics(input: {
  reference: ReferenceScore;
  performed: NoteEvent[];
  matchedNotes: number;
  correctPitchNotes: number;
  missingNotes: number;
  extraNotes: number;
  timingDeviations: number[];
  tempoRatio: number;
  tolerance: number;
}): AnalysisMetrics {
  const timingMeanAbsMs = input.timingDeviations.length
    ? Math.round(input.timingDeviations.reduce((a, b) => a + b, 0) / input.timingDeviations.length)
    : 0;
  const onTime = input.timingDeviations.filter((deviation) => deviation <= input.tolerance).length;

  return {
    referenceNotes: input.reference.notes.length,
    performedNotes: input.performed.length,
    matchedNotes: input.matchedNotes,
    correctPitchNotes: input.correctPitchNotes,
    missingNotes: input.missingNotes,
    extraNotes: input.extraNotes,
    noteAccuracy:
      input.reference.notes.length === 0
        ? 0
        : Math.round((input.correctPitchNotes / input.reference.notes.length) * 1000) / 1000,
    timingMeanAbsMs,
    timingP95AbsMs: Math.round(percentile(input.timingDeviations, 0.95)),
    onTimeRate:
      input.matchedNotes === 0 ? 0 : Math.round((onTime / input.matchedNotes) * 1000) / 1000,
    tempoRatio: Math.round(input.tempoRatio * 1000) / 1000,
    durationMs: Math.round(
      input.performed.reduce((max, note) => Math.max(max, note.startMs + note.durationMs), 0),
    ),
  };
}

function emptyMetrics(
  referenceNotes: number,
  performedNotes: number,
  reference: ReferenceScore,
): AnalysisMetrics {
  return {
    referenceNotes,
    performedNotes,
    matchedNotes: 0,
    correctPitchNotes: 0,
    missingNotes: 0,
    extraNotes: 0,
    noteAccuracy: 0,
    timingMeanAbsMs: 0,
    timingP95AbsMs: 0,
    onTimeRate: 0,
    tempoRatio: 1,
    durationMs: reference.notes.length ? reference.notes[reference.notes.length - 1].startMs : 0,
  };
}

function buildSummary(
  reliable: boolean,
  correctPitch: number,
  total: number,
  metrics: AnalysisMetrics,
): string {
  if (!reliable) {
    return "The recording was not clear enough to give dependable feedback. Nothing is marked wrong because the notes could not be confirmed.";
  }
  const accuracy = total === 0 ? 0 : Math.round((correctPitch / total) * 100);
  if (accuracy >= 95 && metrics.timingMeanAbsMs <= 60) {
    return `${accuracy}% of notes matched with a steady pulse (average timing difference ${metrics.timingMeanAbsMs} ms). This attempt is ready for a faster tempo.`;
  }
  if (accuracy >= 80) {
    return `${accuracy}% of notes matched. Timing averaged ${metrics.timingMeanAbsMs} ms from the reference. Work on the marked notes before increasing tempo.`;
  }
  return `${accuracy}% of notes matched. ${metrics.missingNotes} notes were not detected and ${metrics.extraNotes} extra notes were heard. Slow the passage down and isolate the marked bars.`;
}

function suggestPractice(issues: AnalysisIssue[], reference: ReferenceScore): string | null {
  if (issues.some((issue) => issue.type === "low_signal")) {
    return "Re-record in a quieter room, or connect your MIDI instrument, so the next attempt can be assessed fully.";
  }
  const wrongPitch = issues.find((issue) => issue.type === "wrong_pitch");
  if (wrongPitch?.bar) {
    return `Loop bar ${wrongPitch.bar} hands separately at ${Math.round(
      reference.tempoBpm * 0.7,
    )} BPM, saying the note names aloud before playing.`;
  }
  const missing = issues.find((issue) => issue.type === "missing_note");
  if (missing?.bar) {
    return `Practise bar ${missing.bar} as a single phrase three times slowly, then join it to the bar before.`;
  }
  if (issues.some((issue) => issue.type === "uneven_rhythm")) {
    return `Set a metronome to ${Math.round(reference.tempoBpm * 0.75)} BPM and clap the rhythm before playing it.`;
  }
  if (issues.some((issue) => issue.type === "tempo_drift")) {
    return "Practise with a metronome and tap the pulse with your foot; keep the tempo identical for the whole passage.";
  }
  return null;
}

function severityWeight(severity: AnalysisIssue["severity"]): number {
  return severity === "major" ? 3 : severity === "minor" ? 2 : 1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
