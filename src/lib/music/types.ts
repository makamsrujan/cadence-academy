export type NoteEvent = {
  /** MIDI note number, 60 = middle C */
  pitch: number;
  /** onset in milliseconds from the start of the performance */
  startMs: number;
  durationMs: number;
  velocity?: number;
};

export type TimeSignature = [number, number];

export type ReferenceScore = {
  tempoBpm: number;
  timeSignature: TimeSignature;
  notes: NoteEvent[];
  /** optional label used in feedback, e.g. "Exercise 3a" */
  title?: string;
};

export type AnalysisProfile =
  | "piano_midi"
  | "monophonic"
  | "polyphonic_audio"
  | "percussion"
  | "voice";

export type IssueSeverity = "info" | "minor" | "major";

export type AnalysisIssue = {
  type:
    | "wrong_pitch"
    | "missing_note"
    | "extra_note"
    | "late"
    | "early"
    | "uneven_rhythm"
    | "tempo_drift"
    | "duration_error"
    | "low_signal"
    | "unsupported";
  severity: IssueSeverity;
  message: string;
  referenceIndex?: number;
  performedIndex?: number;
  bar?: number;
  beat?: number;
  deviationMs?: number;
  confidence: number;
};

export type AnalysisMetrics = {
  referenceNotes: number;
  performedNotes: number;
  matchedNotes: number;
  correctPitchNotes: number;
  missingNotes: number;
  extraNotes: number;
  noteAccuracy: number;
  timingMeanAbsMs: number;
  timingP95AbsMs: number;
  onTimeRate: number;
  tempoRatio: number;
  durationMs: number;
};

export type AnalysisResult = {
  engine: string;
  engineVersion: string;
  profile: AnalysisProfile;
  confidence: number;
  reliable: boolean;
  summary: string;
  metrics: AnalysisMetrics;
  issues: AnalysisIssue[];
  limitations: string[];
  practiceSuggestion: string | null;
};

export type DetectedNote = NoteEvent & { confidence: number };
