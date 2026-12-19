/**
 * Piano/keyboard performance analysis for MIDI input.
 *
 * Measurement is done here, not by a language model: chords are grouped from
 * near-simultaneous note-ons, the performance is aligned to the reference with a
 * banded dynamic-time-warp so musical tempo variation does not look like error,
 * and every reported issue carries the reference event it came from.
 *
 * Scope: what MIDI can actually tell us. Pedal, voicing and acoustic nuance are
 * reported as facts, never judged.
 */
import type {
  AnalysisIssue,
  AnalysisMetrics,
  AnalysisResult,
  NoteEvent,
  ReferenceScore,
} from "./types";
import { noteName } from "./compare";

export const PIANO_ENGINE = "cadence-piano-midi";
export const PIANO_ENGINE_VERSION = "2.0.0";

export type PedalEvent = { atMs: number; down: boolean };

export type PianoOptions = {
  /** ms; notes closer together than this are treated as one chord */
  chordWindowMs?: number;
  /** ms at the reference tempo before a note counts as early/late */
  timingToleranceMs?: number;
  pedals?: PedalEvent[];
};

type Group = { startMs: number; pitches: number[]; durationMs: number; velocity?: number };

const DEFAULTS = { chordWindowMs: 40, timingToleranceMs: 120 };

function groupChords(notes: NoteEvent[], windowMs: number): Group[] {
  const sorted = [...notes].sort((a, b) => a.startMs - b.startMs);
  const groups: Group[] = [];
  for (const note of sorted) {
    const last = groups[groups.length - 1];
    if (last && note.startMs - last.startMs <= windowMs) {
      last.pitches.push(note.pitch);
      last.durationMs = Math.max(last.durationMs, note.durationMs);
      continue;
    }
    groups.push({
      startMs: note.startMs,
      pitches: [note.pitch],
      durationMs: note.durationMs,
      velocity: note.velocity,
    });
  }
  return groups.map((group) => ({ ...group, pitches: [...new Set(group.pitches)].sort((a, b) => a - b) }));
}

function pitchCost(a: number[], b: number[]): number {
  const shared = a.filter((pitch) => b.includes(pitch)).length;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : 1 - shared / union;
}

/**
 * Banded DTW over chord sequences. Cost combines pitch disagreement with a
 * normalised timing difference, so a uniformly faster performance aligns cheaply
 * while a wrong note stays expensive.
 */
export function alignChords(
  reference: Group[],
  performed: Group[],
  timingToleranceMs: number,
): Array<{ ref: number | null; perf: number | null }> {
  const n = reference.length;
  const m = performed.length;
  if (n === 0 || m === 0) {
    return [
      ...reference.map((_, index) => ({ ref: index, perf: null })),
      ...performed.map((_, index) => ({ ref: null, perf: index })),
    ];
  }

  const band = Math.max(8, Math.ceil(Math.max(n, m) * 0.35));
  const INF = Number.POSITIVE_INFINITY;
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(INF));
  const move: Array<Array<"diag" | "up" | "left">> = Array.from({ length: n + 1 }, () =>
    new Array<"diag" | "up" | "left">(m + 1).fill("diag"),
  );
  cost[0][0] = 0;
  for (let i = 1; i <= n; i += 1) cost[i][0] = i;
  for (let j = 1; j <= m; j += 1) cost[0][j] = j;

  for (let i = 1; i <= n; i += 1) {
    const centre = Math.round((i / n) * m);
    for (let j = Math.max(1, centre - band); j <= Math.min(m, centre + band); j += 1) {
      const timing = Math.min(1, Math.abs(reference[i - 1].startMs - performed[j - 1].startMs) / (timingToleranceMs * 2));
      const pairCost = pitchCost(reference[i - 1].pitches, performed[j - 1].pitches) + timing * 0.35;
      const options = [
        { value: cost[i - 1][j - 1] + pairCost, kind: "diag" as const },
        { value: cost[i - 1][j] + 0.9, kind: "up" as const },
        { value: cost[i][j - 1] + 1.1, kind: "left" as const },
      ];
      const best = options.reduce((lowest, option) => (option.value < lowest.value ? option : lowest));
      cost[i][j] = best.value;
      move[i][j] = best.kind;
    }
  }

  const pairs: Array<{ ref: number | null; perf: number | null }> = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const kind = i === 0 ? "left" : j === 0 ? "up" : move[i][j];
    if (kind === "diag") {
      pairs.push({ ref: i - 1, perf: j - 1 });
      i -= 1;
      j -= 1;
    } else if (kind === "up") {
      pairs.push({ ref: i - 1, perf: null });
      i -= 1;
    } else {
      pairs.push({ ref: null, perf: j - 1 });
      j -= 1;
    }
  }
  return pairs.reverse();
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
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

