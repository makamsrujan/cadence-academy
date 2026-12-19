import { detectPitchYin, hzToMidi } from "./pitch";

export type LiveDetection = { pitch: number; hz: number; confidence: number };
export type LiveNote = LiveDetection & { startedAtMs: number; durationMs: number };

export function signalRms(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / Math.max(1, samples.length));
}

/** Returns only sufficiently confident monophonic detections; no scores are inferred. */
export function detectLiveNote(samples: Float32Array, sampleRate: number, noiseGate: number): LiveDetection | null {
  const detected = detectPitchYin(samples, sampleRate, { silenceRms: noiseGate, minHz: 65, maxHz: 1400 });
  if (!detected || detected.confidence < 0.85) return null;
  const pitch = Math.round(hzToMidi(detected.hz));
  if (pitch < 0 || pitch > 127) return null;
  return { pitch, hz: detected.hz, confidence: detected.confidence };
}

/** Debounce pitch changes and silence. Duration includes the observed stable signal only. */
export class LivePitchTracker {
  private candidate: LiveDetection | null = null;
  private candidateAt = 0;
  private candidateFrames = 0;
  private silenceFrames = 0;
  private active: LiveNote | null = null;
  private lastVoicedAt = 0;
  private lastTime = -1;

  update(detection: LiveDetection | null, timeMs: number): { active: LiveNote | null; ended: LiveNote | null } {
    if (!Number.isFinite(timeMs) || timeMs < this.lastTime) return { active: this.active, ended: null };
    this.lastTime = timeMs;
    let ended: LiveNote | null = null;
    if (!detection) {
      this.candidate = null; this.candidateFrames = 0; this.silenceFrames++;
      if (this.active && this.silenceFrames >= 2) {
        ended = { ...this.active, durationMs: Math.max(0, this.lastVoicedAt - this.active.startedAtMs) };
        this.active = null;
      }
    } else {
      this.silenceFrames = 0;
      if (this.active?.pitch === detection.pitch) {
        this.candidate = null; this.candidateFrames = 0; this.lastVoicedAt = timeMs;
        this.active = { ...this.active, ...detection, durationMs: Math.max(0, timeMs - this.active.startedAtMs) };
      } else {
        if (this.candidate?.pitch === detection.pitch) this.candidateFrames++;
        else { this.candidate = detection; this.candidateAt = timeMs; this.candidateFrames = 1; }
        if (this.candidateFrames >= 2) {
          if (this.active) ended = { ...this.active, durationMs: Math.max(0, this.lastVoicedAt - this.active.startedAtMs) };
          this.active = { ...detection, startedAtMs: this.candidateAt, durationMs: timeMs - this.candidateAt };
          this.lastVoicedAt = timeMs; this.candidate = null; this.candidateFrames = 0;
        }
      }
    }
    return { active: this.active, ended };
  }
}
