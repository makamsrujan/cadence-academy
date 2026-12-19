import { comparePerformance } from "./compare";
import { detectOnsets, resampleLinear, segmentNotes, tracePitch } from "./pitch";
import type { AnalysisProfile, AnalysisResult, NoteEvent, ReferenceScore } from "./types";

export * from "./types";
export { comparePerformance, noteName, positionLabel, ENGINE_VERSION } from "./compare";
export { analyzePianoPerformance, alignChords, PIANO_ENGINE, PIANO_ENGINE_VERSION } from "./piano";
export type { PedalEvent, PianoOptions } from "./piano";
export { parseMidi, toReferenceScore, MidiParseError } from "./midi";
export { detectPitchYin, tracePitch, segmentNotes, detectOnsets, hzToMidi, midiToHz } from "./pitch";

export type AudioAnalysisOptions = {
  profile: AnalysisProfile;
  timingToleranceMs?: number;
};

export type AudioAnalysis = {
  result: AnalysisResult;
  performed: NoteEvent[];
  /** 0..1 - how much of the recording produced usable signal */
  signalQuality: number;
};

/**
 * Entry point for recordings. Each profile routes to the technique that is
 * actually reliable for it; unsupported combinations return an explicit
 * limitation instead of invented mistakes.
 */
export function analyzeAudioAttempt(
  reference: ReferenceScore,
  samples: Float32Array,
  sampleRate: number,
  options: AudioAnalysisOptions,
): AudioAnalysis {
  const targetRate = sampleRate > 24_000 ? 22_050 : sampleRate;
  const prepared = resampleLinear(samples, sampleRate, targetRate);

  if (options.profile === "polyphonic_audio") {
    const result = comparePerformance(reference, [], { profile: "polyphonic_audio" });
    return { result, performed: [], signalQuality: 0 };
  }

  if (options.profile === "percussion") {
    const onsets = detectOnsets(prepared, targetRate);
    const performed: NoteEvent[] = onsets.map((startMs) => ({
      pitch: 60,
      startMs,
      durationMs: 60,
    }));
    const expected = reference.notes.length;
    const reliability = expected === 0 ? 0 : Math.min(1, performed.length / expected) * 0.9;
    const result = comparePerformance(reference, performed, {
      profile: "percussion",
      timingToleranceMs: options.timingToleranceMs ?? 70,
      onsetReliability: reliability,
    });
    return { result, performed, signalQuality: reliability };
  }

  const trace = tracePitch(prepared, targetRate);
  const { notes, reliability } = segmentNotes(trace);
  const result = comparePerformance(reference, notes, {
    profile: options.profile,
    timingToleranceMs: options.timingToleranceMs ?? 90,
    onsetReliability: reliability,
  });
  return { result, performed: notes, signalQuality: reliability };
}

export function analyzeMidiAttempt(
  reference: ReferenceScore,
  performed: NoteEvent[],
  options: { profile?: AnalysisProfile; timingToleranceMs?: number } = {},
): AnalysisResult {
  return comparePerformance(reference, performed, {
    profile: options.profile ?? "piano_midi",
    timingToleranceMs: options.timingToleranceMs ?? 70,
    onsetReliability: 1,
  });
}