function regressionSlope(points: Array<[number, number]>): number {
  if (points.length < 2) return 1;
  const meanX = points.reduce((sum, [x]) => sum + x, 0) / points.length;
  const meanY = points.reduce((sum, [, y]) => sum + y, 0) / points.length;
  let numerator = 0;
  let denominator = 0;
  for (const [x, y] of points) {
    numerator += (x - meanX) * (y - meanY);
    denominator += (x - meanX) ** 2;
  }
  return denominator === 0 ? 1 : numerator / denominator;
}

const LIMITATIONS = [
  "MIDI reports note number, velocity and timing from your instrument. Acoustic tone, voicing and finger technique are not observed.",
  "Sustain pedal messages are counted but not graded.",
  "Notes played before recording starts, or held from before the start, are not analysed.",
  "A tempo change is reported as a tempo observation, not as a wrong note.",
];

const SUGGESTIONS: Record<string, string> = {
  wrong_pitch: "Practise the marked bar slowly with the correct note names spoken aloud before playing.",
  missing_note: "Play the passage at half tempo and count each note in the chord before adding speed.",
  extra_note: "Check that your hand is not resting on neighbouring keys; play the passage with a lighter touch.",
  duration_error: "Hold each note for its full value and release exactly on the next onset.",
  tempo_drift: "Set the metronome 20 bpm slower and keep the pulse steady through the whole passage.",
  uneven_rhythm: "Clap the rhythm first, then play it with the metronome on quavers.",
  late: "Practise the entries with the metronome; aim to arrive with the click, not after it.",
  early: "Practise with a slower click and listen for the space before each entry.",
};

