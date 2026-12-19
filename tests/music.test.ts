import { describe, expect, it } from "vitest";
import { buildMidi, concat, sine } from "./helpers/midi";
import { analyzeAudioAttempt, analyzeMidiAttempt } from "@/lib/music";
import { comparePerformance } from "@/lib/music/compare";
import { parseMidi } from "@/lib/music/midi";
import { detectOnsets, detectPitchYin, midiToHz, segmentNotes, tracePitch } from "@/lib/music/pitch";
import type { ReferenceScore } from "@/lib/music/types";

const reference: ReferenceScore = {
  tempoBpm: 120,
  timeSignature: [4, 4],
  notes: [
    { pitch: 60, startMs: 0, durationMs: 400 },
    { pitch: 62, startMs: 500, durationMs: 400 },
    { pitch: 64, startMs: 1000, durationMs: 400 },
    { pitch: 65, startMs: 1500, durationMs: 400 },
  ],
};

describe("MIDI parsing", () => {
  it("reads tempo, time signature and note timings from a format 0 file", () => {
    const bytes = buildMidi({
      bpm: 120,
      notes: [
        { pitch: 60, startTicks: 0, durationTicks: 480 },
        { pitch: 64, startTicks: 480, durationTicks: 480 },
      ],
    });
    const parsed = parseMidi(bytes);
    expect(parsed.tempoBpm).toBeCloseTo(120, 1);
    expect(parsed.timeSignature).toEqual([4, 4]);
    expect(parsed.notes).toHaveLength(2);
    expect(parsed.notes[0]).toMatchObject({ pitch: 60, startMs: 0 });
    // one quarter note at 120bpm = 500ms
    expect(parsed.notes[1].startMs).toBe(500);
    expect(parsed.notes[0].durationMs).toBe(500);
  });

  it("rejects files that are not MIDI", () => {
    expect(() => parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]))).toThrow();
  });
});

describe("note comparison", () => {
  it("scores an exact performance as accurate", () => {
    const result = analyzeMidiAttempt(reference, reference.notes);
    expect(result.metrics.correctPitchNotes).toBe(4);
    expect(result.metrics.noteAccuracy).toBe(1);
    expect(result.reliable).toBe(true);
    expect(result.issues.filter((issue) => issue.type === "wrong_pitch")).toHaveLength(0);
  });

  it("aligns away a constant recording latency", () => {
    const shifted = reference.notes.map((note) => ({ ...note, startMs: note.startMs + 420 }));
    const result = comparePerformance(reference, shifted, { profile: "piano_midi" });
    expect(result.metrics.noteAccuracy).toBe(1);
    expect(result.metrics.timingMeanAbsMs).toBeLessThan(30);
    expect(result.metrics.onTimeRate).toBeGreaterThan(0.9);
  });

  it("detects a wrong pitch and names the bar position", () => {
    const played = reference.notes.map((note, index) =>
      index === 2 ? { ...note, pitch: 63 } : note,
    );
    const result = comparePerformance(reference, played, { profile: "piano_midi" });
    const wrong = result.issues.find((issue) => issue.type === "wrong_pitch");
    expect(wrong).toBeDefined();
    expect(wrong?.bar).toBe(1);
    expect(result.metrics.correctPitchNotes).toBe(3);
    expect(result.metrics.noteAccuracy).toBeCloseTo(0.75, 2);
  });

  it("reports a missing note rather than silently lowering the score", () => {
    const played = reference.notes.filter((_, index) => index !== 1);
    const result = comparePerformance(reference, played, { profile: "piano_midi" });
    expect(result.metrics.missingNotes).toBe(1);
    expect(result.issues.some((issue) => issue.type === "missing_note")).toBe(true);
  });

  it("flags a late entry", () => {
    const played = reference.notes.map((note, index) =>
      index === 3 ? { ...note, startMs: note.startMs + 260 } : note,
    );
    const result = comparePerformance(reference, played, {
      profile: "piano_midi",
      timingToleranceMs: 60,
    });
    expect(result.issues.some((issue) => issue.type === "late")).toBe(true);
  });

  it("ignores pitch for percussion profiles", () => {
    const played = [{ pitch: 36, startMs: 0, durationMs: 50 }, { pitch: 38, startMs: 500, durationMs: 50 }];
    const result = comparePerformance(
      { ...reference, notes: reference.notes.slice(0, 2) },
      played,
      { profile: "percussion" },
    );
    expect(result.metrics.correctPitchNotes).toBe(2);
  });

  it("refuses to invent feedback for polyphonic audio", () => {
    const result = comparePerformance(reference, [], { profile: "polyphonic_audio" });
    expect(result.reliable).toBe(false);
    expect(result.confidence).toBe(0);
    expect(result.issues[0].type).toBe("unsupported");
  });

  it("marks sparse input as unreliable instead of wrong", () => {
    const result = comparePerformance(reference, [{ pitch: 60, startMs: 0, durationMs: 400 }], {
      profile: "monophonic",
      onsetReliability: 0.3,
    });
    expect(result.reliable).toBe(false);
    expect(result.issues[0].type).toBe("low_signal");
  });
});

