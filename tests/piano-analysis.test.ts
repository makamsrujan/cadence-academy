import { describe, expect, it } from "vitest";
import { analyzePianoPerformance } from "@/lib/music/piano";
import type { NoteEvent, ReferenceScore } from "@/lib/music/types";

const C_MAJOR: number[] = [60, 62, 64, 65, 67, 69, 71, 72];

function reference(pitches = C_MAJOR, stepMs = 500): ReferenceScore {
  return {
    tempoBpm: 120,
    timeSignature: [4, 4],
    title: "C major scale (original exercise)",
    notes: pitches.map((pitch, index) => ({ pitch, startMs: index * stepMs, durationMs: stepMs * 0.9 })),
  };
}

function play(ref: ReferenceScore, transform: (note: NoteEvent, index: number) => NoteEvent | null): NoteEvent[] {
  return ref.notes.flatMap((note, index) => {
    const changed = transform(note, index);
    return changed ? [changed] : [];
  });
}

const perfect = (note: NoteEvent) => ({ ...note });

describe("piano MIDI analysis", () => {
  it("passes a perfectly matched performance", () => {
    const ref = reference();
    const result = analyzePianoPerformance(ref, play(ref, perfect));
    expect(result.metrics.correctPitchNotes).toBe(8);
    expect(result.metrics.noteAccuracy).toBe(1);
    expect(result.metrics.timingP95AbsMs).toBeLessThan(10);
    expect(result.issues.filter((issue) => issue.severity === "major")).toHaveLength(0);
    expect(result.reliable).toBe(true);
  });

  it("detects a wrong note and keeps the rest aligned", () => {
    const ref = reference();
    const result = analyzePianoPerformance(
      ref,
      play(ref, (note, index) => (index === 2 ? { ...note, pitch: 66 } : note)),
    );
    expect(result.issues.some((issue) => issue.type === "wrong_pitch")).toBe(true);
    expect(result.metrics.correctPitchNotes).toBe(7);
    expect(result.metrics.noteAccuracy).toBeCloseTo(0.875, 2);
  });

  it("detects a missing note", () => {
    const ref = reference();
    const result = analyzePianoPerformance(ref, play(ref, (note, index) => (index === 4 ? null : note)));
    expect(result.issues.some((issue) => issue.type === "missing_note")).toBe(true);
    expect(result.metrics.missingNotes).toBe(1);
    expect(result.metrics.matchedNotes).toBe(7);
  });

  it("detects an extra note", () => {
    const ref = reference();
    const performed = [...play(ref, perfect), { pitch: 74, startMs: 2250, durationMs: 300 }];
    const result = analyzePianoPerformance(ref, performed);
    expect(result.issues.some((issue) => issue.type === "extra_note")).toBe(true);
    expect(result.metrics.extraNotes).toBe(1);
  });

  it("tolerates a faster performance at a steady tempo", () => {
    const ref = reference();
    const faster = play(ref, (note) => ({ ...note, startMs: note.startMs * 0.75, durationMs: note.durationMs * 0.75 }));
    const result = analyzePianoPerformance(ref, faster);
    expect(result.metrics.correctPitchNotes).toBe(8);
    expect(result.metrics.tempoRatio).toBeLessThan(0.9);
    expect(result.issues.some((issue) => issue.type === "tempo_drift")).toBe(true);
    expect(result.issues.filter((issue) => issue.type === "missing_note")).toHaveLength(0);
  });

  it("tolerates a slower performance without inventing wrong notes", () => {
    const ref = reference();
    const slower = play(ref, (note) => ({ ...note, startMs: note.startMs * 1.3, durationMs: note.durationMs * 1.3 }));
    const result = analyzePianoPerformance(ref, slower);
    expect(result.metrics.correctPitchNotes).toBe(8);
    expect(result.metrics.tempoRatio).toBeGreaterThan(1.1);
    expect(result.issues.some((issue) => issue.type === "wrong_pitch")).toBe(false);
  });

  it("flags uneven rhythm", () => {
    const ref = reference();
    const jitter = [0, 150, -140, 160, -150, 170, -160, 140];
    const uneven = play(ref, (note, index) => ({ ...note, startMs: note.startMs + jitter[index] }));
    const result = analyzePianoPerformance(ref, uneven, { timingToleranceMs: 200 });
    expect(result.issues.some((issue) => issue.type === "uneven_rhythm")).toBe(true);
  });

  it("flags notes held much too short", () => {
    const ref = reference();
    const clipped = play(ref, (note) => ({ ...note, durationMs: note.durationMs * 0.3 }));
    const result = analyzePianoPerformance(ref, clipped);
    expect(result.issues.some((issue) => issue.type === "duration_error")).toBe(true);
  });

  it("aligns chord sequences", () => {
    const chordRef: ReferenceScore = {
      tempoBpm: 60,
      timeSignature: [4, 4],
      notes: [60, 64, 67, 62, 65, 69].map((pitch, index) => ({
        pitch,
        startMs: Math.floor(index / 3) * 1000,
        durationMs: 900,
      })),
    };
    const result = analyzePianoPerformance(
      chordRef,
      chordRef.notes.map((note) => ({ ...note, startMs: note.startMs + 25 })),
    );
    expect(result.metrics.correctPitchNotes).toBe(2);
    expect(result.issues.some((issue) => issue.type === "extra_note")).toBe(false);
  });

  it("handles repeated notes without collapsing them", () => {
    const repeated: ReferenceScore = {
      tempoBpm: 120,
      timeSignature: [4, 4],
      notes: [60, 60, 60, 60].map((pitch, index) => ({ pitch, startMs: index * 400, durationMs: 350 })),
    };
    const result = analyzePianoPerformance(repeated, repeated.notes.map((note) => ({ ...note })));
    expect(result.metrics.correctPitchNotes).toBe(4);
    expect(result.metrics.matchedNotes).toBe(4);
  });

  it("records pedal events without grading them", () => {
    const ref = reference();
    const result = analyzePianoPerformance(ref, play(ref, perfect), {
      pedals: [{ atMs: 0, down: true }, { atMs: 900, down: false }],
    });
    const pedalIssue = result.issues.find((issue) => issue.message.includes("pedal"));
    expect(pedalIssue?.severity).toBe("info");
  });

  it("refuses to analyse empty input and says why", () => {
    const result = analyzePianoPerformance(reference(), []);
    expect(result.issues[0].type).toBe("low_signal");
    expect(result.metrics.performedNotes).toBe(0);
    expect(result.summary).toMatch(/no notes/i);
  });

  it("keeps confidence honest for very short input", () => {
    const ref = reference();
    const result = analyzePianoPerformance(ref, [{ pitch: 60, startMs: 0, durationMs: 400 }]);
    expect(result.confidence).toBeLessThan(0.8);
    expect(result.issues.some((issue) => issue.type === "missing_note")).toBe(true);
  });

  it("measures precision and recall against a manually labelled case", () => {
    const ref = reference();
    // lab11: note 3 wrong, note 6 missing, one extra at the end
    const performed = play(ref, (note, index) => {
      if (index === 2) return { ...note, pitch: 66 };
      if (index === 5) return null;
      return note;
    }).concat([{ pitch: 76, startMs: 3600, durationMs: 200 }]);

    const result = analyzePianoPerformance(ref, performed);
    expect(result.metrics.correctPitchNotes).toBe(6);
    expect(result.metrics.missingNotes).toBeGreaterThanOrEqual(1);
    expect(result.metrics.extraNotes).toBe(1);
    const recall = result.metrics.correctPitchNotes / 8;
    expect(recall).toBeCloseTo(0.75, 2);
  });
});