export function analyzePianoPerformance(
  reference: ReferenceScore,
  performedInput: NoteEvent[],
  options: PianoOptions = {},
): AnalysisResult {
  const chordWindow = options.chordWindowMs ?? DEFAULTS.chordWindowMs;
  const tolerance = options.timingToleranceMs ?? DEFAULTS.timingToleranceMs;
  const pedals = options.pedals ?? [];

  const referenceGroups = groupChords(reference.notes, chordWindow);
  const performedGroups = groupChords(performedInput, chordWindow);

  if (performedGroups.length === 0) {
    return {
      engine: PIANO_ENGINE,
      engineVersion: PIANO_ENGINE_VERSION,
      profile: "piano_midi",
      confidence: 1,
      reliable: true,
      summary: "No notes were received. Check the MIDI connection, then record again.",
      metrics: emptyMetrics(reference.notes.length),
      issues: [
        {
          type: "low_signal",
          severity: "info",
          message: "No MIDI notes arrived during the recording.",
          confidence: 1,
        },
      ],
      limitations: LIMITATIONS,
      practiceSuggestion: "Confirm the keyboard is connected and sending on the channel you are listening to.",
    };
  }

  const pairs = alignChords(referenceGroups, performedGroups, tolerance);
  const issues: AnalysisIssue[] = [];
  const timingDeviations: number[] = [];
  const matchedPairs: Array<{ ref: Group; perf: Group }> = [];
  let correctPitch = 0;

  for (const pair of pairs) {
    if (pair.ref !== null && pair.perf === null) {
      const group = referenceGroups[pair.ref];
      issues.push({
        type: "missing_note",
        severity: "major",
        message: `Missing ${group.pitches.map(noteName).join(" + ")} (reference position ${pair.ref + 1}).`,
        referenceIndex: pair.ref,
        confidence: 0.95,
      });
      continue;
    }
    if (pair.ref === null && pair.perf !== null) {
      const group = performedGroups[pair.perf];
      issues.push({
        type: "extra_note",
        severity: "minor",
        message: `Extra ${group.pitches.map(noteName).join(" + ")} not in the reference.`,
        performedIndex: pair.perf,
        confidence: 0.9,
      });
      continue;
    }
    if (pair.ref === null || pair.perf === null) continue;

    const refGroup = referenceGroups[pair.ref];
    const perfGroup = performedGroups[pair.perf];
    matchedPairs.push({ ref: refGroup, perf: perfGroup });

    const missing = refGroup.pitches.filter((pitch) => !perfGroup.pitches.includes(pitch));
    const extra = perfGroup.pitches.filter((pitch) => !refGroup.pitches.includes(pitch));
    if (missing.length === 0 && extra.length === 0) {
      correctPitch += 1;
    } else if (missing.length === 1 && extra.length === 1 && refGroup.pitches.length === perfGroup.pitches.length) {
      // one finger landed on the wrong key: report the substitution once
      issues.push({
        type: "wrong_pitch",
        severity: "major",
        message: `Expected ${noteName(missing[0])}, heard ${noteName(extra[0])}.`,
        referenceIndex: pair.ref,
        performedIndex: pair.perf,
        confidence: 0.92,
      });
    } else {
      if (missing.length > 0) {
        issues.push({
          type: "missing_note",
          severity: "major",
          message: `In this chord the reference has ${refGroup.pitches.map(noteName).join(" + ")}; ${missing
            .map(noteName)
            .join(" + ")} was not heard.`,
          referenceIndex: pair.ref,
          performedIndex: pair.perf,
          confidence: 0.92,
        });
      }
      if (extra.length > 0) {
        issues.push({
          type: perfGroup.pitches.length === refGroup.pitches.length ? "wrong_pitch" : "extra_note",
          severity: "major",
          message: `Expected ${refGroup.pitches.map(noteName).join(" + ")}, heard ${perfGroup.pitches
            .map(noteName)
            .join(" + ")}.`,
          referenceIndex: pair.ref,
          performedIndex: pair.perf,
          confidence: 0.9,
        });
      }
    }

    const deviation = perfGroup.startMs - refGroup.startMs;
    timingDeviations.push(deviation);
    if (Math.abs(deviation) > tolerance) {
      issues.push({
        type: deviation > 0 ? "late" : "early",
        severity: Math.abs(deviation) > tolerance * 2 ? "major" : "minor",
        message: `${deviation > 0 ? "Late" : "Early"} by ${Math.abs(Math.round(deviation))} ms on ${refGroup.pitches
          .map(noteName)
          .join(" + ")}.`,
        referenceIndex: pair.ref,
        performedIndex: pair.perf,
        deviationMs: Math.round(deviation),
        confidence: 0.85,
      });
    }

    const ratio = refGroup.durationMs > 0 ? perfGroup.durationMs / refGroup.durationMs : 1;
    if (ratio > 1.7 || ratio < 0.5) {
      issues.push({
        type: "duration_error",
        severity: ratio < 0.5 ? "major" : "minor",
        message: `${refGroup.pitches.map(noteName).join(" + ")} was held ${ratio > 1 ? "much longer" : "much shorter"} than written.`,
        referenceIndex: pair.ref,
        performedIndex: pair.perf,
        confidence: 0.8,
      });
    }
  }

  const tempoRatio =
    matchedPairs.length >= 3
      ? regressionSlope(matchedPairs.map((pair) => [pair.ref.startMs, pair.perf.startMs]))
      : matchedPairs.length > 0
        ? matchedPairs[matchedPairs.length - 1].perf.startMs /
          Math.max(1, matchedPairs[matchedPairs.length - 1].ref.startMs)
        : 1;

  const drift =
    matchedPairs.length >= 4
      ? Math.abs(
          median(
            matchedPairs.slice(-Math.ceil(matchedPairs.length / 4)).map((pair) => pair.perf.startMs - pair.ref.startMs),
          ) -
            median(matchedPairs.slice(0, Math.ceil(matchedPairs.length / 4)).map((pair) => pair.perf.startMs - pair.ref.startMs)),
        )
      : 0;

  if (tempoRatio < 0.8 || tempoRatio > 1.25 || drift > 350) {
    issues.push({
      type: "tempo_drift",
      severity: drift > 700 || tempoRatio < 0.65 || tempoRatio > 1.5 ? "major" : "minor",
      message:
        `Your overall tempo was ${Math.round(tempoRatio * 100)}% of the reference` +
        (drift > 350 ? `, and it shifted by about ${Math.round(drift)} ms between the start and the end.` : "."),
      confidence: 0.85,
    });
  }

  if (timingDeviations.length >= 4 && drift <= 350) {
    const meanDeviation = timingDeviations.reduce((sum, value) => sum + value, 0) / timingDeviations.length;
    const variance =
      timingDeviations.reduce((sum, value) => sum + (value - meanDeviation) ** 2, 0) / timingDeviations.length;
    const spread = Math.sqrt(variance);
    if (spread > tolerance * 0.55) {
      issues.push({
        type: "uneven_rhythm",
        severity: spread > tolerance ? "major" : "minor",
        message: `The spacing between notes varied by about ${Math.round(spread)} ms around the pulse.`,
        confidence: 0.75,
      });
    }
  }

  if (pedals.length > 0) {
    issues.push({
      type: "low_signal",
      severity: "info",
      message: `${pedals.filter((event) => event.down).length} pedal press(es) recorded. Pedal use is not graded.`,
      confidence: 1,
    });
  }

  const referenceCount = referenceGroups.length;
  const performedCount = performedGroups.length;
  const absolute = timingDeviations.map((value) => Math.abs(value));
  const onTime = absolute.filter((value) => value <= tolerance).length;
  const noteAccuracy = referenceCount === 0 ? 0 : correctPitch / referenceCount;
  const precision = performedCount === 0 ? 0 : correctPitch / performedCount;
  const recall = noteAccuracy;
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);

  const metrics: AnalysisMetrics = {
    referenceNotes: reference.notes.length,
    performedNotes: performedInput.length,
    matchedNotes: matchedPairs.length,
    correctPitchNotes: correctPitch,
    missingNotes: issues.filter((issue) => issue.type === "missing_note").length,
    extraNotes: issues.filter((issue) => issue.type === "extra_note").length,
    noteAccuracy: Number(noteAccuracy.toFixed(3)),
    timingMeanAbsMs: absolute.length ? Math.round(absolute.reduce((sum, value) => sum + value, 0) / absolute.length) : 0,
    timingP95AbsMs: Math.round(percentile(absolute, 95)),
    onTimeRate: absolute.length ? Number((onTime / absolute.length).toFixed(3)) : 0,
    tempoRatio: Number(tempoRatio.toFixed(3)),
    durationMs: performedInput.reduce((max, note) => Math.max(max, note.startMs + note.durationMs), 0),
  };

  const major = issues.filter((issue) => issue.severity === "major" && issue.type !== "low_signal").length;
  const confidence = Math.max(
    0.35,
    Math.min(0.98, 0.55 + f1 * 0.4 - (performedCount < 4 ? 0.15 : 0) - (performedCount > referenceCount * 3 ? 0.1 : 0)),
  );

  const summary =
    major === 0
      ? `Clean pass: ${correctPitch} of ${referenceCount} reference events matched with correct notes.`
      : `${correctPitch} of ${referenceCount} reference events matched. ${major} point${major === 1 ? "" : "s"} need attention.`;

  const topType = issues
    .filter((issue) => issue.severity !== "info")
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "major" ? -1 : 1))[0]?.type;

  return {
    engine: PIANO_ENGINE,
    engineVersion: PIANO_ENGINE_VERSION,
    profile: "piano_midi",
    confidence: Number(confidence.toFixed(3)),
    reliable: confidence >= 0.5,
    summary,
    metrics,
    issues: issues.slice(0, 24),
    limitations: LIMITATIONS,
    practiceSuggestion: topType ? SUGGESTIONS[topType] ?? null : null,
  };
}

function emptyMetrics(referenceNotes: number): AnalysisMetrics {
  return {
    referenceNotes,
    performedNotes: 0,
    matchedNotes: 0,
    correctPitchNotes: 0,
    missingNotes: 0,
    extraNotes: 0,
    noteAccuracy: 0,
    timingMeanAbsMs: 0,
    timingP95AbsMs: 0,
    onTimeRate: 0,
    tempoRatio: 0,
    durationMs: 0,
  };
}