describe("pitch detection", () => {
  it("finds a 440 Hz sine within 1%", () => {
    const samples = sine(440, 500);
    const detected = detectPitchYin(samples.subarray(2000, 4048), 22_050);
    expect(detected).not.toBeNull();
    expect(Math.abs((detected?.hz ?? 0) - 440) / 440).toBeLessThan(0.01);
    expect(detected?.confidence ?? 0).toBeGreaterThan(0.8);
  });

  it("finds a low A2 (110 Hz)", () => {
    const samples = sine(110, 600);
    const detected = detectPitchYin(samples.subarray(4000, 6048), 22_050);
    expect(detected).not.toBeNull();
    expect(Math.abs((detected?.hz ?? 0) - 110) / 110).toBeLessThan(0.02);
  });

  it("returns null for silence", () => {
    expect(detectPitchYin(new Float32Array(2048), 22_050)).toBeNull();
  });

  it("segments a sequence of three notes into three events", () => {
    const samples = concat([sine(midiToHz(60), 300), sine(midiToHz(64), 300), sine(midiToHz(67), 300)], 120);
    const trace = tracePitch(samples, 22_050);
    const { notes, reliability } = segmentNotes(trace);
    expect(notes.length).toBeGreaterThanOrEqual(3);
    expect(notes.length).toBeLessThanOrEqual(5);
    expect(notes.map((note) => note.pitch).slice(0, 3)).toEqual([60, 64, 67]);
    expect(reliability).toBeGreaterThan(0.3);
  });

  it("detects rhythmic onsets in a click sequence", () => {
    const click = sine(1000, 40);
    const samples = concat([click, click, click], 460);
    const onsets = detectOnsets(samples, 22_050);
    expect(onsets.length).toBeGreaterThanOrEqual(3);
    expect(onsets[1]).toBeGreaterThan(400);
  });

  it("analyses a monophonic recording end to end", () => {
    const score: ReferenceScore = {
      tempoBpm: 100,
      timeSignature: [4, 4],
      notes: [
        { pitch: 60, startMs: 0, durationMs: 250 },
        { pitch: 62, startMs: 300, durationMs: 250 },
        { pitch: 64, startMs: 600, durationMs: 250 },
      ],
    };
    const samples = concat(
      [sine(midiToHz(60), 250), sine(midiToHz(62), 250), sine(midiToHz(64), 250)],
      60,
    );
    const analysis = analyzeAudioAttempt(score, samples, 22_050, { profile: "monophonic" });
    expect(analysis.performed.length).toBeGreaterThanOrEqual(3);
    expect(analysis.result.metrics.correctPitchNotes).toBeGreaterThanOrEqual(2);
    expect(analysis.result.limitations.length).toBeGreaterThan(0);
  });
});
