import { describe, expect, it } from "vitest";
import { detectLiveNote, LivePitchTracker, signalRms, type LiveDetection } from "@/lib/music/live-pitch";

function sine(hz: number, rate = 44100, amplitude = 0.4) {
  return Float32Array.from({ length: 2048 }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / rate));
}
const detection = (pitch: number): LiveDetection => ({ pitch, hz: 440 * 2 ** ((pitch - 69) / 12), confidence: 0.98 });

describe("live monophonic detection", () => {
  it.each([[440, 69], [261.63, 60], [329.63, 64]])("detects a known %s Hz signal as MIDI %s", (hz, pitch) => {
    const note = detectLiveNote(sine(hz), 44100, 0.008);
    expect(note?.pitch).toBe(pitch);
    expect(note?.hz).toBeCloseTo(hz, 0);
    expect(note!.confidence).toBeGreaterThan(0.85);
  });
  it("rejects silence and signals below the calibrated gate", () => {
    expect(detectLiveNote(new Float32Array(2048), 44100, 0.01)).toBeNull();
    expect(signalRms(sine(440, 44100, 0.001))).toBeLessThan(0.01);
    expect(detectLiveNote(sine(440, 44100, 0.001), 44100, 0.01)).toBeNull();
  });
  it("requires stable frames, measures duration, and releases after silence", () => {
    const tracker = new LivePitchTracker();
    expect(tracker.update(detection(60), 100).active).toBeNull();
    expect(tracker.update(detection(60), 200).active).toMatchObject({ pitch: 60, startedAtMs: 100, durationMs: 100 });
    expect(tracker.update(detection(60), 300).active?.durationMs).toBe(200);
    expect(tracker.update(null, 400).active?.pitch).toBe(60);
    expect(tracker.update(null, 500)).toMatchObject({ active: null, ended: { pitch: 60, durationMs: 200 } });
  });
  it("rejects transient pitch changes and handles repeated notes after silence", () => {
    const tracker = new LivePitchTracker();
    tracker.update(detection(60), 0); tracker.update(detection(60), 100);
    expect(tracker.update(detection(64), 200).active?.pitch).toBe(60);
    expect(tracker.update(detection(60), 300).active?.pitch).toBe(60);
    tracker.update(null, 400); tracker.update(null, 500);
    expect(tracker.update(detection(60), 600).active).toBeNull();
    expect(tracker.update(detection(60), 700).active?.startedAtMs).toBe(600);
  });
});
